import Link from "next/link";
import { fmt, getDictionary, href, type Locale } from "@/i18n";
import { searchProducts, type SearchParams } from "@/server/queries/products";
import { getCategoryTree, getCitiesWithBoutiques, getFlatCategories, getMetals, getStoneTypes } from "@/server/queries/catalog";
import { parseSearchParams, buildQuery } from "@/lib/search-params";
import { ProductGrid } from "./product-card";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/server/auth/session";
import { normalizeSearch } from "@/lib/slug";

type Raw = Record<string, string | string[] | undefined>;

/**
 * Server-rendered product listing with filters (GET form → shareable URLs, works without JS).
 */
export async function ProductListing({ locale, basePath, raw, fixed = {}, title, subtitle, hideCategoryFilter }: {
  locale: Locale; basePath: string; raw: Raw; fixed?: Partial<SearchParams>; title: string; subtitle?: string; hideCategoryFilter?: boolean;
}) {
  const d = getDictionary(locale);
  const parsed = parseSearchParams(raw);
  const catParam = typeof raw.category === "string" ? raw.category : undefined;
  const params: SearchParams = { ...parsed, ...fixed, ...(catParam && !fixed.categoryId ? { categoryId: catParam } : {}) };
  const [result, flatCats, metals, stones, cities, tree] = await Promise.all([
    searchProducts(locale, params), getFlatCategories(locale), getMetals(locale), getStoneTypes(locale), getCitiesWithBoutiques(), getCategoryTree(locale),
  ]);

  // Record search (analytics trends for everyone; personal history for signed-in users).
  if (parsed.q && parsed.page === 1) {
    const user = await getCurrentUser();
    const q = normalizeSearch(parsed.q).slice(0, 100);
    await db.analyticsEvent.create({ data: { type: "SEARCH", query: q, userId: user?.id, metadata: { results: result.total } } }).catch(() => {});
    if (user) {
      const last = await db.searchHistory.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
      if (last?.query !== parsed.q) await db.searchHistory.create({ data: { userId: user.id, query: parsed.q.slice(0, 100) } });
    }
  }

  const sortOptions: [string, string][] = [
    ["relevance", d.search.sortRelevance], ["price_asc", d.search.sortPriceAsc], ["price_desc", d.search.sortPriceDesc], ["newest", d.search.sortNewest],
    ["oldest", d.search.sortOldest], ["popular", d.search.sortPopular], ["best_selling", d.search.sortBestSelling], ["rating", d.search.sortRating],
  ];
  const v = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : "");
  const action = href(locale, basePath);

  const filters = (
    <form method="get" action={action} className="space-y-5 text-sm">
      {v("q") && <input type="hidden" name="q" value={v("q")} />}
      {v("sort") && <input type="hidden" name="sort" value={v("sort")} />}
      {!hideCategoryFilter && (
        <div>
          <label className="label" htmlFor="f-category">{d.search.category}</label>
          <select id="f-category" name="category" defaultValue={v("category")} className="input">
            <option value="">{d.search.anyCategory}</option>
            {flatCats.map((c) => <option key={c.id} value={c.id}>{"  ".repeat(c.depth)}{c.name}</option>)}
          </select>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="f-minp">{d.search.minPrice}</label><input id="f-minp" name="minPrice" inputMode="decimal" defaultValue={v("minPrice")} className="input" /></div>
        <div><label className="label" htmlFor="f-maxp">{d.search.maxPrice}</label><input id="f-maxp" name="maxPrice" inputMode="decimal" defaultValue={v("maxPrice")} className="input" /></div>
        <div><label className="label" htmlFor="f-minw">{d.search.minWeight}</label><input id="f-minw" name="minWeight" inputMode="decimal" defaultValue={v("minWeight")} className="input" /></div>
        <div><label className="label" htmlFor="f-maxw">{d.search.maxWeight}</label><input id="f-maxw" name="maxWeight" inputMode="decimal" defaultValue={v("maxWeight")} className="input" /></div>
      </div>
      <div>
        <label className="label" htmlFor="f-metal">{d.search.metal}</label>
        <select id="f-metal" name="metal" defaultValue={v("metal")} className="input">
          <option value="">{d.search.anyMetal}</option>
          {metals.map((m) => <option key={m.id} value={m.code}>{m.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="f-stone">{d.search.stone}</label>
          <select id="f-stone" name="stone" defaultValue={v("stone")} className="input">
            <option value="">{d.search.anyStone}</option>
            {stones.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="f-ms">{d.search.minStones}</label><input id="f-ms" name="minStones" type="number" min={0} defaultValue={v("minStones")} className="input" /></div>
      </div>
      <div>
        <label className="label" htmlFor="f-city">{d.search.city}</label>
        <select id="f-city" name="city" defaultValue={v("city")} className="input">
          <option value="">{d.search.anyCity}</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="f-rating">{d.search.minRating}</label>
        <select id="f-rating" name="minRating" defaultValue={v("minRating")} className="input">
          <option value="">—</option>
          {[4.5, 4, 3.5, 3].map((r) => <option key={r} value={r}>{r}+ ★</option>)}
        </select>
      </div>
      <fieldset className="space-y-2">
        <label className="flex items-center gap-2"><input type="checkbox" name="available" value="1" defaultChecked={v("available") === "1"} className="accent-charcoal" />{d.search.availableOnly}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="new" value="1" defaultChecked={v("new") === "1"} className="accent-charcoal" />{d.search.newOnly}</label>
        <p className="flex items-center gap-2 text-xs text-muted">✓ {d.search.verifiedOnly} — {d.home.trustVerificationBody}</p>
      </fieldset>
      <div className="flex gap-2">
        <button className="btn-primary flex-1">{d.common.apply}</button>
        <Link href={action + (v("q") ? `?q=${encodeURIComponent(v("q"))}` : "")} className="btn-outline">{d.common.reset}</Link>
      </div>
    </form>
  );

  return (
    <div className="container-page py-10">
      <div className="mb-8">
        <h1 className="font-display text-4xl text-charcoal sm:text-5xl">{parsed.q ? fmt(d.search.resultsFor, { q: parsed.q }) : title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-muted">{subtitle}</p>}
      </div>
      <div className="grid gap-10 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">{filters}</aside>
        <div>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="ltr-nums text-sm text-muted" aria-live="polite">{fmt(d.search.results, { count: result.total })}</p>
            <div className="flex items-center gap-2">
              <details className="lg:hidden">
                <summary className="btn-outline btn-sm list-none [&::-webkit-details-marker]:hidden">{d.search.showFilters}</summary>
                <div className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-ivory p-6 shadow-2xl">{filters}</div>
              </details>
              <form method="get" action={action} className="flex items-center gap-2">
                {Object.entries(raw).filter(([k]) => k !== "sort" && k !== "page").map(([k, val]) => typeof val === "string" && <input key={k} type="hidden" name={k} value={val} />)}
                <label htmlFor="sort" className="sr-only">{d.search.sort}</label>
                <select id="sort" name="sort" defaultValue={params.sort ?? (parsed.q ? "relevance" : "newest")} className="input w-auto py-1.5 text-xs">
                  {sortOptions.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button className="btn-outline btn-sm">{d.common.apply}</button>
              </form>
            </div>
          </div>
          {result.items.length ? (
            <>
              <ProductGrid products={result.items} locale={locale} />
              <Pagination page={result.page} pages={result.pages} locale={locale} makeHref={(p) => action + buildQuery(raw, { page: p === 1 ? undefined : p })} />
            </>
          ) : (
            <EmptyState title={d.search.noResults}>
              <p>{d.search.noResultsHint}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {tree.slice(0, 6).map((c) => <Link key={c.id} href={href(locale, `/categories/${c.localSlug}`)} className="btn-outline btn-sm">{c.name}</Link>)}
              </div>
            </EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
