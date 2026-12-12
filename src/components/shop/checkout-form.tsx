"use client";
import Link from "next/link";
import { ActionForm, Field, SubmitButton } from "@/components/forms/action-form";
import { useI18n } from "@/components/providers";
import { placeOrderAction } from "@/app/actions/shop";
import { href } from "@/i18n/config";

type Addr = { fullName: string; phone: string; line1: string; line2: string | null; city: string; postalCode: string | null; instructions: string | null } | null;

export function CheckoutForm({ expectedTotal, defaults, email, children }: { expectedTotal: string; defaults: Addr; email: string; children: React.ReactNode }) {
  const { locale, dict: d } = useI18n();
  return (
    <ActionForm action={placeOrderAction.bind(null, locale)} className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <input type="hidden" name="expectedTotal" value={expectedTotal} />
      <div className="space-y-8">
        <fieldset className="card space-y-4 p-6">
          <legend className="font-display text-2xl">{d.checkout.contact}</legend>
          <Field label={d.checkout.fullName} name="fullName"><input id="fullName" name="fullName" autoComplete="name" required defaultValue={defaults?.fullName} className="input" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={d.checkout.phone} name="phone"><input id="phone" name="phone" type="tel" autoComplete="tel" required dir="ltr" defaultValue={defaults?.phone} className="input text-start" /></Field>
            <Field label={d.checkout.email} name="email"><input id="email" name="email" type="email" autoComplete="email" required defaultValue={email} className="input" /></Field>
          </div>
        </fieldset>
        <fieldset className="card space-y-4 p-6">
          <legend className="font-display text-2xl">{d.checkout.delivery}</legend>
          <Field label={d.checkout.line1} name="line1"><input id="line1" name="line1" autoComplete="address-line1" required defaultValue={defaults?.line1} className="input" /></Field>
          <Field label={d.checkout.line2} name="line2"><input id="line2" name="line2" autoComplete="address-line2" defaultValue={defaults?.line2 ?? ""} className="input" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={d.checkout.city} name="city"><input id="city" name="city" autoComplete="address-level2" required defaultValue={defaults?.city} className="input" /></Field>
            <Field label={d.checkout.postalCode} name="postalCode"><input id="postalCode" name="postalCode" autoComplete="postal-code" inputMode="numeric" defaultValue={defaults?.postalCode ?? ""} className="input" /></Field>
          </div>
          <Field label={d.checkout.instructions} name="instructions"><textarea id="instructions" name="instructions" maxLength={500} defaultValue={defaults?.instructions ?? ""} className="input min-h-20" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="saveAddress" className="accent-charcoal" defaultChecked={!defaults} /> {d.checkout.saveAddress}</label>
        </fieldset>
        <fieldset className="card space-y-3 p-6">
          <legend className="font-display text-2xl">{d.checkout.payment}</legend>
          <label className="flex items-start gap-3 rounded-xl border border-champagne bg-champagne-light/30 p-4">
            <input type="radio" name="paymentMethod" value="CASH_ON_DELIVERY" defaultChecked className="mt-1 accent-charcoal" />
            <span><span className="font-medium">{d.checkout.cod}</span><span className="block text-xs text-muted">{d.checkout.codNote}</span></span>
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-sand p-4 opacity-60">
            <input type="radio" disabled className="mt-1" />
            <span className="text-sm">{d.checkout.onlineSoon}</span>
          </label>
        </fieldset>
      </div>
      <aside className="h-fit space-y-4 lg:sticky lg:top-36">
        {children}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acceptTerms" required className="mt-1 accent-charcoal" />
          <span>{d.checkout.agreeTerms} <Link className="link" href={href(locale, "/pages/terms")} target="_blank">{d.footer.terms}</Link> · <Link className="link" href={href(locale, "/pages/returns")} target="_blank">{d.footer.returns}</Link></span>
        </label>
        <SubmitButton className="btn-primary w-full py-3.5">{d.checkout.placeOrder}</SubmitButton>
        <Link href={href(locale, "/cart")} className="link block text-center text-sm">← {d.cart.title}</Link>
      </aside>
    </ActionForm>
  );
}
