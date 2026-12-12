import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { ProductListing } from "@/components/product/product-listing";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, dict } = await pageLocale(params);
  return { title: dict.home.weddingTitle, description: dict.home.weddingSubtitle, alternates: alternates(locale, "/wedding") };
}

export default async function Wedding({ params, searchParams }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  return <ProductListing locale={locale} basePath="/wedding" raw={await searchParams} fixed={{ collectionSlug: "wedding" }} title={dict.home.weddingTitle} subtitle={dict.home.weddingSubtitle} />;
}
