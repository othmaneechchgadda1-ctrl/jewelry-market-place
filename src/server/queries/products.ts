import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/config";
import { mediaUrl } from "@/server/storage";
import { normalizeSearch } from "@/lib/slug";

/**
 * PUBLIC product projection. This is the ONLY shape that leaves the server for
 * buyers. It deliberately excludes every private pricing field: metal price per
 * gram, middleman surcharge, margin config/method, breakdown, override flag,
 * stone internal values, wholesale cost.
 */
export type PublicProduct = {
  id: string;
  slug: string;
  title: string;
  description: string;
  isTranslated: boolean; // false → shown in original language
  isMachineTranslated: boolean;
  metal: { code: string; name: string };
  category: { id: string; name: string; localSlug: string };
  totalWeight: string;
  stones: { type: string; code: string; quantity: number; caratWeight: string | null; certification: string | null }[];
  price: string;
  available: number; // sellable units
  inStock: boolean;
  images: { url: string; width: number | null; height: number | null }[];
  boutique: PublicBoutiqueMini;
  publishedAt: string | null;
  sku: string | null;
  specs: { key: string; value: string }[];
  videoUrl: string | null;
};

export type PublicBoutiqueMini = {
  id: string;
  slug: string;
  name: string;
  city: string;
  verified: boolean;
  logo: string | null;
  rating: { combined: number | null; marketplace: number | null; marketplaceCount: number; google: number | null; googleCount: number };
};

/** Prisma `select` for public product reads — never select private columns. */
export const publicProductSelect = {
  id: true, slug: true, sourceLocale: true, totalWeight: true, finalPrice: true, quantityAvailable: true, quantityReserved: true,
  publishedAt: true, sku: true, specs: true, videoUrl: true,
  translations: { select: { locale: true, title: true, description: true, isMachine: true } },
  metal: { select: { code: true, translations: { select: { locale: true, name: true } } } },
  category: { select: { id: true, slug: true, translations: { select: { locale: true, name: true, slug: true } } } },
  stones: { select: { quantity: true, caratWeight: true, certification: true, stoneType: { select: { code: true, translations: { select: { locale: true, name: true } } } } } },
  images: { select: { storageKey: true, width: true, height: true, isMain: true, position: true }, orderBy: { position: "asc" as const } },
  boutique: {
    select: {
      id: true, slug: true, name: true, city: true, status: true, logoKey: true, combinedRating: true, marketplaceRating: true, marketplaceReviewCount: true,
      googleRating: { select: { rating: true, reviewCount: true } },
    },
  },
} satisfies Prisma.ProductSelect;

type Row = Prisma.ProductGetPayload<{ select: typeof publicProductSelect }>;

function pickT<T extends { locale: string }>(arr: T[], locale: Locale, source?: string): T | undefined {
  return arr.find((t) => t.locale === locale) ?? arr.find((t) => t.locale === source) ?? arr[0];
}

export function boutiqueMini(b: Row["boutique"]): PublicBoutiqueMini {
  return {
    id: b.id, slug: b.slug, name: b.name, city: b.city, verified: b.status === "APPROVED", logo: mediaUrl(b.logoKey),
    rating: {
      combined: b.combinedRating ? Number(b.combinedRating) : null,
      marketplace: b.marketplaceRating ? Number(b.marketplaceRating) : null,
      marketplaceCount: b.marketplaceReviewCount,
      google: b.googleRating?.rating != null ? Number(b.googleRating.rating) : null,
      googleCount: b.googleRating?.reviewCount ?? 0,
    },
  };
}

export function toPublicProduct(p: Row, locale: Locale): PublicProduct {
  const t = pickT(p.translations, locale, p.sourceLocale);
  const images = [...p.images].sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.position - b.position);
  const ct = pickT(p.category.translations, locale);
  const available = Math.max(0, p.quantityAvailable - p.quantityReserved);
  return {
    id: p.id,
    slug: p.slug,
    title: t?.title ?? p.slug,
    description: t?.description ?? "",
    isTranslated: t?.locale === locale,
    isMachineTranslated: t?.locale === locale && !!t?.isMachine,
    metal: { code: p.metal.code, name: pickT(p.metal.translations, locale)?.name ?? p.metal.code },
    category: { id: p.category.id, name: ct?.name ?? p.category.slug, localSlug: ct?.slug ?? p.category.slug },
    totalWeight: p.totalWeight.toString(),
    stones: p.stones.map((s) => ({
      type: pickT(s.stoneType.translations, locale)?.name ?? s.stoneType.code, code: s.stoneType.code, quantity: s.quantity,
      caratWeight: s.caratWeight ? s.caratWeight.toString() : null, certification: s.certification,
    })),
    price: p.finalPrice.toFixed(2),
    available,
    inStock: available > 0,
    images: images.map((i) => ({ url: mediaUrl(i.storageKey)!, width: i.width, height: i.height })),
    boutique: boutiqueMini(p.boutique),
    publishedAt: p.publishedAt?.toISOString() ?? null,
    sku: p.sku,
    specs: Array.isArray(p.specs) ? (p.specs as { key: string; value: string }[]) : [],
    videoUrl: p.videoUrl,
  };
}

/** Public visibility: published AND boutique approved (suspended/unverified boutiques are hidden). */
export const publicWhere: Prisma.ProductWhereInput = { status: "PUBLISHED", boutique: { status: "APPROVED" } };

export async function getPublicProductBySlug(slug: string, locale: Locale) {
  const p = await db.product.findFirst({ where: { slug, ...publicWhere }, select: publicProductSelect });
  return p ? toPublicProduct(p, locale) : null;
}

export async function getPublicProductsByIds(ids: string[], locale: Locale) {
  if (!ids.length) return [];
  const rows = await db.product.findMany({ where: { id: { in: ids }, ...publicWhere }, select: publicProductSelect });
  const byId = new Map(rows.map((r) => [r.id, toPublicProduct(r, locale)]));
  return ids.map((id) => byId.get(id)).filter(Boolean) as PublicProduct[];
}

export async function listPublicProducts(locale: Locale, where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[], take = 8) {
  const rows = await db.product.findMany({ where: { AND: [publicWhere, where] }, orderBy, take, select: publicProductSelect });
  return rows.map((r) => toPublicProduct(r, locale));
}

// ───────────────────────── Search ─────────────────────────

export const SORTS = ["relevance", "price_asc", "price_desc", "newest", "oldest", "popular", "best_selling", "rating"] as const;
export type SortKey = (typeof SORTS)[number];

export interface SearchParams {
  q?: string;
  categoryId?: string;
  collectionSlug?: string;
  metal?: string;
  stone?: string;
  minStones?: number;
  minPrice?: number;
  maxPrice?: number;
  minWeight?: number;
  maxWeight?: number;
  city?: string;
  minRating?: number;
  available?: boolean;
  newOnly?: boolean;
  boutiqueId?: string;
  sort?: SortKey;
  page?: number;
  pageSize?: number;
}

/** Collect a category and all its descendants (so "Rings" includes "Engagement rings"). */
async function categoryWithDescendants(id: string) {
  const all = await db.category.findMany({ where: { isActive: true }, select: { id: true, parentId: true } });
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) if (c.parentId && out.has(c.parentId) && !out.has(c.id)) { out.add(c.id); grew = true; }
  }
  return [...out];
}

export async function searchProducts(locale: Locale, params: SearchParams) {
  const pageSize = Math.min(Math.max(params.pageSize ?? 24, 1), 60);
  const page = Math.max(params.page ?? 1, 1);
  const conds: Prisma.Sql[] = [Prisma.sql`p."status" = 'PUBLISHED'`, Prisma.sql`b."status" = 'APPROVED'`];
  const terms = params.q ? normalizeSearch(params.q).split(" ").filter((t) => t.length > 0).slice(0, 8) : [];
  for (const t of terms) conds.push(Prisma.sql`p."searchText" ILIKE ${"%" + t.replace(/[%_\\]/g, (m) => "\\" + m) + "%"}`);
  if (params.categoryId) conds.push(Prisma.sql`p."categoryId" IN (${Prisma.join(await categoryWithDescendants(params.categoryId))})`);
  if (params.collectionSlug) conds.push(Prisma.sql`EXISTS (SELECT 1 FROM "ProductCollection" pc JOIN "Collection" c ON c.id = pc."collectionId" WHERE pc."productId" = p.id AND c.slug = ${params.collectionSlug})`);
  if (params.metal) conds.push(Prisma.sql`m."code" = ${params.metal}`);
  if (params.stone) conds.push(Prisma.sql`EXISTS (SELECT 1 FROM "ProductStone" s JOIN "StoneType" st ON st.id = s."stoneTypeId" WHERE s."productId" = p.id AND st.code = ${params.stone})`);
  if (params.minStones) conds.push(Prisma.sql`COALESCE((SELECT SUM(s.quantity) FROM "ProductStone" s WHERE s."productId" = p.id), 0) >= ${params.minStones}`);
  if (params.minPrice != null) conds.push(Prisma.sql`p."finalPrice" >= ${params.minPrice}`);
  if (params.maxPrice != null) conds.push(Prisma.sql`p."finalPrice" <= ${params.maxPrice}`);
  if (params.minWeight != null) conds.push(Prisma.sql`p."totalWeight" >= ${params.minWeight}`);
  if (params.maxWeight != null) conds.push(Prisma.sql`p."totalWeight" <= ${params.maxWeight}`);
  if (params.city) conds.push(Prisma.sql`lower(b."city") = lower(${params.city})`);
  if (params.minRating) conds.push(Prisma.sql`b."combinedRating" >= ${params.minRating}`);
  if (params.available) conds.push(Prisma.sql`p."quantityAvailable" - p."quantityReserved" > 0`);
  if (params.newOnly) conds.push(Prisma.sql`p."publishedAt" >= now() - interval '30 days'`);
  if (params.boutiqueId) conds.push(Prisma.sql`p."boutiqueId" = ${params.boutiqueId}`);
  const where = Prisma.join(conds, " AND ");

  const sort = params.sort ?? (terms.length ? "relevance" : "newest");
  const qNorm = terms.join(" ");
  const order = {
    relevance: terms.length ? Prisma.sql`similarity(p."searchText", ${qNorm}) DESC, p."salesCount" DESC` : Prisma.sql`p."publishedAt" DESC`,
    price_asc: Prisma.sql`p."finalPrice" ASC`,
    price_desc: Prisma.sql`p."finalPrice" DESC`,
    newest: Prisma.sql`p."publishedAt" DESC NULLS LAST`,
    oldest: Prisma.sql`p."publishedAt" ASC NULLS LAST`,
    popular: Prisma.sql`p."viewCount" DESC`,
    best_selling: Prisma.sql`p."salesCount" DESC`,
    rating: Prisma.sql`b."combinedRating" DESC NULLS LAST`,
  }[sort];

  const from = Prisma.sql`FROM "Product" p JOIN "Boutique" b ON b.id = p."boutiqueId" JOIN "Metal" m ON m.id = p."metalId" WHERE ${where}`;
  const [countRows, idRows] = await Promise.all([
    db.$queryRaw<{ n: bigint }[]>(Prisma.sql`SELECT COUNT(*)::bigint AS n ${from}`),
    db.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT p.id ${from} ORDER BY ${order}, p.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`),
  ]);
  const total = Number(countRows[0]?.n ?? 0);
  const items = await getPublicProductsByIds(idRows.map((r) => r.id), locale);
  return { items, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function suggest(locale: Locale, q: string) {
  const term = normalizeSearch(q).slice(0, 60);
  if (term.length < 2) return [];
  const like = "%" + term.replace(/[%_\\]/g, (m) => "\\" + m) + "%";
  const [products, boutiques, cats] = await Promise.all([
    db.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "Product" p JOIN "Boutique" b ON b.id = p."boutiqueId"
      WHERE p.status = 'PUBLISHED' AND b.status = 'APPROVED' AND p."searchText" ILIKE ${like}
      ORDER BY similarity(p."searchText", ${term}) DESC, p."salesCount" DESC LIMIT 5`,
    db.boutique.findMany({ where: { status: "APPROVED", OR: [{ name: { contains: q.trim(), mode: "insensitive" } }, { city: { contains: q.trim(), mode: "insensitive" } }] }, take: 3, select: { slug: true, name: true, city: true } }),
    db.categoryTranslation.findMany({ where: { locale, name: { contains: q.trim(), mode: "insensitive" }, category: { isActive: true } }, take: 3 }),
  ]);
  const prods = await getPublicProductsByIds(products.map((p) => p.id), locale);
  return { prods, boutiques, cats };
}
