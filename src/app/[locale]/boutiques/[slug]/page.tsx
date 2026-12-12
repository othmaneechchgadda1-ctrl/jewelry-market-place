import Link from "next/link";
import Image from "next/image";
import { ShopWindow, deliveryLabel } from "@/components/boutique/boutique-card";
import { StarIcon, TruckIcon } from "@/components/ui/icons";
import { getCategoryTree } from "@/server/queries/catalog";
import { buildQuery } from "@/lib/search-params";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, href, type Locale } from "@/i18n";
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
const tabCls = (active: boolean) => `shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm transition ${active ? "bg-charcoal text-ivory" : "text-ink hover:bg-cream"}`;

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
  const raw = await searchParams;
  const [following, reviews, dist, settings, tree, prodCats] = await Promise.all([
    user ? db.boutiqueFollower.findUnique({ where: { userId_boutiqueId: { userId: user.id, boutiqueId: b.id } } }) : null,
    publicReviews({ boutiqueId: b.id }, 10),
    ratingDistribution(b.id),
    getSettings(),
    getCategoryTree(locale),
    db.product.findMany({ where: { boutiqueId: b.id, status: "PUBLISHED" }, distinct: ["categoryId"], select: { categoryId: true } }),
  ]);
  // Menu-style tabs: the top-level categories this boutique actually sells in.
  const used = new Set(prodCats.map((p) => p.categoryId));
  const has = (n: (typeof tree)[number]): boolean => used.has(n.id) || n.children.some(has);
  const tabs = tree.filter(has);
  const activeCat = typeof raw.category === "string" ? raw.category : undefined;
  const base = href(locale, `/boutiques/${b.slug}`);
  const totalReviews = dist.reduce((s, x) => s + x.count, 0);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "JewelryStore", name: b.name, address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.city, addressCountry: "MA" },
    url: siteUrl() + `/${locale}/boutiques/${b.slug}`, image: b.logo ? siteUrl() + b.logo : undefined,
    ...(b.ratingFull.marketplaceCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: b.ratingFull.marketplace, reviewCount: b.ratingFull.marketplaceCount } } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {/* Storefront banner */}
      <section className="border-b border-sand bg-ivory">
        <div className="relative h-48 overflow-hidden bg-sand sm:h-64 lg:h-72"><ShopWindow b={b} sizes="34vw" strip /><div className="absolute inset-0 bg-gradient-to-t from-charcoal/35 to-transparent" /></div>
        <div className="container-page relative pb-6">
          <div className="-mt-12 flex flex-wrap items-end gap-5 sm:-mt-14">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full border-4 border-ivory bg-sand shadow-lg sm:h-28 sm:w-28">{b.logo && <Image src={b.logo} alt="" fill sizes="112px" className="object-cover" />}</div>
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="flex flex-wrap items-center gap-2 font-display text-3xl sm:text-5xl">{b.name}{b.verified && <VerifiedBadge label={d.boutique.verified} />}</h1>
            </div>
            {!b.suspended && (
              <div className="flex flex-wrap items-center gap-3 pb-1">
                <FollowButton boutiqueId={b.id} active={!!following} signedIn={!!user} />
                <ContactSeller boutiqueId={b.id} productId={null} signedIn={!!user} />
              </div>
            )}
          </div>
          {/* Info bar */}
          <div className="mt-5 flex flex-wrap gap-2 text-sm">
            {b.rating.combined !== null && (
              <a href="#reviews" className="ltr-nums inline-flex items-center gap-1.5 rounded-full bg-cream px-3.5 py-1.5 font-semibold text-charcoal">
                <StarIcon size={15} className="fill-champagne text-champagne" />{b.rating.combined.toFixed(1)}
                <span className="font-normal text-muted">({b.rating.marketplaceCount + b.rating.googleCount})</span>
              </a>
            )}
            <span className="ltr-nums inline-flex items-center gap-1.5 rounded-full bg-cream px-3.5 py-1.5 text-ink"><TruckIcon size={16} className="text-champagne-dark" />{deliveryLabel(b, locale)}</span>
            {b.cod && <span className="inline-flex items-center rounded-full bg-cream px-3.5 py-1.5 text-ink">{d.boutique.cod}</span>}
            <span className="inline-flex items-center rounded-full bg-cream px-3.5 py-1.5 text-ink">{b.city}</span>
            <span className="ltr-nums inline-flex items-center rounded-full bg-cream px-3.5 py-1.5 text-muted">{fmt(d.boutique.products, { count: b.productCount })} · {fmt(d.boutique.followers, { count: b.followerCount })}</span>
          </div>
          {b.description && <p className="mt-4 max-w-3xl whitespace-pre-line text-sm text-ink">{b.description}</p>}
          <p className="mt-2 text-xs text-muted">{d.boutique.address}: {b.address}{b.verifiedAt && <> · {fmt(d.boutique.memberSince, { date: formatDate(b.verifiedAt, locale) })}</>}</p>
        </div>
      </section>
      {b.suspended ? (
        <div className="container-page py-12"><Alert tone="warning">{d.boutique.suspended}</Alert></div>
      ) : (
        <>
          {tabs.length > 1 && (
            <nav aria-label={d.boutique.shopByCategory} className="border-b border-sand bg-ivory">
              <div className="container-page overflow-x-auto">
                <div className="flex gap-1 py-2">
                  <Link href={base + buildQuery(raw, { category: undefined, page: undefined })} scroll={false} className={tabCls(!activeCat)}>{d.boutique.allCategories}</Link>
                  {tabs.map((c) => <Link key={c.id} href={base + buildQuery(raw, { category: c.id, page: undefined })} scroll={false} className={tabCls(activeCat === c.id)}>{c.name}</Link>)}
                </div>
              </div>
            </nav>
          )}
          <ProductListing locale={locale} basePath={`/boutiques/${b.slug}`} raw={raw} fixed={{ boutiqueId: b.id }} title={tabs.find((t) => t.id === activeCat)?.name ?? d.boutique.allProducts} hideCategoryFilter={tabs.length > 1} />
          <section id="reviews" className="container-page grid scroll-mt-28 gap-8 py-10 lg:grid-cols-[1fr_340px]">
            <div>
              <h2 className="font-display text-3xl">{d.boutique.reviewsTitle}</h2>
              <div className="mt-4"><ReviewsList reviews={reviews} locale={locale} /></div>
            </div>
            <div className="card h-fit p-5">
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
          </section>
        </>
      )}
    </>
  );
}
