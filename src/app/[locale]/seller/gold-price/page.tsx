import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, formatPrice } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader, StatCard } from "@/components/dashboard/shell";
import { MetalPricePanel } from "@/components/seller/metal-price-panel";
import { previewMetalPriceAction, updateMetalPriceAction } from "@/app/actions/seller";

export default async function GoldPricePage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const g = d.seller.gold;
  const gold = await db.metal.findUniqueOrThrow({ where: { code: "GOLD_18K" } });
  const [current, history, counts] = await Promise.all([
    db.boutiqueMetalPrice.findUnique({ where: { boutiqueId_metalId: { boutiqueId: boutique.id, metalId: gold.id } } }),
    db.metalPriceUpdate.findMany({ where: { boutiqueId: boutique.id, metalId: gold.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.product.groupBy({ by: ["priceOverride"], where: { boutiqueId: boutique.id, metalId: gold.id }, _count: true }),
  ]);
  const actorIds = [...new Set(history.map((h) => h.actorId))];
  const actors = await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const total = counts.reduce((s, c) => s + c._count, 0);
  const manual = counts.filter((c) => c.priceOverride !== null).reduce((s, c) => s + c._count, 0);
  const preview = previewMetalPriceAction.bind(null, gold.id);
  return (
    <div className="space-y-8">
      <PageHeader title={g.title} intro={g.intro} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={g.current} value={current ? `${formatPrice(current.pricePerGram.toString(), locale)}` : g.notSet} hint={current ? `/ g · ${formatDate(current.updatedAt, locale, true)}` : g.setFirst} />
        <StatCard label={d.seller.nav.products} value={total - manual} hint={`18K`} />
        <StatCard label={d.seller.form.override} value={manual} hint={d.seller.form.overrideWarning} />
      </div>
      <section className="card p-6 sm:p-8">
        <MetalPricePanel big current={current?.pricePerGram.toFixed(2) ?? null} preview={preview} update={updateMetalPriceAction.bind(null, gold.id)} />
      </section>
      <section className="card overflow-hidden">
        <h2 className="px-6 pt-6 font-display text-2xl">{g.history}</h2>
        {history.length === 0 ? <p className="p-6 text-sm text-muted">{g.noHistory}</p> : (
          <div className="overflow-x-auto p-2">
            <table className="table">
              <thead><tr><th>{d.common.date}</th><th>{g.oldPrice}</th><th>{g.newPriceCol}</th><th>{d.seller.nav.products}</th><th>{g.by}</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td>{formatDate(h.createdAt, locale, true)}</td>
                    <td className="tabular-nums">{h.previousPrice ? formatPrice(h.previousPrice.toString(), locale) : "—"}</td>
                    <td className="tabular-nums font-medium">{formatPrice(h.newPrice.toString(), locale)}</td>
                    <td className="tabular-nums">{h.affectedCount}{h.skippedOverride ? ` (+${h.skippedOverride} ${d.seller.form.override.toLowerCase()})` : ""}</td>
                    <td>{actors.find((a) => a.id === h.actorId)?.name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
