import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword, isStrongPassword } from "@/server/auth/password";
import { newToken, sha256 } from "@/server/security/tokens";
import { sendEmail } from "@/server/email";
import { env } from "@/lib/env";
import { href, type Locale } from "@/i18n/config";
import { AppError, ValidationError } from "@/server/errors";
import { audit } from "@/server/audit";
import { notifyAdmins } from "@/server/notifications";

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, ""))
  .refine((v) => /^(\+212|0)[5-7]\d{8}$/.test(v) || /^\+\d{8,15}$/.test(v), { message: "invalid_phone" });

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  phone: phoneSchema,
  password: z.string().refine(isStrongPassword, { message: "weak_password" }),
  locale: z.enum(["fr", "en", "ar"]).default("fr"),
});

function zodFieldErrors(e: z.ZodError) {
  const out: Record<string, string[]> = {};
  for (const i of e.issues) (out[i.path.join(".") || "_"] ??= []).push(i.message);
  return out;
}
export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw new ValidationError(zodFieldErrors(r.error));
  return r.data;
}

const VERIFY_HOURS = 48;
const RESET_MINUTES = 60;

async function issueToken(userId: string, type: "EMAIL_VERIFICATION" | "PASSWORD_RESET", ttlMs: number) {
  const token = newToken();
  await db.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } }); // invalidate older
  await db.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}

export async function sendVerificationEmail(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.emailVerifiedAt) return;
  const token = await issueToken(userId, "EMAIL_VERIFICATION", VERIFY_HOURS * 3600_000);
  const url = `${env().APP_URL}${href(user.preferredLocale, `/auth/verify?token=${token}`)}`;
  const subjects = { fr: "Vérifiez votre adresse e-mail", en: "Verify your email address", ar: "تحقق من بريدك الإلكتروني" };
  await sendEmail({ to: user.email, subject: subjects[user.preferredLocale], text: `${subjects[user.preferredLocale]}:\n${url}` });
}

export async function registerUser(input: unknown, role: "BUYER" | "SELLER" = "BUYER") {
  const data = parseOrThrow(registerSchema, input);
  const existing = await db.user.findUnique({ where: { email: data.email } });
  if (existing) throw new AppError("email_taken", 409);
  const user = await db.user.create({
    data: { name: data.name, email: data.email, phone: data.phone, passwordHash: await hashPassword(data.password), role, preferredLocale: data.locale as Locale },
  });
  await audit({ actorId: user.id, action: "user.register", entityType: "User", entityId: user.id, metadata: { role } });
  await sendVerificationEmail(user.id);
  return user;
}

export async function authenticate(emailRaw: string, password: string, ip: string) {
  const email = String(emailRaw ?? "").trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  // Always run a hash comparison to reduce user-enumeration timing differences.
  const ok = await verifyPassword(String(password ?? ""), user?.passwordHash ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$" + "A".repeat(86));
  if (!user || !ok) {
    await audit({ actorId: user?.id, action: "auth.login_failed", entityType: "User", entityId: user?.id, metadata: { email }, ip });
    if (user) {
      const recent = await db.auditLog.count({ where: { action: "auth.login_failed", entityId: user.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
      if (recent === 10) await notifyAdmins("SUSPICIOUS_ACTIVITY", { detail: `10 failed logins for ${email} in 1h (ip ${ip})` });
    }
    throw new AppError("invalid_credentials", 401);
  }
  if (user.status !== "ACTIVE") throw new AppError("account_suspended", 403);
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id, ip });
  return user;
}

export async function verifyEmailToken(token: string) {
  const row = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.type !== "EMAIL_VERIFICATION" || row.usedAt || row.expiresAt < new Date()) throw new AppError("invalid_token");
  await db.$transaction([
    db.authToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } }),
  ]);
  return row.userId;
}

export async function requestPasswordReset(emailRaw: string) {
  const email = String(emailRaw ?? "").trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") return; // never reveal whether an account exists
  const token = await issueToken(user.id, "PASSWORD_RESET", RESET_MINUTES * 60_000);
  const url = `${env().APP_URL}${href(user.preferredLocale, `/auth/reset?token=${token}`)}`;
  const subjects = { fr: "Réinitialisation du mot de passe", en: "Password reset", ar: "إعادة تعيين كلمة المرور" };
  await sendEmail({ to: user.email, subject: subjects[user.preferredLocale], text: `${subjects[user.preferredLocale]} (${RESET_MINUTES} min):\n${url}` });
}

export async function resetPassword(token: string, password: string) {
  if (!isStrongPassword(password)) throw new ValidationError({ password: ["weak_password"] });
  const row = await db.authToken.findUnique({ where: { tokenHash: sha256(String(token ?? "")) } });
  if (!row || row.type !== "PASSWORD_RESET" || row.usedAt || row.expiresAt < new Date()) throw new AppError("invalid_token");
  await db.$transaction([
    db.authToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    db.user.update({ where: { id: row.userId }, data: { passwordHash: await hashPassword(password) } }),
    db.session.deleteMany({ where: { userId: row.userId } }), // log out everywhere
  ]);
  await audit({ actorId: row.userId, action: "auth.password_reset", entityType: "User", entityId: row.userId });
}
