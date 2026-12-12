import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { SearchIcon } from "@/components/ui/icons";
import { pageLocale, sp, type PageProps } from "@/lib/page";
import { fmt, href } from "@/i18n";
import { searchBoutiques, BOUTIQUE_SORTS, type BoutiqueSort } from "@/server/queries/boutiques";
import { getCategoryTree, getCitiesWithBoutiques } from "@/server/queries/catalog";
import { BoutiqueCard } from "@/components/boutique/boutique-card";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty";
import { buildQuery } from "@/lib/search-params";
import { alternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, dict } = await pageLocale(params);
  return { title: dict.boutique.directoryTitle, description: dict.boutique.directorySubtitle, alternates: alternates(locale, "/boutiques") };
}

export default async function BoutiquesPage({ params, searchParams }: PageProps) {
  const { locale, dict: d } = await pageLocale(params);
  const raw = await searchParams;
  const sort = sp(raw.sort) as BoutiqueSort | undefined;
  const [res, cities, cats] = await Promise.all([
    searchBoutiques({ q: sp(raw.q), city: sp(raw.city), minRating: sp(raw.minRating) ? Number(sp(raw.minRating)) : undefined, categoryId: sp(raw.category), sort: sort && BOUTIQUE_SORTS.includes(sort) ? sort : "rating", page: Number(sp(raw.page) ?? 1) || 1 }),
    getCitiesWithBoutiques(),
    getCategoryTree(locale),
  ]);
  const action = href(locale, "/boutiques");
  const link = (patch: Record<string, string | undefined>) => action + buildQuery(raw, { ...patch, page: undefined });
  const city = sp(raw.city); const category = sp(raw.category); const minRating = sp(raw.minRating); const curSort = sort ?? "rating";
  const chip = (active: boolean) => `shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm transition ${active ? "border-charcoal bg-charcoal text-ivory" : "border-sand bg-ivory text-ink hover:border-champagne"}`;
  const sorts: [BoutiqueSort, string][] = [["rating", d.boutique.sortRating], ["popular", d.boutique.sortPopular], ["products", d.boutique.sortProducts], ["newest", d.boutique.sortNewest]];
  return (
    <div className="container-page py-10">
      <h1 className="font-display text-4xl sm:text-5xl">{city ? fmt(d.boutique.inCity, { city }) : d.boutique.pickJeweler}</h1>
      <p className="mt-2 text-muted">{d.boutique.pickJewelerSubtitle}</p>

      {/* Search bar */}
      <form method="get" action={action} className="mt-6 flex max-w-2xl items-center gap-2 rounded-full border border-sand bg-ivory p-1.5 ps-5 shadow-sm focus-within:border-champagne">
        {city && <input type="hidden" name="city" value={city} />}
        {category && <input type="hidden" name="category" value={category} />}
        {minRating && <input type="hidden" name="minRating" value={minRating} />}
        {sort && <input type="hidden" name="sort" value={sort} />}
        <SearchIcon size={18} className="shrink-0 text-muted" />
        <input name="q" defaultValue={sp(raw.q)} placeholder={d.boutique.searchPlaceholder} className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" aria-label={d.common.search} />
        <button className="btn-primary btn-sm rounded-full px-5">{d.common.search}</button>
      </form>

      {/* Categories, as round picture chips */}
      <nav aria-label={d.boutique.shopByCategory} className="-mx-4 mt-8 overflow-x-auto px-4 pb-2">
        <div className="flex gap-5">
          <Link href={link({ category: undefined })} className="group w-20 shrink-0 text-center">
            <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 bg-cream font-display text-lg ${!category ? "border-charcoal" : "border-transparent"}`}>✦</div>
            <p className={`mt-2 truncate text-xs ${!category ? "font-semibold text-charcoal" : "text-muted"}`}>{d.boutique.allCategories}</p>
          </Link>
          {cats.map((c) => (
            <Link key={c.id} href={link({ category: c.id })} className="group w-20 shrink-0 text-center">
              <div className={`relative mx-auto h-16 w-16 overflow-hidden rounded-full border-2 bg-sand ${category === c.id ? "border-charcoal" : "border-transparent"}`}>
                {c.image && <Image src={c.image} alt="" fill sizes="64px" className="object-cover transition group-hover:scale-105" />}
              </div>
              <p className={`mt-2 truncate text-xs ${category === c.id ? "font-semibold text-charcoal" : "text-muted"}`}>{c.name}</p>
            </Link>
          ))}
        </div>
      </nav>

      {/* Cities */}
      <div className="-mx-4 mt-4 overflow-x-auto px-4 pb-2">
        <div className="flex gap-2">
          <Link href={link({ city: undefined })} className={chip(!city)}>{d.boutique.allCities}</Link>
          {cities.map((c) => <Link key={c} href={link({ city: c })} className={chip(city === c)}>{c}</Link>)}
        </div>
      </div>

      {/* Sort + rating */}
      <div className="-mx-4 mt-2 overflow-x-auto px-4 pb-2">
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-xs text-muted">{d.boutique.sortBy}</span>
          {sorts.map(([k, label]) => <Link key={k} href={link({ sort: k === "rating" ? undefined : k })} className={chip(curSort === k)}>{label}</Link>)}
          <span className="mx-1 h-6 w-px shrink-0 bg-sand" />
          {["4.5", "4"].map((r) => <Link key={r} href={link({ minRating: minRating === r ? undefined : r })} className={chip(minRating === r)}><span className="ltr-nums">{r}+ ★</span></Link>)}
        </div>
      </div>

      <p className="ltr-nums mt-6 text-sm text-muted">{fmt(d.boutique.count, { count: res.total })} · ✓ {d.boutique.verified}</p>
      {res.items.length ? (
        <div className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{res.items.map((b) => <BoutiqueCard key={b.id} b={b} locale={locale} />)}</div>
      ) : (
        <div className="mt-6"><EmptyState title={d.boutique.noBoutiques} /></div>
      )}
      <Pagination page={res.page} pages={res.pages} locale={locale} makeHref={(p) => action + buildQuery(raw, { page: p === 1 ? undefined : p })} />
    </div>
  );
}
