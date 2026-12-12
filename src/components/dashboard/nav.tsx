"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type DashLink = { href: string; label: string; badge?: number; exact?: boolean };

/** Sidebar navigation for the seller and admin spaces. Highlights the active route. */
export function DashboardNav({ links, title }: { links: DashLink[]; title: string }) {
  const path = usePathname();
  return (
    <nav aria-label={title} className="lg:sticky lg:top-28">
      <p className="eyebrow mb-3 hidden lg:block">{title}</p>
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
        {links.map((l) => {
          const active = l.exact ? path === l.href : path === l.href || path.startsWith(l.href + "/");
          return (
            <li key={l.href} className="shrink-0">
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-charcoal text-cream" : "text-ink hover:bg-sand"}`}
              >
                <span>{l.label}</span>
                {!!l.badge && <span className={`rounded-full px-1.5 text-[11px] font-semibold ${active ? "bg-champagne text-charcoal" : "bg-champagne-light text-champagne-dark"}`}>{l.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
