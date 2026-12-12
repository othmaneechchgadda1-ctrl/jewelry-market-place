import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { parsePeriod, platformStats } from "@/server/queries/stats";
import { BarList, ColumnChart } from "@/components/charts/charts";
import { timeSeries } from "@/components/charts/series";
import { formatNumber, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { PageHeader, StatCard } from "@/components/dashboard/shell";

export default async function AdminOverview({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const period = parsePeriod(sp((await searchParams).period));
  const ps = await platformStats(period, locale);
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
      <PageHeader
        title={d.admin.nav.overview}
        actions={
          <div className="flex gap-1 rounded-full bg-sand p-1 text-xs">
            {([[30, d.seller.stats.last30], [90, d.seller.stats.last90], [365, d.seller.stats.last365]] as const).map(([p, l]) => (
              <Link key={p} aria-current={period === p ? "page" : undefined} href={href(locale, `/admin?period=${p}`)} className={`rounded-full px-3 py-1 ${period === p ? "bg-charcoal text-cream" : ""}`}>{l}</Link>
            ))}
          </div>
        }
      />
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
        <StatCard label={s.conversion} value={`${formatNumber(ps.conversion * 100, locale, 2)} %`} hint={d.seller.stats.period} />
      </div>
      <section className="card p-6">
        <h2 className="mb-4 font-display text-2xl">{s.gmv}</h2>
        <ColumnChart points={timeSeries(ps.gmvByDate, ps.bucket, period, locale)} tableTitle={s.gmv} labelHead={d.common.date} valueHead={s.gmv} empty={d.common.noData} />
      </section>
      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-6"><h2 className="mb-4 font-display text-xl">{s.popularCategories}</h2>
          <BarList points={ps.categories.map((c) => ({ label: c.label, value: c.value, display: formatNumber(c.value, locale) }))} empty={d.common.noData} /></section>
        <section className="card p-6"><h2 className="mb-4 font-display text-xl">{s.searchTrends}</h2>
          <BarList points={ps.searches.map((c) => ({ label: c.label, value: c.value, display: formatNumber(c.value, locale) }))} empty={d.common.noData} /></section>
        <section className="card p-6"><h2 className="mb-4 font-display text-xl">{d.admin.nav.boutiques}</h2>
          <BarList points={ps.boutiques.map((c) => ({ label: c.label, value: c.value, display: formatPrice(c.value.toFixed(2), locale) }))} empty={d.common.noData} /></section>
      </div>
    </div>
  );
}
