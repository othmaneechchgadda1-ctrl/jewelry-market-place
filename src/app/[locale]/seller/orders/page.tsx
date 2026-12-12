import Link from "next/link";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireSeller } from "@/server/seller-context";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { EmptyState } from "@/components/ui/empty";
import type { FulfillmentStatus } from "@/generated/prisma/client";

const STATUSES: FulfillmentStatus[] = ["PENDING", "ACCEPTED", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"];

export default async function SellerOrdersPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const q = await searchParams;
  const { boutique } = await requireSeller(locale);
  const status = STATUSES.find((s) => s === sp(q.status));
  const [orders, counts] = await Promise.all([
    db.sellerOrder.findMany({
      where: { boutiqueId: boutique.id, ...(status ? { status } : {}) }, orderBy: { createdAt: "desc" }, take: 200,
      include: { order: { select: { number: true, contactName: true, city: true } }, items: { select: { quantity: true } }, requests: { where: { status: "OPEN" }, select: { id: true } } },
    }),
    db.sellerOrder.groupBy({ by: ["status"], where: { boutiqueId: boutique.id }, _count: true }),
  ]);
  const c = (s: FulfillmentStatus) => counts.find((x) => x.status === s)?._count ?? 0;
  return (
    <div>
      <PageHeader title={d.seller.orders.title} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={href(locale, "/seller/orders")} className={`rounded-full px-3 py-1 text-xs ${!status ? "bg-charcoal text-cream" : "bg-sand"}`}>{d.common.all}</Link>
        {STATUSES.filter((s) => c(s) > 0).map((s) => (
          <Link key={s} href={href(locale, `/seller/orders?status=${s}`)} className={`rounded-full px-3 py-1 text-xs ${status === s ? "bg-charcoal text-cream" : "bg-sand"}`}>{d.orders.status[s]} ({c(s)})</Link>
        ))}
      </div>
      {orders.length === 0 ? <EmptyState title={d.seller.orders.empty} /> : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead><tr><th>{d.orders.number}</th><th>{d.common.date}</th><th>{d.seller.orders.customer}</th><th>{d.orders.items}</th><th>{d.orders.total}</th><th>{d.common.status}</th></tr></thead>
            <tbody>
              {orders.map((so) => (
                <tr key={so.id}>
                  <td><Link className="link font-medium" href={href(locale, `/seller/orders/${so.id}`)} dir="ltr">{so.order.number}</Link>{so.requests.length > 0 && <Badge tone="warning">{d.seller.orders.requests}</Badge>}</td>
                  <td className="text-sm">{formatDate(so.createdAt, locale, true)}{so.status === "PENDING" && <p className="text-[11px] text-warning">{fmt(d.seller.orders.expiresAt, { date: formatDate(so.expiresAt, locale, true) })}</p>}</td>
                  <td className="text-sm">{so.order.contactName}<p className="text-xs text-muted">{so.order.city}</p></td>
                  <td className="tabular-nums">{so.items.reduce((s, i) => s + i.quantity, 0)}</td>
                  <td className="tabular-nums">{formatPrice(so.total.toString(), locale)}</td>
                  <td><Badge tone={statusTone(so.status)}>{d.orders.status[so.status]}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
