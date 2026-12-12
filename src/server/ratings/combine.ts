import Decimal from "decimal.js";

/**
 * Combined boutique rating.
 *   default: 70% marketplace + 30% Google.
 * If one source has no ratings, the other is used alone — missing scores are never invented.
 * Returns null when neither source has ratings.
 */
export function combineRatings(
  marketplace: { average: number | string | null; count: number },
  google: { rating: number | string | null; count: number | null },
  weights: { marketplace: number; google: number } = { marketplace: 70, google: 30 },
): number | null {
  const hasMp = marketplace.average !== null && marketplace.count > 0;
  const hasG = google.rating !== null && (google.count ?? 0) > 0;
  if (!hasMp && !hasG) return null;
  if (hasMp && !hasG) return new Decimal(marketplace.average!).toDecimalPlaces(2).toNumber();
  if (!hasMp && hasG) return new Decimal(google.rating!).toDecimalPlaces(2).toNumber();
  const total = weights.marketplace + weights.google;
  if (total <= 0) throw new Error("invalid_weights");
  return new Decimal(marketplace.average!)
    .mul(weights.marketplace)
    .plus(new Decimal(google.rating!).mul(weights.google))
    .div(total)
    .toDecimalPlaces(2)
    .toNumber();
}
