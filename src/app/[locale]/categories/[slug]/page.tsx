import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { href, type Locale } from "@/i18n";
import { db } from "@/lib/db";
import { ProductListing } from "@/components/product/product-listing";
import { alternates } from "@/lib/seo";

type P = PageProps<{ slug: string }>;

async function resolve(locale: Locale, slug: string) {
  const s = decodeURIComponent(slug);
  const t = await db.categoryTranslation.findUnique({ where: { locale_slug: { locale, slug: s } }, include: { category: { include: { translations: true, children: { where: { isActive: true }, include: { translations: true }, orderBy: { position: "asc" } }, parent: { include: { translations: true } } } } } });
  if (t && t.category.isActive) return { t, wrongSlug: false };
  // Fallback: canonical/other-locale slug → redirect to this locale's slug
  const any = await db.categoryTranslation.findFirst({ where: { slug: s }, include: { category: { include: { translations: true } } } });
  if (any) return { redirectTo: any.category.translations.find((x) => x.locale === locale)?.slug ?? any.category.slug };
  return null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await pageLocale(params);
  const r = await resolve(locale, slug);
  if (!r || !("t" in r) || !r.t) return {};
  const per = Object.fromEntries(r.t.category.translations.map((x) => [x.locale, `/categories/${x.slug}`]));
  return { title: r.t.name, description: r.t.description ?? undefined, alternates: alternates(locale, `/categories/${r.t.slug}`, per) };
}

export default async function CategoryPage({ params, searchParams }: P) {
  const { locale, slug, dict } = await pageLocale(params);
  const r = await resolve(locale, slug);
  if (!r) notFound();
  if ("redirectTo" in r) redirect(href(locale, `/categories/${r.redirectTo}`));
  const { t } = r;
  const name = (tr: { locale: string; name: string }[]) => tr.find((x) => x.locale === locale)?.name ?? tr[0]?.name;
  const slugOf = (tr: { locale: string; slug: string }[]) => tr.find((x) => x.locale === locale)?.slug ?? tr[0]?.slug;
  return (
    <>
      <nav aria-label="Breadcrumb" className="container-page pt-8 text-xs text-muted">
        <Link href={href(locale)} className="hover:text-charcoal">{dict.nav.home}</Link> / <Link href={href(locale, "/categories")} className="hover:text-charcoal">{dict.nav.categories}</Link>
        {t.category.parent && <> / <Link href={href(locale, `/categories/${slugOf(t.category.parent.translations)}`)} className="hover:text-charcoal">{name(t.category.parent.translations)}</Link></>}
      </nav>
      {t.category.children.length > 0 && (
        <div className="container-page mt-6 flex flex-wrap gap-2">
          {t.category.children.map((c) => <Link key={c.id} href={href(locale, `/categories/${slugOf(c.translations)}`)} className="rounded-full border border-sand bg-cream px-4 py-1.5 text-sm hover:border-champagne">{name(c.translations)}</Link>)}
        </div>
      )}
      <ProductListing locale={locale} basePath={`/categories/${t.slug}`} raw={await searchParams} fixed={{ categoryId: t.categoryId }} title={t.name} subtitle={t.description ?? undefined} hideCategoryFilter />
    </>
  );
}
