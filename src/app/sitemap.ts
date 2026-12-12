import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { href, locales, type Locale } from "@/i18n/config";
import { siteUrl } from "@/lib/seo";
import { PAGE_SLUGS } from "@/content/pages";

export const revalidate = 3600;

/** One entry per locale, each carrying hreflang alternates for the others. */
function entries(paths: Partial<Record<Locale, string>> | string, lastModified?: Date, priority?: number): MetadataRoute.Sitemap {
  const per = (l: Locale) => siteUrl() + href(l, typeof paths === "string" ? paths : paths[l] ?? paths.fr ?? "/");
  const languages = Object.fromEntries(locales.map((l) => [l, per(l)]));
  return locales.map((l) => ({ url: per(l), lastModified, priority, alternates: { languages } }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, boutiques, categories, collections] = await Promise.all([
    db.product.findMany({ where: { status: "PUBLISHED", boutique: { status: "APPROVED" } }, select: { slug: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 20000 }),
    db.boutique.findMany({ where: { status: "APPROVED" }, select: { slug: true, updatedAt: true } }),
    db.category.findMany({ where: { isActive: true }, select: { translations: { select: { locale: true, slug: true } } } }),
    db.collection.findMany({ where: { isActive: true }, select: { slug: true } }),
  ]);
  return [
    ...entries("/", undefined, 1),
    ...["/products", "/boutiques", "/categories", "/new-arrivals", "/wedding", "/sell"].flatMap((p) => entries(p, undefined, 0.8)),
    ...categories.flatMap((c) => entries(Object.fromEntries(c.translations.map((t) => [t.locale, `/categories/${t.slug}`])), undefined, 0.7)),
    ...collections.flatMap((c) => entries(`/collections/${c.slug}`, undefined, 0.6)),
    ...boutiques.flatMap((b) => entries(`/boutiques/${b.slug}`, b.updatedAt, 0.7)),
    ...products.flatMap((p) => entries(`/products/${p.slug}`, p.updatedAt, 0.6)),
    ...PAGE_SLUGS.flatMap((s) => entries(`/pages/${s}`, undefined, 0.3)),
  ];
}
