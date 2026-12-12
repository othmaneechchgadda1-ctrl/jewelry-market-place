import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { getMetals } from "@/server/queries/catalog";
import { PageHeader } from "@/components/dashboard/shell";
import { MetalPricePanel } from "@/components/seller/metal-price-panel";
import { previewMetalPriceAction, updateMetalPriceAction } from "@/app/actions/seller";

export default async function MetalPricesPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const m = d.seller.metals;
  const metals = await getMetals(locale);
  const prices = await db.boutiqueMetalPrice.findMany({ where: { boutiqueId: boutique.id } });
  return (
    <div className="space-y-6">
      <PageHeader title={m.title} intro={m.intro} />
      {metals.map((metal) => {
        const p = prices.find((x) => x.metalId === metal.id);
        return (
          <section key={metal.id} className="card p-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl">{metal.name}</h2>
              <p className="text-sm text-muted">
                {p ? <>{formatPrice(p.pricePerGram.toString(), locale)} / g · {formatDate(p.updatedAt, locale)}</> : d.seller.gold.notSet}
              </p>
            </div>
            {metal.code === "GOLD_18K" ? (
              <Link className="btn-gold btn-sm" href={href(locale, "/seller/gold-price")}>{d.seller.gold.updateAll}</Link>
            ) : (
              <MetalPricePanel current={p?.pricePerGram.toFixed(2) ?? null} preview={previewMetalPriceAction.bind(null, metal.id)} update={updateMetalPriceAction.bind(null, metal.id)} />
            )}
          </section>
        );
      })}
    </div>
  );
}
