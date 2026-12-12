import Link from "next/link";
import { fmt, getDictionary, type Locale } from "@/i18n";

export function Pagination({ page, pages, makeHref, locale }: { page: number; pages: number; makeHref: (p: number) => string; locale: Locale }) {
  if (pages <= 1) return null;
  const d = getDictionary(locale);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2);
  return (
    <nav aria-label="Pagination" className="mt-12 flex flex-wrap items-center justify-center gap-1.5 text-sm">
      {page > 1 && <Link className="btn-outline btn-sm" href={makeHref(page - 1)} rel="prev">{d.common.previous}</Link>}
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && nums[i - 1] !== n - 1 && <span className="px-1 text-muted">…</span>}
          <Link href={makeHref(n)} aria-current={n === page ? "page" : undefined}
            className={`ltr-nums inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 ${n === page ? "bg-charcoal text-cream" : "hover:bg-sand"}`}>{n}</Link>
        </span>
      ))}
      {page < pages && <Link className="btn-outline btn-sm" href={makeHref(page + 1)} rel="next">{d.common.next}</Link>}
      <span className="sr-only">{fmt(d.common.page, { page, total: pages })}</span>
    </nav>
  );
}
