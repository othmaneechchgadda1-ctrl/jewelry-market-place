import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { fmt, formatDate, formatPrice, formatWeight, href } from "@/i18n";
import { db } from "@/lib/db";
import { getPublicProductBySlug, listPublicProducts } from "@/server/queries/products";
import { publicReviews } from "@/server/queries/reviews";
import { getCurrentUser } from "@/server/auth/session";
import { getSettings } from "@/server/settings";
import { ProductGrid } from "@/components/product/product-card";
import { ReviewsList } from "@/components/product/reviews-list";
import { RatingSummary } from "@/components/boutique/rating-summary";
import { VerifiedBadge } from "@/components/ui/badges";
import { AddToCart, ContactSeller, FavoriteButton, Gallery, ReportProduct, ViewBeacon } from "@/components/product/product-interactive";
import { alternates, siteUrl } from "@/lib/seo";
import { ShieldIcon, TruckIcon } from "@/components/ui/icons";

type P = PageProps<{ slug: string }>;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await pageLocale(params);
  const p = await getPublicProductBySlug(slug, locale);
  if (!p) return {};
  return {
    title: p.title,
    description: p.description.slice(0, 160),
    alternates: alternates(locale, `/products/${p.slug}`),
    openGraph: { title: p.title, description: p.description.slice(0, 160), images: p.images[0] ? [{ url: p.images[0].url }] : [] },
  };
}

export default async function ProductPage({ params }: P) {
  const { locale, slug, dict: d } = await pageLocale(params);
  const p = await getPublicProductBySlug(slug, locale);
  if (!p) notFound();
  const user = await getCurrentUser();
  const [fav, more, similar, reviews, settings] = await Promise.all([
    user ? db.favorite.findUnique({ where: { userId_productId: { userId: user.id, productId: p.id } } }) : null,
    listPublicProducts(locale, { boutiqueId: p.boutique.id, id: { not: p.id } }, [{ salesCount: "desc" }, { publishedAt: "desc" }], 4),
    listPublicProducts(locale, { categoryId: p.category.id, id: { not: p.id }, boutiqueId: { not: p.boutique.id } }, [{ salesCount: "desc" }, { publishedAt: "desc" }], 4),
    publicReviews({ productId: p.id }, 10),
    getSettings(),
  ]);
  const boutiqueReviews = reviews.length ? reviews : await publicReviews({ boutiqueId: p.boutique.id }, 5);

  // Structured data — public information only.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.title,
    description: p.description,
    image: p.images.map((i) => siteUrl() + i.url),
    sku: p.sku ?? undefined,
    material: p.metal.name,
    weight: { "@type": "QuantitativeValue", value: p.totalWeight, unitCode: "GRM" },
    brand: { "@type": "Brand", name: p.boutique.name },
    offers: {
      "@type": "Offer", priceCurrency: "MAD", price: p.price, url: siteUrl() + href(locale, `/products/${p.slug}`),
      availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: p.boutique.name },
    },
  };

  return (
    <div className="container-page py-8">
      <ViewBeacon productId={p.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-muted">
        <Link href={href(locale)} className="hover:text-charcoal">{d.nav.home}</Link> / <Link href={href(locale, "/products")} className="hover:text-charcoal">{d.nav.jewelry}</Link> /{" "}
        <Link href={href(locale, `/categories/${p.category.localSlug}`)} className="hover:text-charcoal">{p.category.name}</Link>
      </nav>
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <Gallery images={p.images} title={p.title} />
        <div>
          <Link href={href(locale, `/boutiques/${p.boutique.slug}`)} className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted hover:text-charcoal">
            {p.boutique.name} {p.boutique.verified && <VerifiedBadge label={d.boutique.verified} compact />}
          </Link>
          <h1 className="mt-2 font-display text-4xl leading-tight text-charcoal sm:text-5xl">{p.title}</h1>
          <p className="ltr-nums mt-5 text-3xl font-semibold text-charcoal">{formatPrice(p.price, locale)}</p>
          <p className={`mt-2 text-sm ${p.inStock ? "text-success" : "text-danger"}`}>
            {p.inStock ? (p.available <= 3 ? fmt(d.product.onlyLeft, { count: p.available }) : d.product.inStock) : d.product.outOfStock}
          </p>

          <dl className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-sand bg-sand text-sm">
            <div className="bg-cream p-4"><dt className="text-xs text-muted">{d.product.metal}</dt><dd className="mt-1 font-medium">{p.metal.name}</dd></div>
            <div className="bg-cream p-4"><dt className="text-xs text-muted">{d.product.weight}</dt><dd className="ltr-nums mt-1 font-medium">{formatWeight(p.totalWeight, locale)}</dd></div>
            <div className="col-span-2 bg-cream p-4">
              <dt className="text-xs text-muted">{d.product.stones}</dt>
              <dd className="mt-1 font-medium">
                {p.stones.length ? (
                  <ul className="space-y-1">
                    {p.stones.map((s, i) => (
                      <li key={i}>
                        <span className="ltr-nums">{s.quantity} ×</span> {s.type}
                        {s.caratWeight && <span className="ltr-nums text-muted"> · {s.caratWeight} ct</span>}
                        {s.certification && <span className="text-muted"> · {s.certification}</span>}
                      </li>
                    ))}
                  </ul>
                ) : d.product.noStones}
              </dd>
            </div>
          </dl>

          <div className="mt-7 space-y-3">
            <AddToCart productId={p.id} available={p.available} />
            <FavoriteButton productId={p.id} active={!!fav} signedIn={!!user} />
          </div>

          <div className="mt-7 grid gap-3 text-sm text-muted sm:grid-cols-2">
            <p className="flex items-center gap-2"><TruckIcon size={18} className="text-champagne-dark" /> {d.checkout.cod}</p>
            <p className="flex items-center gap-2"><ShieldIcon size={18} className="text-champagne-dark" /> {d.boutique.verified}</p>
          </div>

          <div className="mt-8">
            <h2 className="font-display text-2xl">{d.product.description}</h2>
            {!p.isTranslated && <p className="mt-1 text-xs text-warning">{d.product.originalLanguage}</p>}
            {p.isMachineTranslated && <p className="mt-1 text-xs text-muted">{d.product.machineTranslated}</p>}
            <p className="mt-3 whitespace-pre-line text-ink">{p.description}</p>
            {(p.specs.length > 0 || p.sku) && (
              <dl className="mt-5 grid grid-cols-2 gap-2 text-sm">
                {p.sku && <><dt className="text-muted">{d.product.sku}</dt><dd>{p.sku}</dd></>}
                {p.specs.map((s, i) => <div key={i} className="contents"><dt className="text-muted">{s.key}</dt><dd>{s.value}</dd></div>)}
              </dl>
            )}
          </div>

          <div className="card mt-8 p-5">
            <div className="flex items-center gap-3">
              <div className="relative h-12 w-12 overflow-hidden rounded-full bg-sand">{p.boutique.logo && <Image src={p.boutique.logo} alt="" fill sizes="48px" className="object-cover" />}</div>
              <div className="min-w-0">
                <p className="text-xs text-muted">{d.product.soldBy}</p>
                <Link href={href(locale, `/boutiques/${p.boutique.slug}`)} className="flex items-center gap-1.5 font-display text-xl hover:text-champagne-dark">
                  {p.boutique.name} {p.boutique.verified && <VerifiedBadge label={d.boutique.verified} compact />}
                </Link>
                <p className="text-xs text-muted">{p.boutique.city}</p>
              </div>
            </div>
            <div className="mt-4"><RatingSummary rating={p.boutique.rating} locale={locale} weights={settings.ratingWeights} /></div>
            <div className="mt-4"><ContactSeller boutiqueId={p.boutique.id} productId={p.id} productTitle={p.title} signedIn={!!user} /></div>
          </div>
          <div className="mt-4"><ReportProduct productId={p.id} /></div>
          {p.publishedAt && <p className="mt-2 text-xs text-muted">{formatDate(p.publishedAt, locale)}</p>}
        </div>
      </div>

      <section className="mt-20">
        <h2 className="font-display text-3xl">{d.product.reviews}</h2>
        <div className="mt-4"><ReviewsList reviews={boutiqueReviews} locale={locale} /></div>
      </section>
      {more.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-8 font-display text-3xl">{fmt(d.product.moreFromBoutique, { boutique: p.boutique.name })}</h2>
          <ProductGrid products={more} locale={locale} />
        </section>
      )}
      {similar.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-8 font-display text-3xl">{d.product.similar}</h2>
          <ProductGrid products={similar} locale={locale} />
        </section>
      )}
    </div>
  );
}
