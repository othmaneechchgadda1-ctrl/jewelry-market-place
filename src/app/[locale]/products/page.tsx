import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { ProductListing } from "@/components/product/product-listing";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { locale, dict } = await pageLocale(params);
  const q = await searchParams;
  return { title: dict.search.title, alternates: alternates(locale, "/products"), robots: Object.keys(q).length ? { index: false, follow: true } : undefined };
}

export default async function ProductsPage({ params, searchParams }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  return <ProductListing locale={locale} basePath="/products" raw={await searchParams} title={dict.search.title} />;
}
