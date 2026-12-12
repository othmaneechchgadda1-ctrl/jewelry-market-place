import Link from "next/link";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatDate, formatPrice, href } from "@/i18n";
import { db } from "@/lib/db";
import { audit } from "@/server/audit";
import { requireRole } from "@/server/auth/session";
import { PageHeader } from "@/components/dashboard/shell";
import { Badge, statusTone } from "@/components/ui/badges";

export default async function AdminOrderDetail({ params }: PageProps<{ id: string }>) {
  const { locale, dict: d, id } = await pageLocale(params);
  const me = await requireRole(locale, "ADMIN");
  const o = await db.order.findUnique({
    where: { id },
    include: { buyer: { select: { email: true } }, sellerOrders: { include: { boutique: { select: { name: true, id: true } }, items: true, history: { orderBy: { createdAt: "asc" } }, commission: true, payment: true, shipment: true } }, disputes: { select: { id: true, subject: true, status: true } } },
  });
  if (!o) notFound();
  await audit({ actorId: me.id, action: "admin.order_viewed", entityType: "Order", entityId: o.id });
  return (
    <div className="space-y-6">
      <Link className="link text-sm" href={href(locale, "/admin/orders")}>← {d.admin.nav.orders}</Link>
      <PageHeader title={o.number} intro={<>{formatDate(o.createdAt, locale, true)} · {o.contactName} · <span dir="ltr">{o.buyer.email}</span> · {o.city}</>} actions={<Badge tone={statusTone(o.status)}>{d.orders.status[o.status]}</Badge>} />
      {o.sellerOrders.map((so) => (
        <section key={so.id} className="card p-5 text-sm">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Link className="font-medium hover:underline" href={href(locale, `/admin/verifications/${so.boutique.id}`)}>{so.boutique.name}</Link>
            <Badge tone={statusTone(so.status)}>{d.orders.status[so.status]}</Badge>
            {so.payment && <span className="text-muted">{d.orders.paymentStatus[so.payment.status]}</span>}
            <span className="ms-auto tabular-nums">{formatPrice(so.total.toString(), locale)}</span>
          </div>
          <ul className="mb-3 space-y-1">{so.items.map((it) => <li key={it.id}>{it.titleSnapshot} × {it.quantity} — <span className="tabular-nums">{formatPrice(it.unitPrice.toString(), locale)}</span></li>)}</ul>
          {so.commission && <p className="text-muted">{d.seller.stats.commissions}: {formatPrice(so.commission.amount.toString(), locale)} ({so.commission.ratePercent.toString()} %, {so.commission.status})</p>}
          {so.shipment && <p className="text-muted">{so.shipment.carrier} {so.shipment.trackingNumber}</p>}
          <p className="mt-2 text-xs text-muted">{so.history.map((h) => `${d.orders.status[h.toStatus]} ${formatDate(h.createdAt, locale, true)}`).join(" → ")}</p>
        </section>
      ))}
      {o.disputes.length > 0 && (
        <section className="card p-5 text-sm"><h2 className="mb-2 font-display text-xl">{d.admin.nav.disputes}</h2>
          {o.disputes.map((x) => <p key={x.id}><Link className="link" href={href(locale, `/admin/disputes/${x.id}`)}>{x.subject}</Link> <Badge tone={statusTone(x.status)}>{d.admin.disputes.status[x.status]}</Badge></p>)}
        </section>
      )}
    </div>
  );
}
