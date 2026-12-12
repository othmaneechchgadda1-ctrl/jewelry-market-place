"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@/components/providers";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { addToCartAction, toggleFavoriteAction, toggleFollowAction, contactSellerAction, reportProductAction } from "@/app/actions/shop";
import { HeartIcon, BagIcon } from "@/components/ui/icons";
import { href } from "@/i18n/config";
import { fmt as fmtI } from "@/i18n";

export function Gallery({ images, title }: { images: { url: string }[]; title: string }) {
  const [i, setI] = useState(0);
  const { dict } = useI18n();
  if (!images.length) return <div className="aspect-square rounded-[2rem] bg-sand" />;
  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-sand">
        <Image src={images[i].url} alt={title} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto" role="tablist" aria-label={dict.seller.form.images}>
          {images.map((img, k) => (
            <button key={img.url} role="tab" aria-selected={k === i} onClick={() => setI(k)}
              className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${k === i ? "border-champagne" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <Image src={img.url} alt="" fill sizes="80px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AddToCart({ productId, available }: { productId: string; available: number }) {
  const { dict, locale } = useI18n();
  if (available <= 0) return <button className="btn-primary w-full py-3.5" disabled>{dict.product.outOfStock}</button>;
  return (
    <ActionForm action={addToCartAction.bind(null, productId)} successText={dict.product.addedToCart} className="space-y-3">
      <div className="flex gap-3">
        <label className="sr-only" htmlFor="qty">{dict.cart.quantity}</label>
        <select id="qty" name="quantity" className="input w-24" defaultValue="1">
          {Array.from({ length: Math.min(available, 10) }, (_, k) => k + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <SubmitButton className="btn-primary flex-1 py-3.5"><BagIcon size={18} /> {dict.product.addToCart}</SubmitButton>
      </div>
      <Link href={href(locale, "/cart")} className="link block text-center text-sm">{dict.nav.cart} →</Link>
    </ActionForm>
  );
}

export function FavoriteButton({ productId, active, signedIn }: { productId: string; active: boolean; signedIn: boolean }) {
  const { dict, locale } = useI18n();
  const [on, setOn] = useState(active);
  const [pending, start] = useTransition();
  if (!signedIn) return <Link href={href(locale, "/auth/sign-in")} className="btn-outline w-full" title={dict.product.signInToFavorite}><HeartIcon size={18} /> {dict.product.favorite}</Link>;
  return (
    <button className="btn-outline w-full" aria-pressed={on} disabled={pending}
      onClick={() => start(async () => { setOn(!on); await toggleFavoriteAction(productId); })}>
      <HeartIcon size={18} filled={on} className={on ? "text-danger" : ""} /> {on ? dict.product.unfavorite : dict.product.favorite}
    </button>
  );
}

export function FollowButton({ boutiqueId, active, signedIn }: { boutiqueId: string; active: boolean; signedIn: boolean }) {
  const { dict, locale } = useI18n();
  const [on, setOn] = useState(active);
  const [pending, start] = useTransition();
  if (!signedIn) return <Link href={href(locale, "/auth/sign-in")} className="btn-outline btn-sm">{dict.boutique.follow}</Link>;
  return (
    <button className={on ? "btn-primary btn-sm" : "btn-outline btn-sm"} aria-pressed={on} disabled={pending} onClick={() => start(async () => { setOn(!on); await toggleFollowAction(boutiqueId); })}>
      {on ? dict.boutique.following : dict.boutique.follow}
    </button>
  );
}

export function ContactSeller({ boutiqueId, productId, productTitle, signedIn }: { boutiqueId: string; productId: string | null; productTitle?: string; signedIn: boolean }) {
  const { dict, locale } = useI18n();
  if (!signedIn) return <Link className="link text-sm" href={href(locale, "/auth/sign-in")}>{dict.product.contactSeller}</Link>;
  return (
    <details className="group">
      <summary className="link cursor-pointer text-sm">{dict.product.contactSeller}</summary>
      <ActionForm action={contactSellerAction.bind(null, boutiqueId, productId)} successText={dict.product.contactSent} resetOnSuccess className="mt-3 space-y-2">
        <input name="subject" className="input" defaultValue={productTitle ? fmtI(dict.product.contactSubject, { product: productTitle }) : ""} maxLength={150} required aria-label={dict.orders.disputeSubject} />
        <textarea name="body" className="input min-h-24" placeholder={dict.product.contactBody} maxLength={3000} required />
        <SubmitButton className="btn-outline btn-sm">{dict.account.send}</SubmitButton>
      </ActionForm>
    </details>
  );
}

export function ReportProduct({ productId }: { productId: string }) {
  const { dict } = useI18n();
  return (
    <details>
      <summary className="cursor-pointer text-xs text-muted hover:text-danger">{dict.product.report}</summary>
      <ActionForm action={reportProductAction.bind(null, productId)} successText={dict.product.reportSent} resetOnSuccess className="mt-2 space-y-2">
        <textarea name="reason" className="input min-h-20 text-xs" placeholder={dict.product.reportReason} minLength={5} maxLength={1000} required />
        <SubmitButton className="btn-outline btn-sm">{dict.common.submit}</SubmitButton>
      </ActionForm>
    </details>
  );
}

/** Records a product view (once per page load). Server de-duplicates by IP. */
export function ViewBeacon({ productId }: { productId: string }) {
  useEffect(() => {
    const body = JSON.stringify({ type: "PRODUCT_VIEW", productId });
    fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [productId]);
  return null;
}
