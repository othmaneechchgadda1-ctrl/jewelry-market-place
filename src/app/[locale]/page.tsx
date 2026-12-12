import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { db } from "@/lib/db";
import { getCategoryTree, getCitiesWithBoutiques } from "@/server/queries/catalog";
import { getPublicProductsByIds, listPublicProducts } from "@/server/queries/products";
import { getFeaturedBoutiques } from "@/server/queries/boutiques";
import { ProductGrid } from "@/components/product/product-card";
import { BoutiqueCard } from "@/components/boutique/boutique-card";
import { Section } from "@/components/ui/section";
import { HeadsetIcon, LockIcon, ShieldIcon, StarIcon } from "@/components/ui/icons";
import { alternates } from "@/lib/seo";
import { mediaUrl } from "@/server/storage";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await pageLocale(params);
  return { alternates: alternates(locale, "/") };
}

export default async function Home({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const now = new Date();
  const [categories, featuredPlacements, newArrivals, popular, wedding, boutiques, cities, banners] = await Promise.all([
    getCategoryTree(locale),
    db.featuredPlacement.findMany({ where: { type: "PRODUCT", startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, orderBy: { position: "asc" }, take: 8 }),
    listPublicProducts(locale, {}, [{ publishedAt: "desc" }], 8),
    // Popularity uses real recorded stats only (sales, then views); nothing is invented.
    listPublicProducts(locale, { OR: [{ salesCount: { gt: 0 } }, { viewCount: { gt: 0 } }] }, [{ salesCount: "desc" }, { viewCount: "desc" }], 4),
    listPublicProducts(locale, { collections: { some: { collection: { slug: "wedding" } } } }, [{ publishedAt: "desc" }], 4),
    getFeaturedBoutiques(8),
    getCitiesWithBoutiques(),
    db.homepageBanner.findMany({ where: { isActive: true }, orderBy: { position: "asc" }, take: 3 }),
  ]);
  const featured = await getPublicProductsByIds(featuredPlacements.map((f) => f.productId!).filter(Boolean), locale);
  const sponsoredIds = new Set(featuredPlacements.filter((f) => f.isSponsored).map((f) => f.productId!));
  const heroImgs = (featured.length >= 3 ? featured : newArrivals).slice(0, 3).map((p) => p.images[0]?.url).filter(Boolean) as string[];

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-sand bg-gradient-to-b from-cream to-ivory">
        <div className="container-page grid items-center gap-10 py-14 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="eyebrow">{d.home.heroEyebrow}</p>
            <h1 className="mt-4 font-display text-5xl leading-[1.05] text-charcoal sm:text-6xl lg:text-7xl">{d.home.heroTitle}</h1>
            <p className="mt-6 max-w-xl text-lg text-ink">{d.home.heroSubtitle}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href={href(locale, "/products")} className="btn-primary px-7 py-3">{d.home.shopJewelry}</Link>
              <Link href={href(locale, "/boutiques")} className="btn-outline px-7 py-3">{d.home.exploreBoutiques}</Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted">
              <span className="flex items-center gap-2"><ShieldIcon size={18} className="text-champagne-dark" />{d.home.trustVerificationTitle}</span>
              <span className="flex items-center gap-2"><LockIcon size={18} className="text-champagne-dark" />{d.checkout.cod}</span>
            </div>
          </div>
          <div className="relative grid h-[420px] grid-cols-5 grid-rows-6 gap-3 sm:h-[520px]">
            {heroImgs[0] && <div className="relative col-span-3 row-span-6 overflow-hidden rounded-[2rem] shadow-[var(--shadow-lift)]"><Image src={heroImgs[0]} alt="" fill priority sizes="(max-width:1024px) 60vw, 30vw" className="object-cover" /></div>}
            {heroImgs[1] && <div className="relative col-span-2 row-span-3 overflow-hidden rounded-[1.5rem]"><Image src={heroImgs[1]} alt="" fill sizes="20vw" className="object-cover" /></div>}
            {heroImgs[2] && <div className="relative col-span-2 row-span-3 overflow-hidden rounded-[1.5rem]"><Image src={heroImgs[2]} alt="" fill sizes="20vw" className="object-cover" /></div>}
          </div>
        </div>
      </section>

      {/* Jewelers first, like a delivery app: scroll through boutiques, pick one, browse its window. */}
      <section className="container-page pt-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">✓ {d.boutique.verified}</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl">{d.boutique.pickJeweler}</h2>
          </div>
          <Link href={href(locale, "/boutiques")} className="link shrink-0 text-sm">{d.common.viewAll}</Link>
        </div>
        {cities.length > 1 && (
          <div className="-mx-4 mt-5 overflow-x-auto px-4 pb-1">
            <div className="flex gap-2">
              {cities.map((c) => <Link key={c} href={href(locale, `/boutiques?city=${encodeURIComponent(c)}`)} className="shrink-0 whitespace-nowrap rounded-full border border-sand bg-ivory px-4 py-2 text-sm text-ink transition hover:border-champagne">{c}</Link>)}
            </div>
          </div>
        )}
        <div className="-mx-4 mt-5 snap-x snap-mandatory overflow-x-auto px-4 pb-4">
          <div className="flex gap-5">
            {boutiques.map((b) => <BoutiqueCard key={b.id} b={b} locale={locale} sponsored={b.sponsored} className="w-[78%] shrink-0 snap-start sm:w-[44%] lg:w-[31%]" />)}
          </div>
        </div>
      </section>

      {banners.length > 0 && (
        <section className="container-page grid gap-4 pt-10 md:grid-cols-3" aria-label={d.admin?.banners?.title ?? undefined}>
          {banners.map((b) => {
            const c = ((b.content as Record<string, { title?: string; subtitle?: string }>)[locale] ?? {});
            const img = mediaUrl(b.imageKey);
            const inner = (
              <div className="relative flex min-h-40 flex-col justify-end overflow-hidden rounded-2xl bg-charcoal p-6 text-cream">
                {img && <Image src={img} alt="" fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover opacity-60" />}
                <div className="relative"><p className="font-display text-2xl">{c.title}</p>{c.subtitle && <p className="mt-1 text-sm text-cream/85">{c.subtitle}</p>}</div>
              </div>
            );
            return b.link ? <Link key={b.id} href={href(locale, b.link)}>{inner}</Link> : <div key={b.id}>{inner}</div>;
          })}
        </section>
      )}

      {/* Categories */}
      <Section eyebrow={d.nav.categories} title={d.home.categoriesTitle} action={{ label: d.common.viewAll, href: href(locale, "/categories") }}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.slice(0, 12).map((c) => (
            <Link key={c.id} href={href(locale, `/categories/${c.localSlug}`)} className="group text-center">
              <div className="relative mx-auto aspect-square overflow-hidden rounded-full border border-sand bg-sand">
                {c.image && <Image src={c.image} alt="" fill sizes="160px" className="object-cover transition duration-500 group-hover:scale-105" />}
              </div>
              <p className="mt-3 text-sm font-medium text-charcoal group-hover:text-champagne-dark">{c.name}</p>
            </Link>
          ))}
        </div>
      </Section>

      {featured.length > 0 && (
        <Section eyebrow={d.meta.siteName} title={d.home.featuredTitle} action={{ label: d.common.viewAll, href: href(locale, "/products") }}>
          <ProductGrid products={featured} locale={locale} sponsoredIds={sponsoredIds} />
        </Section>
      )}

      <Section title={d.home.newArrivalsTitle} action={{ label: d.common.viewAll, href: href(locale, "/new-arrivals") }}>
        {newArrivals.length ? <ProductGrid products={newArrivals} locale={locale} /> : <p className="text-muted">{d.home.emptyProducts}</p>}
      </Section>

      <Section title={d.home.popularTitle} action={{ label: d.common.viewAll, href: href(locale, "/products?sort=popular") }}>
        {popular.length ? <ProductGrid products={popular} locale={locale} /> : <p className="text-sm text-muted">{d.home.popularEmpty}</p>}
      </Section>

      {/* Wedding */}
      <section className="container-page py-12">
        <div className="grid overflow-hidden rounded-[2rem] bg-charcoal text-cream lg:grid-cols-2">
          <div className="flex flex-col justify-center p-10 sm:p-14">
            <p className="eyebrow text-champagne-light">{d.nav.wedding}</p>
            <h2 className="mt-3 font-display text-4xl sm:text-5xl">{d.home.weddingTitle}</h2>
            <p className="mt-4 max-w-md text-cream/75">{d.home.weddingSubtitle}</p>
            <Link href={href(locale, "/wedding")} className="btn-gold mt-8 self-start px-7 py-3">{d.home.discoverWedding}</Link>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1">
            {wedding.slice(0, 4).map((p) => (
              <Link key={p.id} href={href(locale, `/products/${p.slug}`)} className="relative aspect-square overflow-hidden rounded-2xl">
                {p.images[0] && <Image src={p.images[0].url} alt={p.title} fill sizes="25vw" className="object-cover transition duration-500 hover:scale-105" />}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <Section title={d.home.trustTitle}>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [ShieldIcon, d.home.trustVerificationTitle, d.home.trustVerificationBody],
            [LockIcon, d.home.trustSecureTitle, d.home.trustSecureBody],
            [StarIcon, d.home.trustRatingsTitle, d.home.trustRatingsBody],
            [HeadsetIcon, d.home.trustSupportTitle, d.home.trustSupportBody],
          ].map(([Icon, t, b]) => {
            const I = Icon as typeof ShieldIcon;
            return (
              <div key={t as string} className="card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-champagne-light/60 text-champagne-dark"><I size={22} /></span>
                <h3 className="mt-4 font-display text-xl">{t as string}</h3>
                <p className="mt-2 text-sm text-muted">{b as string}</p>
              </div>
            );
          })}
        </div>
      </Section>
    </>
  );
}
