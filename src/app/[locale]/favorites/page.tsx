import Link from "next/link";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { requireUser } from "@/server/auth/session";
import { db } from "@/lib/db";
import { getPublicProductsByIds } from "@/server/queries/products";
import { ProductGrid } from "@/components/product/product-card";
import { EmptyState } from "@/components/ui/empty";

export const metadata = { robots: { index: false } };

export default async function FavoritesPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const user = await requireUser(locale, href(locale, "/favorites"));
  const favs = await db.favorite.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const products = await getPublicProductsByIds(favs.map((f) => f.productId), locale);
  return (
    <div className="container-page py-12">
      <h1 className="mb-8 font-display text-5xl">{d.nav.favorites}</h1>
      {products.length ? <ProductGrid products={products} locale={locale} /> : <EmptyState title={d.account.noFavorites}><Link className="btn-primary mt-2" href={href(locale, "/products")}>{d.home.shopJewelry}</Link></EmptyState>}
    </div>
  );
}
