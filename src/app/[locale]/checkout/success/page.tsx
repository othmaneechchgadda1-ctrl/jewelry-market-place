import Link from "next/link";
import { notFound } from "next/navigation";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { formatPrice, href } from "@/i18n";
import { requireUser } from "@/server/auth/session";
import { db } from "@/lib/db";

export const metadata = { robots: { index: false } };

export default async function SuccessPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale);
  const id = sp((await searchParams).order);
  const order = id ? await db.order.findFirst({ where: { id, buyerId: user.id }, include: { items: true, sellerOrders: { include: { boutique: { select: { name: true } } } } } }) : null;
  if (!order) notFound();
  return (
    <div className="container-page max-w-3xl py-16">
      <div className="card p-8 sm:p-10">
        <p className="eyebrow">✓ {d.checkout.orderNumber}: <span className="ltr-nums">{order.number}</span></p>
        <h1 className="mt-3 font-display text-4xl">{d.checkout.successTitle}</h1>
        <p className="mt-3 text-muted">{d.checkout.successBody}</p>
        <table className="table mt-8">
          <thead><tr><th>{d.orders.items}</th><th>{d.cart.quantity}</th><th className="text-end">{d.product.price}</th></tr></thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id}><td>{i.titleSnapshot}</td><td className="ltr-nums">{i.quantity}</td><td className="ltr-nums text-end">{formatPrice(i.lineTotal, locale)}</td></tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-6 space-y-1 text-sm">
          <div className="flex justify-between"><dt>{d.cart.subtotal}</dt><dd className="ltr-nums">{formatPrice(order.subtotal, locale)}</dd></div>
          <div className="flex justify-between"><dt>{d.checkout.deliveryCharges}</dt><dd className="ltr-nums">{formatPrice(order.deliveryTotal, locale)}</dd></div>
          <div className="flex justify-between text-lg font-semibold"><dt>{d.checkout.total}</dt><dd className="ltr-nums">{formatPrice(order.totalAmount, locale)}</dd></div>
          <div className="flex justify-between"><dt>{d.checkout.paymentMethod}</dt><dd>{d.checkout.cod}</dd></div>
          <div className="flex justify-between gap-6"><dt>{d.checkout.deliveryAddress}</dt><dd className="text-end">{order.contactName}, {order.addressLine1}{order.addressLine2 ? `, ${order.addressLine2}` : ""}, {order.city} {order.postalCode ?? ""}</dd></div>
        </dl>
        <Link href={href(locale, `/account/orders/${order.id}`)} className="btn-primary mt-8">{d.checkout.viewOrder}</Link>
      </div>
    </div>
  );
}
