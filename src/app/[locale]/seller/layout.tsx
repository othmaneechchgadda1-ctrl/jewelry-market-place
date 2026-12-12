import type { ReactNode } from "react";
import Link from "next/link";
import { pageLocale } from "@/lib/page";
import { href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { DashboardShell } from "@/components/dashboard/shell";
import { Alert } from "@/components/ui/alert";

export const metadata = { robots: { index: false, follow: false } };

export default async function SellerLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique, user } = await requireSeller(locale);
  const n = d.seller.nav;
  const [pendingOrders, unreadMessages] = await Promise.all([
    db.sellerOrder.count({ where: { boutiqueId: boutique.id, status: "PENDING" } }),
    db.message.count({ where: { readAt: null, senderId: { not: user.id }, conversation: { boutiqueId: boutique.id } } }),
  ]);
  const base = (p: string) => href(locale, `/seller${p}`);
  const links = [
    { href: base(""), label: n.overview, exact: true },
    { href: base("/products"), label: n.products },
    { href: base("/orders"), label: n.orders, badge: pendingOrders },
    { href: base("/inventory"), label: n.inventory },
    { href: base("/gold-price"), label: n.goldPrice },
    { href: base("/metal-prices"), label: n.metalPrices },
    { href: base("/pricing"), label: n.pricing },
    { href: base("/statistics"), label: n.statistics },
    { href: base("/reviews"), label: n.reviews },
    { href: base("/messages"), label: n.messages, badge: unreadMessages },
    { href: base("/settings"), label: n.settings },
    { href: base("/verification"), label: n.verification },
  ];
  const banner = boutique.status !== "APPROVED" ? (
    <Alert tone={boutique.status === "SUSPENDED" || boutique.status === "REJECTED" ? "danger" : "warning"} className="mb-6" title={d.seller.status[boutique.status]}>
      {boutique.status === "SUSPENDED" ? boutique.suspendedReason : d.seller.notApprovedBanner}{" "}
      <Link className="link" href={href(locale, "/sell")}>{n.verification} →</Link>
    </Alert>
  ) : null;
  return <DashboardShell title={boutique.name} links={links} banner={banner}>{children}</DashboardShell>;
}
