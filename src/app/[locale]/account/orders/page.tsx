import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";
import { EmptyState } from "@/components/ui/empty";

export default async function OrdersPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const orders = await db.order.findMany({
    where: { buyerId: user.id }, orderBy: { createdAt: "desc" }, take: 100,
    include: { items: { select: { quantity: true } }, sellerOrders: { select: { boutique: { select: { name: true } } } } },
  });
  return (
    <div>
      <PageHeader title={d.orders.title} />
      {orders.length === 0 ? <EmptyState title={d.orders.empty}><Link className="btn-primary mt-2" href={href(locale, "/products")}>{d.home.shopJewelry}</Link></EmptyState> : (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={o.id} className="card flex flex-wrap items-center gap-4 p-5">
              <div className="min-w-0 flex-1">
                <p className="font-medium" dir="ltr">{o.number}</p>
                <p className="text-sm text-muted">{formatDate(o.createdAt, locale)} · {o.items.reduce((s, i) => s + i.quantity, 0)} {d.orders.items.toLowerCase()} · {o.sellerOrders.map((s) => s.boutique.name).join(", ")}</p>
              </div>
              <span className="tabular-nums font-medium">{formatPrice(o.totalAmount.toString(), locale)}</span>
              <Badge tone={statusTone(o.status)}>{d.orders.status[o.status]}</Badge>
              <Link className="btn-outline btn-sm" href={href(locale, `/account/orders/${o.id}`)}>{d.orders.view}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
