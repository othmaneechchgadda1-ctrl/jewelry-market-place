import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { newToken, sha256 } from "@/server/security/tokens";
import { clientIp, userAgent } from "@/server/security/request";
import { isProd } from "@/lib/env";
import type { Role } from "./permissions";
import { href, type Locale } from "@/i18n/config";

export const SESSION_COOKIE = isProd() ? "__Host-mj_session" : "mj_session";
const SESSION_DAYS = 30;

export async function createSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.session.create({
    data: { id: sha256(token), userId, expiresAt, ip: await clientIp(), userAgent: await userAgent() },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: string;
  emailVerifiedAt: Date | null;
  preferredLocale: Locale;
};

/** Current user (request-memoized). Returns null for guests / expired / suspended. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { select: { id: true, name: true, email: true, role: true, status: true, emailVerifiedAt: true, preferredLocale: true } } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") return null;
  if (Date.now() - session.lastSeenAt.getTime() > 15 * 60_000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  return session.user as SessionUser;
});

export async function requireUser(locale: Locale, next?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(href(locale, `/auth/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`));
  return user;
}

export async function requireRole(locale: Locale, ...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser(locale);
  if (!roles.includes(user.role)) redirect(href(locale, "/forbidden"));
  return user;
}
