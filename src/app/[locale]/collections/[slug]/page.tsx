import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageLocale, type PageProps } from "@/lib/page";
import { ProductListing } from "@/components/product/product-listing";
import { getCollections } from "@/server/queries/catalog";
import { alternates } from "@/lib/seo";

type P = PageProps<{ slug: string }>;
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, slug } = await pageLocale(params);
  const c = (await getCollections(locale)).find((x) => x.slug === slug);
  return c ? { title: c.name, description: c.description ?? undefined, alternates: alternates(locale, `/collections/${slug}`) } : {};
}

export default async function CollectionPage({ params, searchParams }: P) {
  const { locale, slug } = await pageLocale(params);
  const c = (await getCollections(locale)).find((x) => x.slug === slug);
  if (!c) notFound();
  return <ProductListing locale={locale} basePath={`/collections/${slug}`} raw={await searchParams} fixed={{ collectionSlug: slug }} title={c.name} subtitle={c.description ?? undefined} />;
}
