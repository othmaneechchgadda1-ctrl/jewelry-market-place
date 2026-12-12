import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatPrice, formatWeight, href } from "@/i18n";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";
import { requireUser } from "@/server/auth/session";
import { Badge, statusTone } from "@/components/ui/badges";
import { RequestButton, ReviewForm, DisputeForm, DisputeReply } from "@/components/orders/buyer-actions";

const RETURN_DAYS = 14;

export default async function OrderDetailPage({ params }: PageProps<{ id: string }>) {
  const { locale, dict: d, id } = await pageLocale(params);
  const user = await requireUser(locale);
  // Buyer-facing order view: OrderItem.pricingSnapshot (private seller pricing) is deliberately NOT selected.
  const order = await db.order.findFirst({
    where: { id, buyerId: user.id },
    include: {
      sellerOrders: {
        orderBy: { createdAt: "asc" },
        include: {
          boutique: { select: { name: true, slug: true } },
          items: { select: { id: true, quantity: true, unitPrice: true, lineTotal: true, titleSnapshot: true, metalSnapshot: true, weightSnapshot: true, imageSnapshot: true, product: { select: { slug: true, status: true } }, review: { select: { id: true, rating: true } } } },
          shipment: true, history: { orderBy: { createdAt: "asc" } }, requests: { orderBy: { createdAt: "desc" } }, payment: { select: { status: true } },
        },
      },
      disputes: { orderBy: { createdAt: "desc" }, include: { messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true, role: true } } } } } },
    },
  });
  if (!order) notFound();
  const o = d.orders;
  return (
    <div className="space-y-6">
      <Link href={href(locale, "/account/orders")} className="link text-sm">← {o.title}</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{o.number}</p>
          <h1 className="font-display text-4xl" dir="ltr">{order.number}</h1>
          <p className="text-sm text-muted">{fmt(o.placedOn, { date: formatDate(order.createdAt, locale, true) })}</p>
        </div>
        <Badge tone={statusTone(order.status)}>{o.status[order.status]}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          {order.sellerOrders.map((so) => {
            const days = so.deliveredAt ? (Date.now() - so.deliveredAt.getTime()) / 86400_000 : Infinity;
            const openRequest = so.requests.find((r) => r.status === "OPEN");
            return (
              <section key={so.id} className="card overflow-hidden">
                <header className="flex flex-wrap items-center gap-3 border-b border-sand bg-cream/50 px-5 py-3">
                  <Link className="font-medium hover:underline" href={href(locale, `/boutiques/${so.boutique.slug}`)}>{fmt(o.fromBoutique, { boutique: so.boutique.name })}</Link>
                  <Badge tone={statusTone(so.status)}>{o.status[so.status]}</Badge>
                  {so.payment && <span className="text-xs text-muted">{o.paymentStatus[so.payment.status]}</span>}
                  <span className="ms-auto tabular-nums font-medium">{formatPrice(so.total.toString(), locale)}</span>
                </header>
                <ul className="divide-y divide-sand">
                  {so.items.map((it) => {
                    const img = mediaUrl(it.imageSnapshot);
                    return (
                      <li key={it.id} className="flex flex-wrap gap-4 p-5">
                        {img ? <Image src={img} alt="" width={72} height={72} className="h-18 w-18 rounded-lg object-cover" /> : <div className="h-18 w-18 rounded-lg bg-sand" />}
                        <div className="min-w-0 flex-1">
                          {it.product?.status === "PUBLISHED" ? <Link className="font-medium hover:underline" href={href(locale, `/products/${it.product.slug}`)}>{it.titleSnapshot}</Link> : <p className="font-medium">{it.titleSnapshot}</p>}
                          <p className="text-sm text-muted">{it.metalSnapshot} · {formatWeight(it.weightSnapshot.toString(), locale)} · × {it.quantity}</p>
                          <p className="text-sm tabular-nums">{formatPrice(it.unitPrice.toString(), locale)}</p>
                          {so.status === "DELIVERED" && (it.review ? <p className="mt-2 text-xs text-success">{o.reviewed} · {"★".repeat(it.review.rating)}</p> : <div className="mt-2"><ReviewForm orderItemId={it.id} /></div>)}
                        </div>
                        <p className="tabular-nums">{formatPrice(it.lineTotal.toString(), locale)}</p>
                      </li>
                    );
                  })}
                </ul>
                <div className="space-y-4 border-t border-sand px-5 py-4 text-sm">
                  <div className="flex justify-between text-muted"><span>{d.checkout.deliveryCharges}</span><span className="tabular-nums">{formatPrice(so.deliveryFee.toString(), locale)}</span></div>
                  {so.rejectionReason && so.status === "CANCELLED" && <p className="text-danger">{o.rejectionReason}: {so.rejectionReason === "expired" ? o.status.CANCELLED : so.rejectionReason}</p>}
                  {so.shipment && (
                    <div className="rounded-lg bg-cream/60 p-3">
                      <p className="font-medium">{o.shipment}</p>
                      <p>{o.carrier}: {so.shipment.carrier}{so.shipment.trackingNumber && <> · {o.tracking}: <span dir="ltr">{so.shipment.trackingNumber}</span></>}</p>
                      {so.shipment.trackingUrl && <a className="link" href={so.shipment.trackingUrl} target="_blank" rel="noopener noreferrer nofollow">{o.trackingLink} ↗</a>}
                    </div>
                  )}
                  <details>
                    <summary className="cursor-pointer text-muted">{o.history}</summary>
                    <ol className="mt-2 space-y-1 border-s border-sand ps-4">
                      {so.history.map((h) => <li key={h.id}>{o.status[h.toStatus]} <span className="text-muted">· {formatDate(h.createdAt, locale, true)}</span></li>)}
                    </ol>
                  </details>
                  {so.requests.length > 0 && (
                    <ul className="space-y-1">
                      {so.requests.map((r) => (
                        <li key={r.id}><Badge tone={statusTone(r.status)}>{o.requestType[r.type]} · {o.requestStatus[r.status]}</Badge> <span className="text-muted">{r.reason}</span>{r.response && <span> — {r.response}</span>}</li>
                      ))}
                    </ul>
                  )}
                  {!openRequest && (
                    <div className="flex flex-wrap gap-2">
                      {["PENDING", "ACCEPTED", "PREPARING"].includes(so.status) && <RequestButton sellerOrderId={so.id} type="CANCELLATION" />}
                      {so.status === "DELIVERED" && days <= RETURN_DAYS && <RequestButton sellerOrderId={so.id} type="RETURN" />}
                    </div>
                  )}
                  {openRequest && <p className="text-warning">{o.requestOpen}</p>}
                </div>
              </section>
            );
          })}

          <section className="card space-y-4 p-5">
            {order.disputes.map((dp) => (
              <div key={dp.id} className="space-y-2 rounded-xl border border-sand p-4">
                <div className="flex items-center gap-2"><p className="font-medium">{dp.subject}</p><Badge tone={statusTone(dp.status)}>{d.admin.disputes.status[dp.status]}</Badge></div>
                {dp.resolution && <p className="text-sm text-success">{d.admin.disputes.resolution}: {dp.resolution}</p>}
                <ol className="space-y-2 text-sm">
                  {dp.messages.map((m) => <li key={m.id}><span className="font-medium">{m.author.role === "ADMIN" ? "Dahab" : m.author.name}</span> <span className="text-xs text-muted">{formatDate(m.createdAt, locale, true)}</span><p className="whitespace-pre-line">{m.body}</p></li>)}
                </ol>
                {dp.status !== "CLOSED" && <DisputeReply disputeId={dp.id} />}
              </div>
            ))}
            <DisputeForm orderId={order.id} sellerOrders={order.sellerOrders.map((s) => ({ id: s.id, name: s.boutique.name }))} />
          </section>
        </div>

        <aside className="space-y-4">
          <div className="card space-y-2 p-5 text-sm">
            <div className="flex justify-between"><span className="text-muted">{d.cart.subtotal}</span><span className="tabular-nums">{formatPrice(order.subtotal.toString(), locale)}</span></div>
            <div className="flex justify-between"><span className="text-muted">{d.checkout.deliveryCharges}</span><span className="tabular-nums">{formatPrice(order.deliveryTotal.toString(), locale)}</span></div>
            <div className="flex justify-between border-t border-sand pt-2 font-medium"><span>{o.total}</span><span className="tabular-nums">{formatPrice(order.totalAmount.toString(), locale)}</span></div>
            <p className="pt-2 text-xs text-muted">{d.checkout.paymentMethod}: {d.checkout.cod} · {o.paymentStatus[order.paymentStatus]}</p>
          </div>
          <div className="card p-5 text-sm">
            <p className="mb-1 font-medium">{d.checkout.delivery}</p>
            <p>{order.contactName}</p>
            <p dir="ltr" className="text-start">{order.contactPhone}</p>
            <p>{order.addressLine1}{order.addressLine2 ? `, ${order.addressLine2}` : ""}</p>
            <p>{order.city} {order.postalCode}</p>
            {order.instructions && <p className="mt-1 text-muted">{order.instructions}</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
