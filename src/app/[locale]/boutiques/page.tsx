import type { Metadata } from "next";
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
  return (
    <div className="container-page py-12">
      <h1 className="font-display text-5xl">{d.boutique.directoryTitle}</h1>
      <p className="mt-2 text-muted">{d.boutique.directorySubtitle}</p>
      <form method="get" action={action} className="card mt-8 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <input name="q" defaultValue={sp(raw.q)} placeholder={d.boutique.searchPlaceholder} className="input lg:col-span-2" aria-label={d.common.search} />
        <select name="city" defaultValue={sp(raw.city) ?? ""} className="input" aria-label={d.boutique.city}>
          <option value="">{d.search.anyCity}</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select name="category" defaultValue={sp(raw.category) ?? ""} className="input" aria-label={d.boutique.category}>
          <option value="">{d.search.anyCategory}</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="minRating" defaultValue={sp(raw.minRating) ?? ""} className="input" aria-label={d.search.minRating}>
          <option value="">{d.search.minRating}</option>
          {[4.5, 4, 3.5, 3].map((r) => <option key={r} value={r}>{r}+ ★</option>)}
        </select>
        <select name="sort" defaultValue={sort ?? "rating"} className="input" aria-label={d.search.sort}>
          <option value="rating">{d.boutique.sortRating}</option>
          <option value="popular">{d.boutique.sortPopular}</option>
          <option value="products">{d.boutique.sortProducts}</option>
          <option value="newest">{d.boutique.sortNewest}</option>
        </select>
        <div className="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-6">
          <p className="text-xs text-muted">✓ {d.boutique.verified} — {d.home.trustVerificationBody}</p>
          <button className="btn-primary btn-sm">{d.common.search}</button>
        </div>
      </form>
      <p className="ltr-nums mt-6 text-sm text-muted">{fmt(d.boutique.count, { count: res.total })}</p>
      {res.items.length ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{res.items.map((b) => <BoutiqueCard key={b.id} b={b} locale={locale} />)}</div>
      ) : (
        <div className="mt-6"><EmptyState title={d.boutique.noBoutiques} /></div>
      )}
      <Pagination page={res.page} pages={res.pages} locale={locale} makeHref={(p) => action + buildQuery(raw, { page: p === 1 ? undefined : p })} />
    </div>
  );
}
