"use server";
import { redirect } from "next/navigation";
import { run, formObject, type ActionResult } from "@/lib/action";
import { authenticate, registerUser, requestPasswordReset, resetPassword, sendVerificationEmail, verifyEmailToken } from "@/server/services/auth";
import { createSession, destroySession, getCurrentUser } from "@/server/auth/session";
import { mergeGuestCart } from "@/server/cart-identity";
import { rateLimit } from "@/server/security/rate-limit";
import { clientIp } from "@/server/security/request";
import { AppError } from "@/server/errors";
import { href, isLocale, type Locale } from "@/i18n/config";

function safeNext(locale: Locale, next: string | undefined, fallback: string) {
  // Only allow same-site relative paths to prevent open redirects.
  if (next && next.startsWith(`/${locale}`) && !next.startsWith("//") && !next.includes("\\")) return next;
  return href(locale, fallback);
}

export async function signInAction(locale: Locale, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const f = formObject(fd);
  let dest = "";
  const res = await run(async () => {
    const ip = await clientIp();
    if (!(await rateLimit(`login:ip:${ip}`, 20, 600)) || !(await rateLimit(`login:email:${(f.email ?? "").toLowerCase()}`, 8, 600))) {
      throw new AppError("rate_limited", 429);
    }
    const user = await authenticate(f.email, f.password, ip);
    await createSession(user.id);
    await mergeGuestCart(user.id);
    dest = safeNext(locale, f.next, user.role === "ADMIN" ? "/admin" : user.role === "SELLER" ? "/seller" : "/account");
  });
  if (res.ok) redirect(dest);
  return res;
}

export async function signUpAction(locale: Locale, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const f = formObject(fd);
  let dest = "";
  const res = await run(async () => {
    const ip = await clientIp();
    if (!(await rateLimit(`register:ip:${ip}`, 10, 3600))) throw new AppError("rate_limited", 429);
    const asSeller = f.asSeller === "1";
    const user = await registerUser({ ...f, locale: isLocale(f.locale) ? f.locale : locale }, asSeller ? "SELLER" : "BUYER");
    await createSession(user.id);
    await mergeGuestCart(user.id);
    dest = asSeller ? href(locale, "/sell/boutique") : safeNext(locale, f.next, "/account?welcome=1");
  });
  if (res.ok) redirect(dest);
  return res;
}

export async function signOutAction(locale: Locale) {
  await destroySession();
  redirect(href(locale));
}

export async function forgotPasswordAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ip = await clientIp();
    if (!(await rateLimit(`reset:ip:${ip}`, 5, 900))) throw new AppError("rate_limited", 429);
    await requestPasswordReset(String(fd.get("email") ?? ""));
  }, "reset_sent");
}

export async function resetPasswordAction(locale: Locale, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const res = await run(() => resetPassword(String(fd.get("token") ?? ""), String(fd.get("password") ?? "")));
  if (res.ok) redirect(href(locale, "/auth/sign-in?reset=1"));
  return res;
}

export async function verifyEmail(token: string) {
  try {
    await verifyEmailToken(token);
    return true;
  } catch {
    return false;
  }
}

export async function resendVerificationAction(_prev: ActionResult | null): Promise<ActionResult> {
  return run(async () => {
    const user = await getCurrentUser();
    if (!user) throw new AppError("unauthenticated", 401);
    if (!(await rateLimit(`verify:${user.id}`, 3, 3600))) throw new AppError("rate_limited", 429);
    await sendVerificationEmail(user.id);
  });
}
