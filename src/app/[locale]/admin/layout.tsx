import type { ReactNode } from "react";
import { pageLocale } from "@/lib/page";
import { href } from "@/i18n";
import { db } from "@/lib/db";
import { requireRole } from "@/server/auth/session";
import { DashboardShell } from "@/components/dashboard/shell";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale, dict: d } = await pageLocale(params);
  await requireRole(locale, "ADMIN");
  const n = d.admin.nav;
  const [applications, reports, disputes, pendingProducts] = await Promise.all([
    db.boutique.count({ where: { status: "PENDING_VERIFICATION" } }),
    db.productReport.count({ where: { status: "OPEN" } }),
    db.dispute.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
    db.product.count({ where: { status: "PENDING_REVIEW" } }),
  ]);
  const base = (p: string) => href(locale, `/admin${p}`);
  const links = [
    { href: base(""), label: n.overview, exact: true },
    { href: base("/verifications"), label: n.verifications, badge: applications },
    { href: base("/boutiques"), label: n.boutiques },
    { href: base("/products"), label: n.products, badge: pendingProducts },
    { href: base("/reports"), label: n.reports, badge: reports },
    { href: base("/users"), label: n.users },
    { href: base("/orders"), label: n.orders },
    { href: base("/disputes"), label: n.disputes, badge: disputes },
    { href: base("/reviews"), label: n.reviews },
    { href: base("/categories"), label: n.categories },
    { href: base("/metals"), label: n.metals },
    { href: base("/commissions"), label: n.commissions },
    { href: base("/featured"), label: n.featured },
    { href: base("/banners"), label: n.banners },
    { href: base("/settings"), label: n.settings },
    { href: base("/audit"), label: n.audit },
    { href: base("/data-requests"), label: n.dataRequests },
    { href: base("/emails"), label: n.emails },
  ];
  return <DashboardShell title={d.nav.adminSpace} links={links}>{children}</DashboardShell>;
}
