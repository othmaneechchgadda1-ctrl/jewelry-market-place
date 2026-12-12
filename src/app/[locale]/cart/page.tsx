import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatPrice, href } from "@/i18n";
import { getCurrentUser } from "@/server/auth/session";
import { getCartView } from "@/server/services/cart";
import { EmptyState } from "@/components/ui/empty";
import { Alert } from "@/components/ui/alert";
import { VerifiedBadge } from "@/components/ui/badges";
import { updateCartAction, removeCartAction, acknowledgePricesAction } from "@/app/actions/shop";

export const metadata: Metadata = { robots: { index: false } };

export default async function CartPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await getCurrentUser();
  const cart = await getCartView(user?.id ?? null, locale);
  if (!cart.groups.length && !cart.orphans.length) {
    return (
      <div className="container-page py-16">
        <h1 className="mb-8 font-display text-5xl">{d.cart.title}</h1>
        <EmptyState title={d.cart.empty}><Link href={href(locale, "/products")} className="btn-primary mt-2">{d.cart.continueShopping}</Link></EmptyState>
      </div>
    );
  }
  return (
    <div className="container-page py-12">
      <h1 className="font-display text-5xl">{d.cart.title}</h1>
      <p className="mt-2 text-sm text-muted">{d.cart.groupedNote}</p>
      {cart.priceChanged && (
        <div className="mt-6">
          <Alert tone="warning" title={d.checkout.priceChangesTitle}>
            <p>{d.checkout.priceChangesBody}</p>
            <form action={acknowledgePricesAction} className="mt-3"><button className="btn-primary btn-sm">{fmt(d.checkout.confirmNewTotal, { total: formatPrice(cart.total, locale) })}</button></form>
          </Alert>
        </div>
      )}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {cart.groups.map((g) => (
            <section key={g.boutique.id} className="card p-5">
              <header className="mb-4 flex items-center justify-between gap-3 border-b border-sand pb-3">
                <Link href={href(locale, `/boutiques/${g.boutique.slug}`)} className="flex items-center gap-1.5 font-display text-xl">{g.boutique.name} {g.boutique.verified && <VerifiedBadge label={d.boutique.verified} compact />}</Link>
                <span className="text-xs text-muted">{g.boutique.city}</span>
              </header>
              {!g.codEnabled && <div className="mb-3"><Alert tone="error">{fmt(d.checkout.codUnavailable, { boutique: g.boutique.name })}</Alert></div>}
              <ul className="divide-y divide-sand">
                {g.lines.map((l) => (
                  <li key={l.productId} className="flex gap-4 py-4">
                    <Link href={href(locale, `/products/${l.product!.slug}`)} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-sand">
                      {l.product!.images[0] && <Image src={l.product!.images[0].url} alt="" fill sizes="96px" className="object-cover" />}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={href(locale, `/products/${l.product!.slug}`)} className="font-medium hover:text-champagne-dark">{l.product!.title}</Link>
                      <p className="text-xs text-muted">{l.product!.metal.name}</p>
                      <p className="ltr-nums mt-1 text-sm font-semibold">{formatPrice(l.currentPrice!, locale)}</p>
                      {l.priceChanged && <p className="text-xs text-warning">{fmt(d.cart.priceChanged, { old: formatPrice(l.priceAtAdd, locale), new: formatPrice(l.currentPrice!, locale) })}</p>}
                      {!l.available && <p className="text-xs text-danger">{d.cart.unavailable}</p>}
                      {l.available && l.insufficient && <p className="text-xs text-danger">{fmt(d.cart.insufficientStock, { count: l.product!.available })}</p>}
                      <div className="mt-2 flex items-center gap-3">
                        <form action={updateCartAction.bind(null, l.productId)} className="flex items-center gap-1">
                          <label className="sr-only" htmlFor={`q-${l.productId}`}>{d.cart.quantity}</label>
                          <input id={`q-${l.productId}`} name="quantity" type="number" min={1} max={20} defaultValue={l.quantity} className="input w-20 py-1.5" />
                          <button className="btn-ghost btn-sm">{d.common.apply}</button>
                        </form>
                        <form action={removeCartAction.bind(null, l.productId)}><button className="text-xs text-muted underline hover:text-danger">{d.cart.remove}</button></form>
                      </div>
                    </div>
                    <p className="ltr-nums shrink-0 text-sm font-semibold">{formatPrice(l.lineTotal, locale)}</p>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1 border-t border-sand pt-3 text-sm">
                <div className="flex justify-between"><dt className="text-muted">{d.cart.boutiqueSubtotal}</dt><dd className="ltr-nums">{formatPrice(g.subtotal, locale)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{d.cart.delivery}</dt><dd className="ltr-nums">{Number(g.delivery) === 0 ? d.cart.freeDelivery : formatPrice(g.delivery, locale)}</dd></div>
              </dl>
            </section>
          ))}
          {cart.orphans.map((l) => (
            <div key={l.productId} className="card flex items-center justify-between p-4">
              <p className="text-sm text-danger">{d.cart.unavailable}</p>
              <form action={removeCartAction.bind(null, l.productId)}><button className="btn-outline btn-sm">{d.cart.remove}</button></form>
            </div>
          ))}
        </div>
        <aside className="card h-fit p-6 lg:sticky lg:top-36">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>{d.cart.subtotal}</dt><dd className="ltr-nums">{formatPrice(cart.subtotal, locale)}</dd></div>
            <div className="flex justify-between"><dt>{d.cart.delivery}</dt><dd className="ltr-nums">{formatPrice(cart.delivery, locale)}</dd></div>
            <div className="flex justify-between border-t border-sand pt-3 text-base font-semibold"><dt>{d.cart.total}</dt><dd className="ltr-nums">{formatPrice(cart.total, locale)}</dd></div>
          </dl>
          {cart.blocking || cart.priceChanged ? (
            <button className="btn-primary mt-6 w-full" disabled>{d.cart.checkout}</button>
          ) : user ? (
            <Link href={href(locale, "/checkout")} className="btn-primary mt-6 w-full">{d.cart.checkout}</Link>
          ) : (
            <>
              <Link href={href(locale, `/auth/sign-in?next=${encodeURIComponent(href(locale, "/checkout"))}`)} className="btn-primary mt-6 w-full">{d.cart.checkout}</Link>
              <p className="mt-2 text-center text-xs text-muted">{d.cart.signInToCheckout}</p>
            </>
          )}
          <p className="mt-4 text-xs text-muted">{d.checkout.codNote}</p>
        </aside>
      </div>
    </div>
  );
}
