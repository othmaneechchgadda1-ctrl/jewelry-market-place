import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatNumber, formatPrice, href, type Locale } from "@/i18n";
import { requireSeller } from "@/server/seller-context";
import { parsePeriod, sellerStats } from "@/server/queries/stats";
import { PageHeader, StatCard } from "@/components/dashboard/shell";
import { BarList, ColumnChart, LineChart } from "@/components/charts/charts";
import { timeSeries } from "@/components/charts/series";

const money = (v: number, l: Locale) => formatPrice(v.toFixed(2), l);
const pct = (v: number, l: Locale) => `${formatNumber(v * 100, l, 1)} %`;

export default async function SellerStatisticsPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = await searchParams;
  const { boutique } = await requireSeller(locale);
  const period = parsePeriod(sp(q.period));
  const s = d.seller.stats;
  const st = await sellerStats(boutique.id, period, locale);
  const perfByViews = [...st.performance].sort((a, b) => b.views - a.views);
  const perfBySold = [...st.performance].filter((p) => p.sold > 0).sort((a, b) => b.sold - a.sold);
  const totals = st.performance.reduce((a, p) => ({ views: a.views + p.views, clicks: a.clicks + p.clicks, carts: a.carts + p.carts, sold: a.sold + p.sold }), { views: 0, clicks: 0, carts: 0, sold: 0 });
  const monthFmt = new Intl.DateTimeFormat(locale === "ar" ? "ar-MA-u-nu-latn" : locale === "en" ? "en-GB" : "fr-MA", { month: "short", year: "2-digit" });
  return (
    <div className="space-y-8">
      <PageHeader
        title={s.title}
        intro={s.grossExplain}
        actions={
          <div className="flex gap-1 rounded-full bg-sand p-1 text-xs" role="tablist" aria-label={s.period}>
            {([[30, s.last30], [90, s.last90], [365, s.last365]] as const).map(([p, l]) => (
              <Link key={p} role="tab" aria-selected={period === p} href={href(locale, `/seller/statistics?period=${p}`)} className={`rounded-full px-3 py-1 ${period === p ? "bg-charcoal text-cream" : ""}`}>{l}</Link>
            ))}
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={s.gross} value={money(st.summary.gross, locale)} />
        <StatCard label={s.commissions} value={money(st.summary.commissions, locale)} />
        <StatCard label={s.net} value={money(st.summary.net, locale)} />
        <StatCard label={s.estimatedProfit} value={money(st.summary.profit, locale)} />
        <StatCard label={s.totalOrders} value={formatNumber(st.summary.totalOrders, locale)} />
        <StatCard label={s.completed} value={formatNumber(st.summary.completed, locale)} />
        <StatCard label={s.cancelled} value={formatNumber(st.summary.cancelled, locale)} />
        <StatCard label={s.aov} value={money(st.summary.aov, locale)} />
      </div>

      <section className="card p-6">
        <h2 className="mb-4 font-display text-2xl">{s.revenueByDate}</h2>
        <ColumnChart points={timeSeries(st.byDate, st.bucket, period, locale)} tableTitle={s.revenueByDate} labelHead={d.common.date} valueHead={s.gross} empty={d.common.noData} />
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{s.revenueByProduct}</h2>
          <BarList points={st.byProduct.map((r) => ({ label: r.label, value: r.value, display: money(r.value, locale) }))} empty={d.common.noData} /></section>
        <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{s.revenueByCategory}</h2>
          <BarList points={st.byCategory.map((r) => ({ label: r.label, value: r.value, display: money(r.value, locale) }))} empty={d.common.noData} /></section>
        <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{s.revenueByWeight}</h2>
          <BarList points={st.byWeight.map((r) => ({ label: r.label, value: r.value, display: money(r.value, locale) }))} empty={d.common.noData} /></section>
        <section className="card p-6"><h2 className="mb-4 font-display text-2xl">{s.ratingEvolution}</h2>
          <LineChart min={1}
            points={st.ratingByMonth.map((r) => ({ label: monthFmt.format(new Date(r.month)), value: r.avg, display: `${formatNumber(r.avg, locale, 2)} ★ (${r.count})` }))}
            tableTitle={s.ratingEvolution} labelHead={d.common.date} valueHead={s.reviewCount} empty={d.common.noData}
          /></section>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-3 px-6 pt-6">
          <h2 className="font-display text-2xl">{s.productStats}</h2>
          <p className="text-sm text-muted">{s.views} {formatNumber(totals.views, locale)} · {s.clicks} {formatNumber(totals.clicks, locale)} · {s.addToCart} {formatNumber(totals.carts, locale)} · {s.conversion} {pct(totals.views ? totals.sold / totals.views : 0, locale)}</p>
        </div>
        <div className="overflow-x-auto p-2">
          <table className="table">
            <thead><tr><th>{d.seller.form.title}</th><th>{s.views}</th><th>{s.clicks}</th><th>{s.addToCart}</th><th>{s.sales}</th><th>{s.conversion}</th></tr></thead>
            <tbody>{perfByViews.map((p) => (
              <tr key={p.id}><td><Link className="link" href={href(locale, `/seller/products/${p.id}`)}>{p.title}</Link></td><td className="tabular-nums">{p.views}</td><td className="tabular-nums">{p.clicks}</td><td className="tabular-nums">{p.carts}</td><td className="tabular-nums">{p.sold}</td><td className="tabular-nums">{pct(p.conversion, locale)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card p-6"><h2 className="mb-4 font-display text-xl">{s.bestSelling}</h2>
          <BarList points={perfBySold.slice(0, 6).map((p) => ({ label: p.title, value: p.sold, display: String(p.sold) }))} empty={d.common.noData} /></section>
        <section className="card p-6"><h2 className="mb-4 font-display text-xl">{s.mostViewed}</h2>
          <BarList points={perfByViews.slice(0, 6).map((p) => ({ label: p.title, value: p.views, display: formatNumber(p.views, locale) }))} empty={d.common.noData} /></section>
        <section className="card space-y-3 p-6"><h2 className="font-display text-xl">{s.pricingStats}</h2>
          <p className="text-sm"><span className="text-muted">{s.avgPrice}:</span> <strong className="tabular-nums">{money(st.pricing.avg, locale)}</strong></p>
          <p className="text-sm text-muted tabular-nums">{money(st.pricing.min, locale)} – {money(st.pricing.max, locale)}</p>
        </section>
      </div>
    </div>
  );
}
