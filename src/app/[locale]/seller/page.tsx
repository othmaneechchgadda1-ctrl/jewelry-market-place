import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatNumber, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader, StatCard } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";

export default async function SellerOverview({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  const o = d.seller.overview;
  const gold = await db.metal.findUnique({ where: { code: "GOLD_18K" } });
  const [sold, gross, orders, pending, active, views, goldPrice, recent, lowStock] = await Promise.all([
    db.orderItem.aggregate({ where: { boutiqueId: boutique.id, sellerOrder: { status: "DELIVERED" } }, _sum: { quantity: true } }),
    db.sellerOrder.aggregate({ where: { boutiqueId: boutique.id, status: "DELIVERED" }, _sum: { subtotal: true } }),
    db.sellerOrder.count({ where: { boutiqueId: boutique.id } }),
    db.sellerOrder.count({ where: { boutiqueId: boutique.id, status: "PENDING" } }),
    db.product.count({ where: { boutiqueId: boutique.id, status: "PUBLISHED" } }),
    db.product.aggregate({ where: { boutiqueId: boutique.id }, _sum: { viewCount: true } }),
    gold ? db.boutiqueMetalPrice.findUnique({ where: { boutiqueId_metalId: { boutiqueId: boutique.id, metalId: gold.id } } }) : null,
    db.sellerOrder.findMany({ where: { boutiqueId: boutique.id }, orderBy: { createdAt: "desc" }, take: 6, include: { order: { select: { number: true } } } }),
    db.$queryRaw<{ id: string; title: string; available: number; reserved: number; threshold: number }[]>`
      SELECT p.id, COALESCE(t.title, p.slug) AS title, p."quantityAvailable" AS available, p."quantityReserved" AS reserved, p."lowStockThreshold" AS threshold
      FROM "Product" p LEFT JOIN "ProductTranslation" t ON t."productId" = p.id AND t.locale::text = p."sourceLocale"::text
      WHERE p."boutiqueId" = ${boutique.id} AND p.status IN ('PUBLISHED','DRAFT') AND p."quantityAvailable" - p."quantityReserved" <= p."lowStockThreshold"
      ORDER BY p."quantityAvailable" - p."quantityReserved" ASC LIMIT 6`,
  ]);
  return (
    <div>
      <PageHeader
        title={d.seller.nav.overview}
        intro={<>{boutique.city} · <Badge tone={statusTone(boutique.status)}>{d.seller.status[boutique.status]}</Badge></>}
        actions={<><Link className="btn-primary btn-sm" href={href(locale, "/seller/products/new")}>{d.seller.nav.addProduct}</Link><Link className="btn-gold btn-sm" href={href(locale, "/seller/gold-price")}>{d.seller.gold.updateAll}</Link></>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={o.goldPrice} value={goldPrice ? formatPrice(goldPrice.pricePerGram.toString(), locale) : o.notSet} hint={goldPrice ? `/ g · ${formatDate(goldPrice.updatedAt, locale)}` : undefined} />
        <StatCard label={o.revenue} value={formatPrice(gross._sum.subtotal?.toString() ?? "0", locale)} />
        <StatCard label={o.totalSales} value={formatNumber(sold._sum.quantity ?? 0, locale)} />
        <StatCard label={o.orders} value={formatNumber(orders, locale)} hint={pending ? `${o.pending}: ${pending}` : undefined} />
        <StatCard label={o.activeProducts} value={formatNumber(active, locale)} />
        <StatCard label={o.views} value={formatNumber(views._sum.viewCount ?? 0, locale)} />
        <StatCard
          label={o.rating}
          value={boutique.marketplaceRating ? `${formatNumber(Number(boutique.marketplaceRating), locale, 1)} ★` : "—"}
          hint={fmt(d.rating.marketplaceCount, { count: boutique.marketplaceReviewCount })}
        />
        <StatCard label={o.pending} value={formatNumber(pending, locale)} />
      </div>

      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-2xl">{d.seller.nav.orders}</h2><Link className="link text-sm" href={href(locale, "/seller/orders")}>{d.common.viewAll}</Link></div>
          {recent.length === 0 ? <p className="text-sm text-muted">{d.seller.orders.empty}</p> : (
            <ul className="divide-y divide-sand text-sm">
              {recent.map((so) => (
                <li key={so.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link className="link" href={href(locale, `/seller/orders/${so.id}`)} dir="ltr">{so.order.number}</Link>
                  <span className="text-muted">{formatDate(so.createdAt, locale)}</span>
                  <span className="tabular-nums">{formatPrice(so.total.toString(), locale)}</span>
                  <Badge tone={statusTone(so.status)}>{d.orders.status[so.status]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-2xl">{d.seller.inventory.low}</h2><Link className="link text-sm" href={href(locale, "/seller/inventory")}>{d.common.viewAll}</Link></div>
          {lowStock.length === 0 ? <p className="text-sm text-muted">{d.common.noData}</p> : (
            <ul className="divide-y divide-sand text-sm">
              {lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link className="link truncate" href={href(locale, `/seller/products/${p.id}`)}>{p.title}</Link>
                  <Badge tone={p.available - p.reserved <= 0 ? "danger" : "warning"}>{d.seller.inventory.sellable}: {p.available - p.reserved}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
