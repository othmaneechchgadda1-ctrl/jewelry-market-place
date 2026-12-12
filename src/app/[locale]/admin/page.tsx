import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatNumber, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader, StatCard } from "@/components/dashboard/shell";

export default async function AdminOverview({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const s = d.admin.stats;
  const [buyers, sellers, verified, active, completed, gmv, commissions, pendingApps, disputes, reports] = await Promise.all([
    db.user.count({ where: { role: "BUYER" } }),
    db.user.count({ where: { role: "SELLER" } }),
    db.boutique.count({ where: { status: "APPROVED" } }),
    db.product.count({ where: { status: "PUBLISHED", boutique: { status: "APPROVED" } } }),
    db.sellerOrder.count({ where: { status: "DELIVERED" } }),
    db.sellerOrder.aggregate({ where: { status: "DELIVERED" }, _sum: { subtotal: true } }),
    db.platformCommission.aggregate({ where: { status: { not: "REVERSED" } }, _sum: { amount: true } }),
    db.boutique.count({ where: { status: "PENDING_VERIFICATION" } }),
    db.dispute.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
    db.productReport.count({ where: { status: "OPEN" } }),
  ]);
  const n = (x: number) => formatNumber(x, locale);
  return (
    <div className="space-y-8">
      <PageHeader title={d.admin.nav.overview} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href={href(locale, "/admin/verifications")}><StatCard label={s.pendingApplications} value={n(pendingApps)} /></Link>
        <Link href={href(locale, "/admin/disputes")}><StatCard label={s.openDisputes} value={n(disputes)} /></Link>
        <Link href={href(locale, "/admin/reports")}><StatCard label={s.openReports} value={n(reports)} /></Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={s.buyers} value={n(buyers)} />
        <StatCard label={s.sellers} value={n(sellers)} />
        <StatCard label={s.verifiedBoutiques} value={n(verified)} />
        <StatCard label={s.activeProducts} value={n(active)} />
        <StatCard label={s.completedOrders} value={n(completed)} />
        <StatCard label={s.gmv} value={formatPrice(gmv._sum.subtotal?.toString() ?? "0", locale)} />
        <StatCard label={s.commissions} value={formatPrice(commissions._sum.amount?.toString() ?? "0", locale)} />
      </div>
    </div>
  );
}
