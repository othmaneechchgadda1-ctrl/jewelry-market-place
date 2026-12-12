import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, type Locale } from "@/i18n";
import { db } from "@/lib/db";
import { getPublicBoutique } from "@/server/queries/boutiques";
import { publicReviews, ratingDistribution } from "@/server/queries/reviews";
import { getCurrentUser } from "@/server/auth/session";
import { getSettings } from "@/server/settings";
import { ProductListing } from "@/components/product/product-listing";
import { RatingSummary } from "@/components/boutique/rating-summary";
import { ReviewsList } from "@/components/product/reviews-list";
import { VerifiedBadge } from "@/components/ui/badges";
import { Alert } from "@/components/ui/alert";
import { ContactSeller, FollowButton } from "@/components/product/product-interactive";
import { alternates, siteUrl } from "@/lib/seo";

type P = PageProps<{ slug: string }>;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await pageLocale(params);
  const b = await getPublicBoutique(slug, locale as Locale);
  if (!b) return {};
  return { title: `${b.name} — ${b.city}`, description: b.description.slice(0, 160), alternates: alternates(locale, `/boutiques/${b.slug}`), robots: b.suspended ? { index: false } : undefined };
}

export default async function BoutiquePage({ params, searchParams }: P) {
  const { locale, slug, dict: d } = await pageLocale(params);
  const b = await getPublicBoutique(slug, locale);
  if (!b) notFound();
  const user = await getCurrentUser();
  const [following, reviews, dist, settings] = await Promise.all([
    user ? db.boutiqueFollower.findUnique({ where: { userId_boutiqueId: { userId: user.id, boutiqueId: b.id } } }) : null,
    publicReviews({ boutiqueId: b.id }, 10),
    ratingDistribution(b.id),
    getSettings(),
  ]);
  const totalReviews = dist.reduce((s, x) => s + x.count, 0);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "JewelryStore", name: b.name, address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.city, addressCountry: "MA" },
    url: siteUrl() + `/${locale}/boutiques/${b.slug}`, image: b.logo ? siteUrl() + b.logo : undefined,
    ...(b.ratingFull.marketplaceCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: b.ratingFull.marketplace, reviewCount: b.ratingFull.marketplaceCount } } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="border-b border-sand bg-cream">
        <div className="container-page grid gap-8 py-12 lg:grid-cols-[1fr_360px]">
          <div className="flex gap-6">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full border border-sand bg-sand">{b.logo && <Image src={b.logo} alt="" fill sizes="112px" className="object-cover" />}</div>
            <div>
              <h1 className="flex flex-wrap items-center gap-2 font-display text-4xl sm:text-5xl">{b.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
                {b.verified ? <VerifiedBadge label={d.boutique.verified} /> : <span>{d.boutique.notVerified}</span>}
                <span>{b.city}</span>
                <span className="ltr-nums">{fmt(d.boutique.products, { count: b.productCount })}</span>
                <span className="ltr-nums">{fmt(d.boutique.followers, { count: b.followerCount })}</span>
                {b.verifiedAt && <span>{fmt(d.boutique.memberSince, { date: formatDate(b.verifiedAt, locale) })}</span>}
              </div>
              <p className="mt-4 max-w-2xl whitespace-pre-line text-ink">{b.description}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                {!b.suspended && <FollowButton boutiqueId={b.id} active={!!following} signedIn={!!user} />}
                {!b.suspended && <ContactSeller boutiqueId={b.id} productId={null} signedIn={!!user} />}
              </div>
              <p className="mt-4 text-xs text-muted">{d.boutique.address}: {b.address}</p>
            </div>
          </div>
          <div className="card p-5">
            <p className="eyebrow mb-3">{d.rating.sources}</p>
            <RatingSummary rating={b.ratingFull} locale={locale} weights={settings.ratingWeights} />
            {b.googleMapsUri && <a href={b.googleMapsUri} target="_blank" rel="noopener noreferrer" className="link mt-2 inline-block text-xs">Google Maps ↗</a>}
            {totalReviews > 0 && (
              <div className="mt-4 space-y-1">
                <p className="text-xs text-muted">{d.rating.distribution}</p>
                {dist.map((x) => (
                  <div key={x.star} className="flex items-center gap-2 text-xs">
                    <span className="ltr-nums w-6">{x.star}★</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand"><div className="h-full bg-champagne" style={{ width: `${(x.count / totalReviews) * 100}%` }} /></div>
                    <span className="ltr-nums w-6 text-end text-muted">{x.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      {b.suspended ? (
        <div className="container-page py-12"><Alert tone="warning">{d.boutique.suspended}</Alert></div>
      ) : (
        <>
          <ProductListing locale={locale} basePath={`/boutiques/${b.slug}`} raw={await searchParams} fixed={{ boutiqueId: b.id }} title={d.boutique.allProducts} />
          <section className="container-page py-8">
            <h2 className="font-display text-3xl">{d.boutique.reviewsTitle}</h2>
            <div className="mt-4"><ReviewsList reviews={reviews} locale={locale} /></div>
          </section>
        </>
      )}
    </>
  );
}
