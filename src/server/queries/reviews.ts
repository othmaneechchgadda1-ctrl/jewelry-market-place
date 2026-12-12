import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";

export async function publicReviews(where: { boutiqueId?: string; productId?: string }, take = 10) {
  const rows = await db.review.findMany({
    where: { ...where, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true, rating: true, comment: true, createdAt: true, isVerifiedPurchase: true, sellerResponse: true, sellerRespondedAt: true,
      buyer: { select: { name: true } }, photos: { select: { storageKey: true }, orderBy: { position: "asc" } },
      product: { select: { slug: true, translations: { select: { locale: true, title: true } } } },
    },
  });
  return rows.map((r) => ({
    ...r,
    // privacy: only first name + initial
    author: (() => { const [f, l] = r.buyer.name.split(" "); return l ? `${f} ${l[0]}.` : f; })(),
    photos: r.photos.map((p) => mediaUrl(p.storageKey)!),
  }));
}

export async function ratingDistribution(boutiqueId: string) {
  const rows = await db.review.groupBy({ by: ["rating"], where: { boutiqueId, status: "PUBLISHED" }, _count: true });
  const dist = [5, 4, 3, 2, 1].map((star) => ({ star, count: rows.find((r) => r.rating === star)?._count ?? 0 }));
  return dist;
}
