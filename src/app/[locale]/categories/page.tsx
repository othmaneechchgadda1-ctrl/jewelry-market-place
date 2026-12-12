import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { pageLocale, type PageProps } from "@/lib/page";
import { href } from "@/i18n";
import { getCategoryTree, getCollections } from "@/server/queries/catalog";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, dict } = await pageLocale(params);
  return { title: dict.nav.categories, alternates: alternates(locale, "/categories") };
}

export default async function CategoriesPage({ params }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const [tree, collections] = await Promise.all([getCategoryTree(locale), getCollections(locale)]);
  return (
    <div className="container-page py-12">
      <h1 className="font-display text-5xl">{d.nav.categories}</h1>
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {tree.map((c) => (
          <div key={c.id} className="card overflow-hidden">
            <Link href={href(locale, `/categories/${c.localSlug}`)} className="group flex items-center gap-4 p-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-sand">
                {c.image && <Image src={c.image} alt="" fill sizes="80px" className="object-cover transition group-hover:scale-105" />}
              </div>
              <h2 className="font-display text-2xl group-hover:text-champagne-dark">{c.name}</h2>
            </Link>
            {c.children.length > 0 && (
              <ul className="flex flex-wrap gap-2 border-t border-sand p-4">
                {c.children.map((s) => <li key={s.id}><Link href={href(locale, `/categories/${s.localSlug}`)} className="inline-block rounded-full bg-sand px-3 py-1 text-xs hover:bg-champagne-light">{s.name}</Link></li>)}
              </ul>
            )}
          </div>
        ))}
      </div>
      <h2 className="mt-16 font-display text-3xl">Collections</h2>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link className="btn-outline" href={href(locale, "/new-arrivals")}>{d.nav.newArrivals}</Link>
        <Link className="btn-outline" href={href(locale, "/products?sort=best_selling")}>{d.search.sortBestSelling}</Link>
        {collections.map((c) => <Link key={c.id} className="btn-outline" href={c.slug === "wedding" ? href(locale, "/wedding") : href(locale, `/collections/${c.slug}`)}>{c.name}</Link>)}
      </div>
    </div>
  );
}
