import Link from "next/link";
import { getDictionary, href, type Locale } from "@/i18n";
import { LanguageSwitcher } from "./language-switcher";

export function Footer({ locale }: { locale: Locale }) {
  const d = getDictionary(locale);
  const cols = [
    { title: d.meta.siteName, links: [["/pages/about", d.footer.about], ["/pages/contact", d.footer.contact], ["/pages/faq", d.footer.faq]] },
    { title: d.nav.jewelry, links: [["/products", d.nav.jewelry], ["/new-arrivals", d.nav.newArrivals], ["/wedding", d.nav.wedding], ["/boutiques", d.nav.boutiques]] },
    { title: d.footer.sellerRegistration, links: [["/sell", d.footer.sellerRegistration], ["/pages/seller-agreement", d.footer.sellerAgreement]] },
    { title: d.footer.terms, links: [["/pages/terms", d.footer.terms], ["/pages/privacy", d.footer.privacy], ["/pages/returns", d.footer.returns]] },
  ] as const;
  return (
    <footer className="mt-24 border-t border-sand bg-cream">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-1">
          <p className="font-display text-3xl font-semibold">{d.meta.siteName}</p>
          <p className="mt-3 text-sm text-muted">{d.meta.tagline}</p>
          <div className="mt-4"><LanguageSwitcher /></div>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="eyebrow mb-4">{c.title}</p>
            <ul className="space-y-2.5 text-sm text-ink">
              {c.links.map(([p, l]) => (
                <li key={p}><Link className="hover:text-champagne-dark" href={href(locale, p)}>{l}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-sand">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {d.meta.siteName}. {d.footer.rights} {d.footer.currencyNote}</p>
          {process.env.SHOW_FICTIONAL_NOTICE !== "false" && <p className="text-warning">{d.common.fictionalData}</p>}
        </div>
      </div>
    </footer>
  );
}
