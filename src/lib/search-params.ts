import { SORTS, type SearchParams, type SortKey } from "@/server/queries/products";

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const num = (v: string | string[] | undefined) => {
  const s = one(v);
  if (!s) return undefined;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export function parseSearchParams(raw: Raw): SearchParams {
  const sort = one(raw.sort);
  return {
    q: one(raw.q)?.slice(0, 100),
    metal: one(raw.metal),
    stone: one(raw.stone),
    minStones: num(raw.minStones),
    minPrice: num(raw.minPrice),
    maxPrice: num(raw.maxPrice),
    minWeight: num(raw.minWeight),
    maxWeight: num(raw.maxWeight),
    city: one(raw.city),
    minRating: num(raw.minRating),
    available: one(raw.available) === "1",
    newOnly: one(raw.new) === "1",
    sort: SORTS.includes(sort as SortKey) ? (sort as SortKey) : undefined,
    page: Math.min(500, Math.max(1, Math.floor(num(raw.page) ?? 1))),
  };
}

export function buildQuery(raw: Raw, patch: Record<string, string | number | undefined>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    const s = one(v);
    if (s) u.set(k, s);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === "") u.delete(k);
    else u.set(k, String(v));
  }
  const s = u.toString();
  return s ? `?${s}` : "";
}
