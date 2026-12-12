import Link from "next/link";
import Image from "next/image";
import { fmt, formatPrice, getDictionary, href, type Locale } from "@/i18n";
import { VerifiedIcon, StarIcon, TruckIcon } from "@/components/ui/icons";

export type BoutiqueCardData = {
  slug: string; name: string; city: string; logo: string | null; verified: boolean; productCount: number; followerCount: number;
  rating: { combined: number | null; marketplaceCount: number; googleCount: number };
  /** Shop-window visuals: the boutique's cover, else a mosaic of its product photos. */
  cover: string | null; previews: string[];
  /** Public delivery terms the boutique set itself (never private pricing). */
  deliveryFee: string; freeFrom: string | null; cod: boolean;
};

export function deliveryLabel(b: Pick<BoutiqueCardData, "deliveryFee" | "freeFrom">, locale: Locale) {
  const d = getDictionary(locale);
  if (Number(b.deliveryFee) === 0) return d.boutique.deliveryFree;
  const fee = fmt(d.boutique.deliveryFee, { price: formatPrice(b.deliveryFee, locale) });
  return b.freeFrom ? `${fee} · ${fmt(d.boutique.freeFrom, { price: formatPrice(b.freeFrom, locale) })}` : fee;
}

/** Visual block: cover photo, or up to three product photos side by side. */
export function ShopWindow({ b, sizes, strip }: { b: Pick<BoutiqueCardData, "cover" | "previews">; sizes: string; strip?: boolean }) {
  if (b.cover) return <Image src={b.cover} alt="" fill sizes={sizes} className="object-cover transition duration-500 group-hover:scale-[1.03]" />;
  if (!b.previews.length) return <div className="absolute inset-0 bg-gradient-to-br from-champagne-light/70 to-sand" />;
  return (
    <div className={`absolute inset-0 grid gap-0.5 ${strip ? "grid-cols-3" : b.previews.length === 1 ? "grid-cols-1" : b.previews.length === 2 ? "grid-cols-2" : "grid-cols-[2fr_1fr] grid-rows-2"}`}>
      {b.previews.map((src, i) => (
        <div key={src + i} className={`relative overflow-hidden ${!strip && b.previews.length === 3 && i === 0 ? "row-span-2" : ""}`}>
          <Image src={src} alt="" fill sizes={sizes} className="object-cover transition duration-500 group-hover:scale-[1.04]" />
        </div>
      ))}
    </div>
  );
}

export function BoutiqueCard({ b, locale, sponsored, className = "" }: { b: BoutiqueCardData; locale: Locale; sponsored?: boolean; className?: string }) {
  const d = getDictionary(locale);
  return (
    <Link href={href(locale, `/boutiques/${b.slug}`)} className={`group block ${className}`}>
      <div className="relative">
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-sand">
        <ShopWindow b={b} sizes="(max-width:640px) 90vw, (max-width:1024px) 45vw, 30vw" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          {sponsored ? <span className="rounded-full bg-ivory/95 px-2.5 py-1 text-[11px] font-medium text-muted shadow-sm">{d.common.sponsored}</span> : <span />}
          {b.rating.combined !== null && (
            <span className="ltr-nums inline-flex items-center gap-1 rounded-full bg-ivory/95 px-2.5 py-1 text-xs font-semibold text-charcoal shadow-sm">
              <StarIcon size={13} className="fill-champagne text-champagne" />{b.rating.combined.toFixed(1)}
              <span className="font-normal text-muted">({b.rating.marketplaceCount + b.rating.googleCount})</span>
            </span>
          )}
        </div>
      </div>
        <div className="absolute bottom-0 start-3 translate-y-1/2">
          <div className="relative h-14 w-14 overflow-hidden rounded-full border-[3px] border-ivory bg-sand shadow-md">
            {b.logo && <Image src={b.logo} alt="" fill sizes="56px" className="object-cover" />}
          </div>
        </div>
      </div>
      <div className="px-1 pt-9">
        <p className="flex items-center gap-1.5 font-display text-xl leading-tight text-charcoal group-hover:text-champagne-dark">
          <span className="truncate">{b.name}</span>
          {b.verified && <span title={d.boutique.verified} aria-label={d.boutique.verified} className="shrink-0 text-champagne-dark"><VerifiedIcon size={17} /></span>}
        </p>
        <p className="mt-1 text-sm text-muted">
          {b.city} · <span className="ltr-nums">{fmt(d.boutique.products, { count: b.productCount })}</span>
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink">
          <span className="inline-flex items-center gap-1 ltr-nums"><TruckIcon size={15} className="text-champagne-dark" />{deliveryLabel(b, locale)}</span>
          {b.cod && <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] text-muted">{d.boutique.cod}</span>}
        </p>
      </div>
    </Link>
  );
}
