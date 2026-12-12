import Link from "next/link";
import Image from "next/image";
import { fmt, getDictionary, href, type Locale } from "@/i18n";
import { VerifiedBadge } from "@/components/ui/badges";
import { Stars } from "@/components/ui/stars";

export type BoutiqueCardData = {
  slug: string; name: string; city: string; logo: string | null; verified: boolean; productCount: number; followerCount: number;
  rating: { combined: number | null; marketplaceCount: number; googleCount: number };
};

export function BoutiqueCard({ b, locale, sponsored }: { b: BoutiqueCardData; locale: Locale; sponsored?: boolean }) {
  const d = getDictionary(locale);
  return (
    <Link href={href(locale, `/boutiques/${b.slug}`)} className="card group flex items-center gap-4 p-4 transition hover:shadow-[var(--shadow-lift)]">
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full bg-sand">
        {b.logo && <Image src={b.logo} alt="" fill sizes="64px" className="object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate font-display text-lg text-charcoal">
          <span className="truncate">{b.name}</span>
          {b.verified && <VerifiedBadge label={d.boutique.verified} compact />}
        </p>
        <p className="text-xs text-muted">{b.city} · <span className="ltr-nums">{fmt(d.boutique.products, { count: b.productCount })}</span></p>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          {b.rating.combined !== null ? (
            <>
              <Stars value={b.rating.combined} size={12} />
              <span className="ltr-nums font-medium text-charcoal">{b.rating.combined.toFixed(1)}</span>
              <span className="ltr-nums">({b.rating.marketplaceCount > 0 && `${b.rating.marketplaceCount} ★`}{b.rating.marketplaceCount > 0 && b.rating.googleCount > 0 && " + "}{b.rating.googleCount > 0 && `${b.rating.googleCount} G`})</span>
            </>
          ) : (
            <span>{d.rating.noRatings}</span>
          )}
        </div>
      </div>
      {sponsored && <span className="self-start rounded-full bg-sand px-2 py-0.5 text-[10px] text-muted">{d.common.sponsored}</span>}
    </Link>
  );
}
