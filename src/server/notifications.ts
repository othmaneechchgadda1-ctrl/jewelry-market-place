import "server-only";
import { db, type Tx } from "@/lib/db";
import { sendEmail } from "@/server/email";
import { tKey } from "@/i18n";
import { env } from "@/lib/env";
import { localizeLink, type Locale } from "@/i18n/config";

export type NotificationType =
  | "ORDER_CONFIRMED" | "ORDER_ACCEPTED" | "ORDER_REJECTED" | "ORDER_PREPARING" | "ORDER_SHIPPED" | "ORDER_DELIVERED"
  | "ORDER_CANCELLED" | "ORDER_RETURNED" | "ORDER_REFUNDED" | "REQUEST_UPDATE"
  | "NEW_ORDER" | "NEW_REVIEW" | "LOW_STOCK" | "VERIFICATION_APPROVED" | "VERIFICATION_REJECTED"
  | "VERIFICATION_INFO_REQUESTED" | "BOUTIQUE_SUSPENDED" | "PRODUCT_MODERATED"
  | "NEW_SELLER_APPLICATION" | "PRODUCT_REPORTED" | "NEW_DISPUTE" | "SUSPICIOUS_ACTIVITY" | "NEW_MESSAGE"
  | "BUYER_REQUEST" | "DISPUTE_REPLY" | "DATA_REQUEST";

/** Types that also trigger an email (in-app is always created). */
const EMAIL_TYPES = new Set<NotificationType>([
  "ORDER_CONFIRMED", "ORDER_ACCEPTED", "ORDER_REJECTED", "ORDER_SHIPPED", "ORDER_DELIVERED", "ORDER_CANCELLED",
  "NEW_ORDER", "VERIFICATION_APPROVED", "VERIFICATION_REJECTED", "VERIFICATION_INFO_REQUESTED", "BOUTIQUE_SUSPENDED",
]);

export function renderNotification(locale: Locale, type: string, data: Record<string, unknown>) {
  const vars = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [k, String(v ?? "")]));
  return tKey(locale, `notifications.${type}`, vars);
}

export async function notify(
  userId: string,
  type: NotificationType,
  data: Record<string, string | number> = {},
  link?: string,
  tx: Tx | typeof db = db,
) {
  await tx.notification.create({ data: { userId, type, data, link } });
  if (EMAIL_TYPES.has(type)) {
    // Fire-and-forget outside the transaction so email failures never roll back business logic.
    queueMicrotask(async () => {
      try {
        const u = await db.user.findUnique({ where: { id: userId }, select: { email: true, preferredLocale: true } });
        if (!u) return;
        const text = renderNotification(u.preferredLocale, type, data);
        const url = `${env().APP_URL}${localizeLink(link, u.preferredLocale)}`;
        await sendEmail({ to: u.email, subject: text.slice(0, 120), text: `${text}\n\n${url}` });
      } catch (e) {
        console.error("[notify:email]", e);
      }
    });
  }
}

export async function notifyAdmins(type: NotificationType, data: Record<string, string | number> = {}, link?: string, tx: Tx | typeof db = db) {
  const admins = await tx.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
  for (const a of admins) await notify(a.id, type, data, link, tx);
}
