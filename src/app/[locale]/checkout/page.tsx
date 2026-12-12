import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { formatPrice, href } from "@/i18n";
import { requireUser } from "@/server/auth/session";
import { getCartView } from "@/server/services/cart";
import { db } from "@/lib/db";
import { CheckoutForm } from "@/components/shop/checkout-form";

export const metadata: Metadata = { robots: { index: false } };

export default async function CheckoutPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale, href(locale, "/checkout"));
  const cart = await getCartView(user.id, locale);
  if (!cart.groups.length || cart.blocking || cart.priceChanged) redirect(href(locale, "/cart"));
  const addr = await db.address.findFirst({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
  return (
    <div className="container-page py-12">
      <h1 className="mb-8 font-display text-5xl">{d.checkout.title}</h1>
      <CheckoutForm expectedTotal={cart.total} email={user.email} defaults={addr ? { ...addr } : null}>
        <div className="card p-6">
          <h2 className="font-display text-2xl">{d.checkout.summary}</h2>
          {cart.groups.map((g) => (
            <div key={g.boutique.id} className="mt-4 border-t border-sand pt-3 text-sm">
              <p className="font-medium">{g.boutique.name}</p>
              <ul className="mt-1 space-y-1 text-muted">
                {g.lines.map((l) => <li key={l.productId} className="flex justify-between gap-2"><span className="truncate"><span className="ltr-nums">{l.quantity} ×</span> {l.product!.title}</span><span className="ltr-nums shrink-0">{formatPrice(l.lineTotal, locale)}</span></li>)}
                <li className="flex justify-between"><span>{d.cart.delivery}</span><span className="ltr-nums">{Number(g.delivery) === 0 ? d.cart.freeDelivery : formatPrice(g.delivery, locale)}</span></li>
              </ul>
            </div>
          ))}
          <div className="mt-4 flex justify-between border-t border-sand pt-4 text-lg font-semibold"><span>{d.checkout.total}</span><span className="ltr-nums">{formatPrice(cart.total, locale)}</span></div>
          <p className="mt-1 text-xs text-muted">{d.checkout.cod}</p>
        </div>
      </CheckoutForm>
    </div>
  );
}
