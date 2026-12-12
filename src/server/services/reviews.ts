import "server-only";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { parseOrThrow } from "@/server/services/auth";
import { notify } from "@/server/notifications";
import { audit } from "@/server/audit";
import { storePublicImage } from "@/server/storage/uploads";
import { combineRatings } from "@/server/ratings/combine";
import { getSettings } from "@/server/settings";
import { fetchPlaceRating, googlePlacesConfigured } from "@/server/integrations/google-places";
import { Prisma } from "@/generated/prisma/client";

const reviewSchema = z.object({
  orderItemId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().default(""),
});

/** Only buyers whose purchase was DELIVERED can review, once per order item. */
export async function createReview(actor: Actor, raw: unknown, photos: File[] = []) {
  const input = parseOrThrow(reviewSchema, raw);
  const item = await db.orderItem.findUnique({ where: { id: input.orderItemId }, include: { order: true, sellerOrder: true, boutique: true, review: true } });
  if (!item || item.order.buyerId !== actor.id) throw new ForbiddenError();
  if (item.sellerOrder.status !== "DELIVERED") throw new AppError("not_eligible");
  if (item.review) throw new AppError("already_reviewed", 409);
  const keys: string[] = [];
  for (const f of photos.filter((p) => p && p.size > 0).slice(0, 3)) keys.push((await storePublicImage(f, `reviews/${item.boutiqueId}`, 5 * 1024 * 1024)).key);
  try {
    const review = await db.$transaction(async (tx) => {
      const r = await tx.review.create({
        data: {
          buyerId: actor.id, boutiqueId: item.boutiqueId, productId: item.productId, orderItemId: item.id, rating: input.rating, comment: input.comment || null,
          isVerifiedPurchase: true, status: "PUBLISHED", photos: { create: keys.map((k, i) => ({ storageKey: k, position: i })) },
        },
      });
      await recomputeBoutiqueRating(item.boutiqueId, tx);
      await notify(item.boutique.ownerId, "NEW_REVIEW", { rating: input.rating, boutique: item.boutique.name }, "/fr/seller/reviews", tx);
      return r;
    });
    await audit({ actorId: actor.id, action: "review.created", entityType: "Review", entityId: review.id, metadata: { rating: input.rating } });
    return review;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new AppError("already_reviewed", 409);
    throw e;
  }
}

export async function respondToReview(actor: Actor, reviewId: string, text: string) {
  assertRole(actor, "SELLER");
  const r = await db.review.findUnique({ where: { id: reviewId }, include: { boutique: true } });
  if (!r || r.boutique.ownerId !== actor.id) throw new ForbiddenError();
  const t = text.trim().slice(0, 1500);
  if (!t) throw new AppError("validation");
  await db.review.update({ where: { id: reviewId }, data: { sellerResponse: t, sellerRespondedAt: new Date() } });
  await audit({ actorId: actor.id, action: "review.responded", entityType: "Review", entityId: reviewId });
}

export async function moderateReview(actor: Actor, reviewId: string, status: "PUBLISHED" | "HIDDEN", note?: string) {
  assertRole(actor, "ADMIN");
  const r = await db.review.findUnique({ where: { id: reviewId } });
  if (!r) throw new NotFoundError();
  await db.$transaction(async (tx) => {
    await tx.review.update({ where: { id: reviewId }, data: { status, moderationNote: note?.trim() || null } });
    await recomputeBoutiqueRating(r.boutiqueId, tx);
  });
  await audit({ actorId: actor.id, action: `review.${status.toLowerCase()}`, entityType: "Review", entityId: reviewId, metadata: { note } });
}

/** Recalculate and cache marketplace + combined ratings for a boutique. */
export async function recomputeBoutiqueRating(boutiqueId: string, tx: Tx | typeof db = db) {
  const agg = await tx.review.aggregate({ where: { boutiqueId, status: "PUBLISHED" }, _avg: { rating: true }, _count: true });
  const g = await tx.googleRating.findUnique({ where: { boutiqueId } });
  const { ratingWeights } = await getSettings();
  const mpAvg = agg._count > 0 && agg._avg.rating !== null ? Number(agg._avg.rating.toFixed(2)) : null;
  const combined = combineRatings({ average: mpAvg, count: agg._count }, { rating: g?.rating ? Number(g.rating) : null, count: g?.reviewCount ?? 0 }, ratingWeights);
  await tx.boutique.update({ where: { id: boutiqueId }, data: { marketplaceRating: mpAvg, marketplaceReviewCount: agg._count, combinedRating: combined } });
  return combined;
}

export async function setGooglePlaceId(actor: Actor, placeIdRaw: string) {
  assertRole(actor, "SELLER");
  const b = await db.boutique.findUnique({ where: { ownerId: actor.id } });
  if (!b) throw new NotFoundError();
  const placeId = placeIdRaw.trim();
  if (!placeId) {
    await db.googleRating.deleteMany({ where: { boutiqueId: b.id } });
    await recomputeBoutiqueRating(b.id);
    return;
  }
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) throw new AppError("validation");
  await db.googleRating.upsert({ where: { boutiqueId: b.id }, create: { boutiqueId: b.id, placeId }, update: { placeId, rating: null, reviewCount: null, lastSyncedAt: null, lastError: null } });
  await recomputeBoutiqueRating(b.id);
  await audit({ actorId: actor.id, action: "boutique.google_place_set", entityType: "Boutique", entityId: b.id });
  if (googlePlacesConfigured()) await syncGoogleRating(b.id);
}

/** Sync Google rating. Without API credentials nothing is fetched or invented; the error is recorded. */
export async function syncGoogleRating(boutiqueId: string) {
  const g = await db.googleRating.findUnique({ where: { boutiqueId } });
  if (!g) return null;
  if (!googlePlacesConfigured()) {
    await db.googleRating.update({ where: { boutiqueId }, data: { lastError: "not_configured" } });
    return null;
  }
  try {
    const r = await fetchPlaceRating(g.placeId);
    await db.googleRating.update({ where: { boutiqueId }, data: { rating: r.rating, reviewCount: r.count, placeName: r.name, mapsUri: r.mapsUri, lastSyncedAt: new Date(), lastError: null } });
  } catch (e) {
    await db.googleRating.update({ where: { boutiqueId }, data: { lastError: String((e as Error).message).slice(0, 200) } });
  }
  return recomputeBoutiqueRating(boutiqueId);
}

export async function syncAllGoogleRatings() {
  const rows = await db.googleRating.findMany({ where: { OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: new Date(Date.now() - 24 * 3600_000) } }] }, select: { boutiqueId: true } });
  for (const r of rows) await syncGoogleRating(r.boutiqueId);
  return rows.length;
}
