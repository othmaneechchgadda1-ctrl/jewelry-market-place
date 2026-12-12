import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatPrice, formatWeight, href } from "@/i18n";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";
import { requireSeller } from "@/server/seller-context";
import { Badge, statusTone } from "@/components/ui/badges";
import { SellerOrderControls, ResolveRequest } from "@/components/orders/seller-actions";

type Snap = { metalValue?: string; middlemanValue?: string; marginValue?: string; stonesValue?: string } | null;

export default async function SellerOrderDetail({ params }: PageProps<{ id: string }>) {
  const { locale, dict: d, id } = await pageLocale(params);
  const { boutique } = await requireSeller(locale);
  // Scoped to the seller's own boutique: another boutique's order id resolves to 404.
  const so = await db.sellerOrder.findFirst({
    where: { id, boutiqueId: boutique.id },
    include: {
      order: true, items: true, shipment: true, invoice: true, commission: true, payment: true,
      history: { orderBy: { createdAt: "asc" } }, requests: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!so) notFound();
  const s = d.seller.orders;
  const f = d.seller.form;
  return (
    <div className="space-y-6">
      <Link href={href(locale, "/seller/orders")} className="link text-sm">← {s.title}</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl" dir="ltr">{so.order.number}</h1>
          <p className="text-sm text-muted">{fmt(d.orders.placedOn, { date: formatDate(so.createdAt, locale, true) })}</p>
          {so.status === "PENDING" && <p className="text-sm text-warning">{fmt(s.expiresAt, { date: formatDate(so.expiresAt, locale, true) })}</p>}
        </div>
        <Badge tone={statusTone(so.status)}>{d.orders.status[so.status]}</Badge>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <ul className="divide-y divide-sand">
              {so.items.map((it) => {
                const img = mediaUrl(it.imageSnapshot);
                const snap = it.pricingSnapshot as Snap;
                return (
                  <li key={it.id} className="flex flex-wrap gap-4 p-5">
                    {img ? <Image src={img} alt="" width={64} height={64} className="h-16 w-16 rounded-lg object-cover" /> : <div className="h-16 w-16 rounded-lg bg-sand" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{it.titleSnapshot}</p>
                      <p className="text-sm text-muted">{it.metalSnapshot} · {formatWeight(it.weightSnapshot.toString(), locale)} · × {it.quantity}</p>
                      <p className="text-sm">{s.agreedPrice}: <span className="tabular-nums">{formatPrice(it.unitPrice.toString(), locale)}</span></p>
                      {snap && (
                        <p className="mt-1 text-xs text-muted">
                          {f.metalValue} {formatPrice(snap.metalValue ?? "0", locale)} · {f.middlemanValue} {formatPrice(snap.middlemanValue ?? "0", locale)} · {f.marginValue} {formatPrice(snap.marginValue ?? "0", locale)}
                        </p>
                      )}
                    </div>
                    <p className="tabular-nums">{formatPrice(it.lineTotal.toString(), locale)}</p>
                  </li>
                );
              })}
            </ul>
            <div className="space-y-1 border-t border-sand px-5 py-4 text-sm">
              <div className="flex justify-between"><span className="text-muted">{d.cart.subtotal}</span><span className="tabular-nums">{formatPrice(so.subtotal.toString(), locale)}</span></div>
              <div className="flex justify-between"><span className="text-muted">{d.checkout.deliveryCharges}</span><span className="tabular-nums">{formatPrice(so.deliveryFee.toString(), locale)}</span></div>
              <div className="flex justify-between font-medium"><span>{d.orders.total}</span><span className="tabular-nums">{formatPrice(so.total.toString(), locale)}</span></div>
              {so.commission && <div className="flex justify-between text-muted"><span>{d.seller.stats.commissions} ({so.commissionRate.toString()}%)</span><span className="tabular-nums">−{formatPrice(so.commission.amount.toString(), locale)}</span></div>}
              {so.invoice && <p className="pt-1 text-xs text-muted">{fmt(s.invoice, { number: so.invoice.number, rate: so.invoice.taxRate.toString() })}</p>}
            </div>
          </section>
          <section className="card p-5"><SellerOrderControls sellerOrderId={so.id} status={so.status} /></section>
          {so.requests.length > 0 && (
            <section className="card space-y-3 p-5">
              <h2 className="font-display text-2xl">{s.requests}</h2>
              {so.requests.map((r) => (
                <div key={r.id} className="space-y-2 rounded-xl border border-sand p-3 text-sm">
                  <p><Badge tone={statusTone(r.status)}>{d.orders.requestType[r.type]} · {d.orders.requestStatus[r.status]}</Badge> <span className="text-muted">{formatDate(r.createdAt, locale, true)}</span></p>
                  <p>{r.reason}</p>
                  {r.response && <p className="text-muted">{s.response}: {r.response}</p>}
                  {r.status === "OPEN" && <ResolveRequest requestId={r.id} />}
                </div>
              ))}
            </section>
          )}
        </div>
        <aside className="space-y-4">
          <div className="card p-5 text-sm">
            <p className="mb-1 font-medium">{s.deliveryInfo}</p>
            <p>{so.order.contactName}</p>
            <p dir="ltr" className="text-start">{so.order.contactPhone}</p>
            <p dir="ltr" className="text-start">{so.order.contactEmail}</p>
            <p className="mt-1">{so.order.addressLine1}{so.order.addressLine2 ? `, ${so.order.addressLine2}` : ""}</p>
            <p>{so.order.city} {so.order.postalCode}</p>
            {so.order.instructions && <p className="mt-1 text-muted">{so.order.instructions}</p>}
            <p className="mt-2 text-xs text-muted">{d.checkout.cod}{so.payment && ` · ${d.orders.paymentStatus[so.payment.status]}`}</p>
          </div>
          {so.shipment && (
            <div className="card p-5 text-sm">
              <p className="mb-1 font-medium">{s.shipmentDetails}</p>
              <p>{so.shipment.carrier}{so.shipment.trackingNumber && ` · ${so.shipment.trackingNumber}`}</p>
              {so.shipment.trackingUrl && <a className="link" href={so.shipment.trackingUrl} target="_blank" rel="noopener noreferrer nofollow">{s.trackingUrl} ↗</a>}
            </div>
          )}
          <div className="card p-5 text-sm">
            <p className="mb-2 font-medium">{d.orders.history}</p>
            <ol className="space-y-1 border-s border-sand ps-4">
              {so.history.map((h) => <li key={h.id}>{d.orders.status[h.toStatus]} <span className="text-xs text-muted">· {formatDate(h.createdAt, locale, true)}</span>{h.note && <p className="text-xs text-muted">{h.note}</p>}</li>)}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
