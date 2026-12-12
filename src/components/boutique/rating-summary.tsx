import { fmt, getDictionary, type Locale } from "@/i18n";
import { Stars } from "@/components/ui/stars";
import type { PublicBoutiqueMini } from "@/server/queries/products";

/**
 * Combined rating display. Always states which sources are used and keeps
 * marketplace and Google review counts separate (never merged into one count).
 */
export function RatingSummary({ rating, locale, weights, size = "md" }: { rating: PublicBoutiqueMini["rating"]; locale: Locale; weights: { marketplace: number; google: number }; size?: "sm" | "md" }) {
  const d = getDictionary(locale);
  const hasMp = rating.marketplace !== null && rating.marketplaceCount > 0;
  const hasG = rating.google !== null && rating.googleCount > 0;
  if (rating.combined === null) return <p className="text-sm text-muted">{d.rating.noRatings}</p>;
  const explain = hasMp && hasG ? fmt(d.rating.combinedExplain, { mp: weights.marketplace, g: weights.google }) : hasMp ? d.rating.onlyMarketplace : d.rating.onlyGoogle;
  return (
    <div className={size === "sm" ? "text-xs" : "text-sm"}>
      <div className="flex items-center gap-2">
        <Stars value={rating.combined} size={size === "sm" ? 13 : 17} />
        <span className="ltr-nums font-semibold text-charcoal">{fmt(d.rating.outOf, { value: rating.combined.toFixed(1) })}</span>
      </div>
      <ul className="mt-1 space-y-0.5 text-muted">
        {hasMp && <li className="ltr-nums">★ {rating.marketplace!.toFixed(1)} · {fmt(d.rating.marketplaceCount, { count: rating.marketplaceCount })}</li>}
        {hasG && <li className="ltr-nums">G {rating.google!.toFixed(1)} · {fmt(d.rating.googleCount, { count: rating.googleCount })}</li>}
      </ul>
      {size === "md" && <p className="mt-1.5 text-xs text-muted">{explain}{hasG && ` ${d.rating.googleAttribution}`}</p>}
    </div>
  );
}
