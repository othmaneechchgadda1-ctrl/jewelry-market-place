import "server-only";
import { env } from "@/lib/env";

/**
 * Google Places API (New) — Place Details.
 * Only rating, userRatingCount, displayName and googleMapsUri are requested
 * (field mask keeps cost and data minimal). Requires GOOGLE_PLACES_API_KEY.
 * Before production: review Google Maps Platform terms on attribution,
 * display and caching of Places content.
 */
export function googlePlacesConfigured() {
  return !!env().GOOGLE_PLACES_API_KEY;
}

export type PlaceRating = { rating: number | null; count: number; name: string | null; mapsUri: string | null };

export async function fetchPlaceRating(placeId: string): Promise<PlaceRating> {
  const key = env().GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error("not_configured");
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) throw new Error("invalid_place_id");
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,displayName,googleMapsUri" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  const j = (await res.json()) as { rating?: number; userRatingCount?: number; displayName?: { text?: string }; googleMapsUri?: string };
  return { rating: j.rating ?? null, count: j.userRatingCount ?? 0, name: j.displayName?.text ?? null, mapsUri: j.googleMapsUri ?? null };
}
