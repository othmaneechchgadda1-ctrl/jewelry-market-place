import Link from "next/link";
import Image from "next/image";
import { formatPrice, formatWeight, getDictionary, href, fmt, type Locale } from "@/i18n";
import type { PublicProduct } from "@/server/queries/products";
import { Stars } from "@/components/ui/stars";
import { VerifiedBadge } from "@/components/ui/badges";

export function ProductCard({ p, locale, sponsored, priority }: { p: PublicProduct; locale: Locale; sponsored?: boolean; priority?: boolean }) {
  const d = getDictionary(locale);
  const img = p.images[0];
  const r = p.boutique.rating.combined;
  return (
    <article className="group relative flex flex-col">
      <Link href={href(locale, `/products/${p.slug}`)} className="relative block aspect-square overflow-hidden rounded-[var(--radius-card)] bg-sand">
        {img && (
          <Image src={img.url} alt={p.title} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" priority={priority}
            className="object-cover transition duration-500 group-hover:scale-[1.04]" />
        )}
        {img && p.images[1] && (
          <Image src={p.images[1].url} alt="" fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover opacity-0 transition duration-500 group-hover:opacity-100" aria-hidden />
        )}
        <div className="absolute start-3 top-3 flex flex-col gap-1.5">
          {sponsored && <span className="rounded-full bg-charcoal/80 px-2 py-0.5 text-[10px] font-medium text-cream">{d.common.sponsored}</span>}
          {!p.inStock && <span className="rounded-full bg-cream/90 px-2 py-0.5 text-[10px] font-medium text-danger">{d.product.outOfStock}</span>}
        </div>
      </Link>
      <div className="mt-3 flex flex-1 flex-col gap-1 px-0.5">
        <p className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-muted">
          <span className="truncate">{p.boutique.name}</span>
          {p.boutique.verified && <VerifiedBadge label={d.boutique.verified} compact />}
        </p>
        <h3 className="line-clamp-2 font-display text-lg leading-snug text-charcoal">
          <Link href={href(locale, `/products/${p.slug}`)} className="after:absolute after:inset-0 after:content-['']">{p.title}</Link>
        </h3>
        <p className="text-xs text-muted">{p.metal.name} · <span className="ltr-nums">{formatWeight(p.totalWeight, locale)}</span>{p.stones.length > 0 && ` · ${p.stones.map((s) => s.type).join(", ")}`}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
          <p className="ltr-nums text-base font-semibold text-charcoal">{formatPrice(p.price, locale)}</p>
          {r !== null ? (
            <span className="flex items-center gap-1 text-xs text-muted"><Stars value={r} size={12} /> <span className="ltr-nums">{r.toFixed(1)}</span></span>
          ) : (
            <span className="text-[11px] text-muted">{d.rating.noRatings}</span>
          )}
        </div>
        {p.inStock && p.available <= 2 && <p className="text-[11px] text-warning">{fmt(d.product.onlyLeft, { count: p.available })}</p>}
      </div>
    </article>
  );
}

export function ProductGrid({ products, locale, sponsoredIds }: { products: PublicProduct[]; locale: Locale; sponsoredIds?: Set<string> }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p, i) => <ProductCard key={p.id} p={p} locale={locale} sponsored={sponsoredIds?.has(p.id)} priority={i < 4} />)}
    </div>
  );
}
