import type { ReactNode } from "react";
import { pageLocale } from "@/lib/page";
import { href } from "@/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { DashboardShell } from "@/components/dashboard/shell";

export const metadata = { robots: { index: false, follow: false } };

export default async function AccountLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale, href(locale, "/account"));
  const a = d.account;
  const [unread, unreadMsgs] = await Promise.all([
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    db.message.count({ where: { readAt: null, senderId: { not: user.id }, conversation: { buyerId: user.id } } }),
  ]);
  const base = (p: string) => href(locale, `/account${p}`);
  const links = [
    { href: base(""), label: a.profile, exact: true },
    { href: base("/orders"), label: a.orders },
    { href: base("/addresses"), label: a.addresses },
    { href: href(locale, "/favorites"), label: a.favorites },
    { href: base("/following"), label: a.following },
    { href: base("/messages"), label: a.messages, badge: unreadMsgs },
    { href: base("/notifications"), label: a.notifications, badge: unread },
    { href: base("/privacy"), label: a.privacy },
  ];
  return <DashboardShell title={a.title} links={links}>{children}</DashboardShell>;
}
