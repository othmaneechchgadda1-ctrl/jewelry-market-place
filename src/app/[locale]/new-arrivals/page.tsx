import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { ProductListing } from "@/components/product/product-listing";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, dict } = await pageLocale(params);
  return { title: dict.nav.newArrivals, alternates: alternates(locale, "/new-arrivals") };
}

export default async function NewArrivals({ params, searchParams }: PageProps) {
  const { locale, dict } = await pageLocale(params);
  return <ProductListing locale={locale} basePath="/new-arrivals" raw={await searchParams} fixed={{ newOnly: true, sort: undefined }} title={dict.home.newArrivalsTitle} />;
}
