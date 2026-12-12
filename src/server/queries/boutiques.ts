import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { mediaUrl } from "@/server/storage";
import type { Locale } from "@/i18n/config";
import type { BoutiqueCardData } from "@/components/boutique/boutique-card";

const cardSelect = {
  id: true, slug: true, name: true, city: true, logoKey: true, status: true, publishedProductCount: true, followerCount: true,
  combinedRating: true, marketplaceReviewCount: true, googleRating: { select: { reviewCount: true, rating: true } },
  coverKey: true, deliveryFee: true, freeDeliveryThreshold: true, codEnabled: true,
  // Up to 3 product photos for the card's shop-window mosaic (public product images only).
  products: {
    where: { status: "PUBLISHED" }, orderBy: [{ salesCount: "desc" }, { publishedAt: "desc" }], take: 3,
    select: { images: { orderBy: [{ isMain: "desc" }, { position: "asc" }], take: 1, select: { storageKey: true } } },
  },
} satisfies Prisma.BoutiqueSelect;

type CardRow = Prisma.BoutiqueGetPayload<{ select: typeof cardSelect }>;
export function toCard(b: CardRow): BoutiqueCardData & { id: string } {
  return {
    id: b.id, slug: b.slug, name: b.name, city: b.city, logo: mediaUrl(b.logoKey), verified: b.status === "APPROVED",
    productCount: b.publishedProductCount, followerCount: b.followerCount,
    cover: mediaUrl(b.coverKey),
    previews: b.products.map((p) => mediaUrl(p.images[0]?.storageKey ?? null)).filter((u): u is string => !!u),
    deliveryFee: b.deliveryFee.toString(), freeFrom: b.freeDeliveryThreshold?.toString() ?? null, cod: b.codEnabled,
    rating: { combined: b.combinedRating ? Number(b.combinedRating) : null, marketplaceCount: b.marketplaceReviewCount, googleCount: b.googleRating?.rating != null ? b.googleRating.reviewCount ?? 0 : 0 },
  };
}

export const BOUTIQUE_SORTS = ["rating", "popular", "products", "newest"] as const;
export type BoutiqueSort = (typeof BOUTIQUE_SORTS)[number];

export async function searchBoutiques(params: { q?: string; city?: string; minRating?: number; categoryId?: string; sort?: BoutiqueSort; page?: number }) {
  const pageSize = 24;
  const page = Math.max(1, params.page ?? 1);
  const q = params.q?.trim();
  // Only verified (APPROVED) boutiques are listed publicly — verification is mandatory to sell.
  const where: Prisma.BoutiqueWhereInput = {
    status: "APPROVED",
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
    ...(params.city ? { city: { equals: params.city, mode: "insensitive" } } : {}),
    ...(params.minRating ? { combinedRating: { gte: params.minRating } } : {}),
    ...(params.categoryId ? { products: { some: { status: "PUBLISHED", OR: [{ categoryId: params.categoryId }, { category: { parentId: params.categoryId } }] } } } : {}),
  };
  const orderBy: Prisma.BoutiqueOrderByWithRelationInput[] = {
    rating: [{ combinedRating: { sort: "desc", nulls: "last" } }],
    popular: [{ followerCount: "desc" }, { salesCount: "desc" }],
    products: [{ publishedProductCount: "desc" }],
    newest: [{ verifiedAt: "desc" }],
  }[params.sort ?? "rating"] as Prisma.BoutiqueOrderByWithRelationInput[];
  const [total, rows] = await Promise.all([
    db.boutique.count({ where }),
    db.boutique.findMany({ where, orderBy: [...orderBy, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, select: cardSelect }),
  ]);
  return { items: rows.map(toCard), total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getFeaturedBoutiques(limit = 6) {
  const placements = await db.featuredPlacement.findMany({
    where: { type: "BOUTIQUE", startsAt: { lte: new Date() }, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }], boutique: { status: "APPROVED" } },
    orderBy: { position: "asc" }, take: limit, include: { boutique: { select: cardSelect } },
  });
  const cards = placements.map((p) => ({ ...toCard(p.boutique!), sponsored: p.isSponsored }));
  if (cards.length < limit) {
    const extra = await db.boutique.findMany({ where: { status: "APPROVED", id: { notIn: cards.map((c) => c.id) } }, orderBy: [{ combinedRating: { sort: "desc", nulls: "last" } }], take: limit - cards.length, select: cardSelect });
    cards.push(...extra.map((b) => ({ ...toCard(b), sponsored: false })));
  }
  return cards;
}

export async function getPublicBoutique(slug: string, locale: Locale) {
  const b = await db.boutique.findFirst({
    where: { slug, status: { in: ["APPROVED", "SUSPENDED"] } },
    select: { ...cardSelect, description: true, address: true, phone: true, verifiedAt: true, coverKey: true, createdAt: true,
      translations: { select: { locale: true, description: true } }, googleRating: { select: { rating: true, reviewCount: true, mapsUri: true, lastSyncedAt: true } }, marketplaceRating: true },
  });
  if (!b) return null;
  const t = b.translations.find((x) => x.locale === locale);
  return {
    ...toCard(b),
    suspended: b.status === "SUSPENDED",
    description: t?.description ?? b.description ?? "",
    address: b.address, phone: b.phone, verifiedAt: b.verifiedAt, createdAt: b.createdAt,
    ratingFull: {
      combined: b.combinedRating ? Number(b.combinedRating) : null,
      marketplace: b.marketplaceRating ? Number(b.marketplaceRating) : null,
      marketplaceCount: b.marketplaceReviewCount,
      google: b.googleRating?.rating != null ? Number(b.googleRating.rating) : null,
      googleCount: b.googleRating?.reviewCount ?? 0,
    },
    googleMapsUri: b.googleRating?.mapsUri ?? null,
  };
}

/** Public cards for a set of boutiques (APPROVED only), e.g. a buyer's followed boutiques. */
export async function getBoutiqueCardsByIds(ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.boutique.findMany({ where: { id: { in: ids }, status: "APPROVED" }, select: cardSelect, orderBy: { name: "asc" } });
  return rows.map(toCard);
}
