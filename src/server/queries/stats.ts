import "server-only";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/config";

/**
 * Seller & platform statistics computed from real records only
 * (delivered seller orders, order items, commissions, analytics events, reviews).
 * Nothing is estimated except "estimated profit", which sums the margin recorded
 * in each order item's pricing snapshot at order time.
 */
export type Period = 30 | 90 | 365;
export const parsePeriod = (v?: string): Period => (v === "90" ? 90 : v === "365" ? 365 : 30);

const since = (days: number) => new Date(Date.now() - days * 86400_000);
const n = (v: unknown) => Number(v ?? 0);

export async function sellerStats(boutiqueId: string, period: Period, locale: Locale) {
  const from = since(period);
  const bucket = period === 30 ? "day" : period === 90 ? "week" : "month";

  const [summary] = await db.$queryRaw<{ gross: unknown; completed: unknown; commissions: unknown; profit: unknown }[]>`
    SELECT
      COALESCE(SUM(so.subtotal), 0) AS gross,
      COUNT(*) AS completed,
      COALESCE(SUM(pc.amount) FILTER (WHERE pc.status <> 'REVERSED'), 0) AS commissions,
      COALESCE((SELECT SUM((oi."pricingSnapshot"->>'marginValue')::numeric * oi.quantity)
                FROM "OrderItem" oi JOIN "SellerOrder" s2 ON s2.id = oi."sellerOrderId"
                WHERE s2."boutiqueId" = ${boutiqueId} AND s2.status = 'DELIVERED' AND s2."deliveredAt" >= ${from}
                  AND oi."pricingSnapshot" ? 'marginValue'), 0) AS profit
    FROM "SellerOrder" so LEFT JOIN "PlatformCommission" pc ON pc."sellerOrderId" = so.id
    WHERE so."boutiqueId" = ${boutiqueId} AND so.status = 'DELIVERED' AND so."deliveredAt" >= ${from}`;

  const counts = await db.sellerOrder.groupBy({ by: ["status"], where: { boutiqueId, createdAt: { gte: from } }, _count: true });
  const totalOrders = counts.reduce((s, c) => s + c._count, 0);
  const cancelled = counts.filter((c) => c.status === "CANCELLED").reduce((s, c) => s + c._count, 0);

  const byDate = await db.$queryRaw<{ d: Date; v: unknown }[]>`
    SELECT date_trunc(${bucket}, so."deliveredAt") AS d, SUM(so.subtotal) AS v
    FROM "SellerOrder" so WHERE so."boutiqueId" = ${boutiqueId} AND so.status = 'DELIVERED' AND so."deliveredAt" >= ${from}
    GROUP BY 1 ORDER BY 1`;

  const byProduct = await db.$queryRaw<{ title: string; v: unknown; q: unknown }[]>`
    SELECT oi."titleSnapshot" AS title, SUM(oi."lineTotal") AS v, SUM(oi.quantity) AS q
    FROM "OrderItem" oi JOIN "SellerOrder" so ON so.id = oi."sellerOrderId"
    WHERE so."boutiqueId" = ${boutiqueId} AND so.status = 'DELIVERED' AND so."deliveredAt" >= ${from}
    GROUP BY 1 ORDER BY 2 DESC LIMIT 8`;

  const byCategory = await db.$queryRaw<{ name: string; v: unknown }[]>`
    SELECT COALESCE(ct.name, c.slug) AS name, SUM(oi."lineTotal") AS v
    FROM "OrderItem" oi JOIN "SellerOrder" so ON so.id = oi."sellerOrderId"
    JOIN "Product" p ON p.id = oi."productId" JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "CategoryTranslation" ct ON ct."categoryId" = c.id AND ct.locale::text = ${locale}
    WHERE so."boutiqueId" = ${boutiqueId} AND so.status = 'DELIVERED' AND so."deliveredAt" >= ${from}
    GROUP BY 1 ORDER BY 2 DESC LIMIT 8`;

  const byWeight = await db.$queryRaw<{ bucket: string; v: unknown }[]>`
    SELECT CASE WHEN oi."weightSnapshot" < 3 THEN '0–3 g' WHEN oi."weightSnapshot" < 6 THEN '3–6 g' WHEN oi."weightSnapshot" < 10 THEN '6–10 g'
                WHEN oi."weightSnapshot" < 20 THEN '10–20 g' ELSE '20 g +' END AS bucket, SUM(oi."lineTotal") AS v
    FROM "OrderItem" oi JOIN "SellerOrder" so ON so.id = oi."sellerOrderId"
    WHERE so."boutiqueId" = ${boutiqueId} AND so.status = 'DELIVERED' AND so."deliveredAt" >= ${from}
    GROUP BY 1 ORDER BY MIN(oi."weightSnapshot")`;

  const perf = await db.$queryRaw<{ id: string; title: string; views: unknown; clicks: unknown; carts: unknown; sold: unknown }[]>`
    SELECT p.id, COALESCE(t.title, p.slug) AS title,
      COUNT(*) FILTER (WHERE e.type = 'PRODUCT_VIEW') AS views,
      COUNT(*) FILTER (WHERE e.type = 'PRODUCT_CLICK') AS clicks,
      COUNT(*) FILTER (WHERE e.type = 'ADD_TO_CART') AS carts,
      COALESCE((SELECT SUM(oi.quantity) FROM "OrderItem" oi JOIN "SellerOrder" so ON so.id = oi."sellerOrderId"
                WHERE oi."productId" = p.id AND so.status = 'DELIVERED' AND so."deliveredAt" >= ${from}), 0) AS sold
    FROM "Product" p
    LEFT JOIN "ProductTranslation" t ON t."productId" = p.id AND t.locale::text = ${locale}
    LEFT JOIN "AnalyticsEvent" e ON e."productId" = p.id AND e."createdAt" >= ${from}
    WHERE p."boutiqueId" = ${boutiqueId} AND p.status <> 'REMOVED'
    GROUP BY p.id, t.title, p.slug`;

  const ratingByMonth = await db.$queryRaw<{ m: Date; avg: unknown; c: unknown }[]>`
    SELECT date_trunc('month', "createdAt") AS m, AVG(rating) AS avg, COUNT(*) AS c
    FROM "Review" WHERE "boutiqueId" = ${boutiqueId} AND status = 'PUBLISHED' AND "createdAt" >= ${since(365)}
    GROUP BY 1 ORDER BY 1`;

  const [pricing] = await db.$queryRaw<{ avg: unknown; minp: unknown; maxp: unknown }[]>`
    SELECT AVG("finalPrice") AS avg, MIN("finalPrice") AS minp, MAX("finalPrice") AS maxp FROM "Product" WHERE "boutiqueId" = ${boutiqueId} AND status = 'PUBLISHED'`;

  const gross = n(summary.gross), commissions = n(summary.commissions), completed = n(summary.completed);
  const performance = perf.map((p) => ({ id: p.id, title: p.title, views: n(p.views), clicks: n(p.clicks), carts: n(p.carts), sold: n(p.sold), conversion: n(p.views) ? n(p.sold) / n(p.views) : 0 }));
  return {
    bucket,
    summary: { gross, commissions, net: gross - commissions, profit: n(summary.profit), totalOrders, completed, cancelled, aov: completed ? gross / completed : 0 },
    byDate: byDate.map((r) => ({ date: r.d, value: n(r.v) })),
    byProduct: byProduct.map((r) => ({ label: r.title, value: n(r.v), qty: n(r.q) })),
    byCategory: byCategory.map((r) => ({ label: r.name, value: n(r.v) })),
    byWeight: byWeight.map((r) => ({ label: r.bucket, value: n(r.v) })),
    performance,
    ratingByMonth: ratingByMonth.map((r) => ({ month: r.m, avg: n(r.avg), count: n(r.c) })),
    pricing: { avg: n(pricing.avg), min: n(pricing.minp), max: n(pricing.maxp) },
  };
}

export async function platformStats(period: Period, locale: Locale) {
  const from = since(period);
  const bucket = period === 30 ? "day" : period === 90 ? "week" : "month";
  const gmvByDate = await db.$queryRaw<{ d: Date; v: unknown }[]>`
    SELECT date_trunc(${bucket}, "deliveredAt") AS d, SUM(subtotal) AS v FROM "SellerOrder"
    WHERE status = 'DELIVERED' AND "deliveredAt" >= ${from} GROUP BY 1 ORDER BY 1`;
  const categories = await db.$queryRaw<{ name: string; v: unknown }[]>`
    SELECT COALESCE(ct.name, c.slug) AS name, COUNT(*) AS v
    FROM "AnalyticsEvent" e JOIN "Product" p ON p.id = e."productId" JOIN "Category" c ON c.id = p."categoryId"
    LEFT JOIN "CategoryTranslation" ct ON ct."categoryId" = c.id AND ct.locale::text = ${locale}
    WHERE e.type = 'PRODUCT_VIEW' AND e."createdAt" >= ${from} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`;
  const searches = await db.$queryRaw<{ q: string; v: unknown }[]>`
    SELECT lower(query) AS q, COUNT(*) AS v FROM "AnalyticsEvent" WHERE type = 'SEARCH' AND query IS NOT NULL AND "createdAt" >= ${from}
    GROUP BY 1 ORDER BY 2 DESC LIMIT 10`;
  const [conv] = await db.$queryRaw<{ views: unknown; purchases: unknown }[]>`
    SELECT COUNT(*) FILTER (WHERE type = 'PRODUCT_VIEW') AS views, COUNT(*) FILTER (WHERE type = 'PURCHASE') AS purchases
    FROM "AnalyticsEvent" WHERE "createdAt" >= ${from}`;
  const boutiques = await db.$queryRaw<{ name: string; v: unknown }[]>`
    SELECT b.name, SUM(so.subtotal) AS v FROM "SellerOrder" so JOIN "Boutique" b ON b.id = so."boutiqueId"
    WHERE so.status = 'DELIVERED' AND so."deliveredAt" >= ${from} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`;
  return {
    bucket,
    gmvByDate: gmvByDate.map((r) => ({ date: r.d, value: n(r.v) })),
    categories: categories.map((r) => ({ label: r.name, value: n(r.v) })),
    searches: searches.map((r) => ({ label: r.q, value: n(r.v) })),
    boutiques: boutiques.map((r) => ({ label: r.name, value: n(r.v) })),
    conversion: n(conv.views) ? n(conv.purchases) / n(conv.views) : 0,
  };
}
