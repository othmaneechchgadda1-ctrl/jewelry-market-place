import Link from "next/link";
import { getDictionary, href, type Locale } from "@/i18n";
import { getCurrentUser } from "@/server/auth/session";
import { getCartCount } from "@/server/cart-identity";
import { getCategoryTree } from "@/server/queries/catalog";
import { db } from "@/lib/db";
import { BagIcon, BellIcon, HeartIcon, UserIcon, ChevronIcon } from "@/components/ui/icons";
import { SearchBox } from "./search-box";
import { LanguageSwitcher } from "./language-switcher";
import { MobileMenu } from "./mobile-menu";
import { signOutAction } from "@/app/actions/auth";

export async function Header({ locale }: { locale: Locale }) {
  const d = getDictionary(locale);
  const user = await getCurrentUser();
  const [cartCount, categories, unread] = await Promise.all([
    getCartCount(user?.id ?? null),
    getCategoryTree(locale),
    user ? db.notification.count({ where: { userId: user.id, readAt: null } }) : Promise.resolve(0),
  ]);
  const nav = [
    { label: d.nav.home, path: "/" },
    { label: d.nav.jewelry, path: "/products" },
    { label: d.nav.boutiques, path: "/boutiques" },
    { label: d.nav.newArrivals, path: "/new-arrivals" },
    { label: d.nav.wedding, path: "/wedding" },
  ];
  const dashboard = user?.role === "ADMIN" ? { label: d.nav.adminSpace, path: "/admin" } : user?.role === "SELLER" ? { label: d.nav.sellerSpace, path: "/seller" } : null;

  return (
    <header className="sticky top-0 z-40 border-b border-sand bg-ivory/90 backdrop-blur supports-[backdrop-filter]:bg-ivory/75">
      <div className="hidden bg-charcoal py-1.5 text-center text-[11px] tracking-wide text-cream/80 sm:block">
        {d.home.trustVerificationTitle} · {d.checkout.cod} · {d.footer.currencyNote}
      </div>
      <div className="container-page flex h-16 items-center gap-3 lg:h-20">
        <MobileMenu
          locale={locale}
          nav={[...nav, { label: d.nav.categories, path: "/categories" }, { label: d.nav.favorites, path: "/favorites" }, { label: d.nav.cart, path: "/cart" }, { label: d.nav.account, path: "/account" }, ...(dashboard ? [dashboard] : [])]}
          categories={categories.map((c) => ({ name: c.name, path: `/categories/${c.localSlug}` }))}
        />
        <Link href={href(locale)} className="flex shrink-0 items-baseline gap-1.5" aria-label={d.meta.siteName}>
          <span className="font-display text-3xl font-semibold tracking-wide text-charcoal">{d.meta.siteName}</span>
          <span className="hidden h-1.5 w-1.5 rounded-full bg-champagne sm:inline-block" aria-hidden />
        </Link>
        <div className="mx-auto hidden w-full max-w-xl md:block">
          <SearchBox />
        </div>
        <div className="ms-auto flex items-center gap-1 md:ms-0">
          <LanguageSwitcher />
          <Link href={href(locale, "/favorites")} className="btn-ghost hidden rounded-full p-2 sm:inline-flex" aria-label={d.nav.favorites}>
            <HeartIcon />
          </Link>
          {user && (
            <Link href={href(locale, "/account/notifications")} className="btn-ghost relative hidden rounded-full p-2 sm:inline-flex" aria-label={d.nav.notifications}>
              <BellIcon />
              {unread > 0 && <span className="absolute -top-0.5 end-0 min-w-4 rounded-full bg-champagne px-1 text-center text-[10px] font-semibold text-charcoal">{unread > 9 ? "9+" : unread}</span>}
            </Link>
          )}
          <Link href={href(locale, "/cart")} className="btn-ghost relative rounded-full p-2" aria-label={`${d.nav.cart} (${cartCount})`}>
            <BagIcon />
            {cartCount > 0 && <span className="absolute -top-0.5 end-0 min-w-4 rounded-full bg-charcoal px-1 text-center text-[10px] font-semibold text-cream ltr-nums">{cartCount}</span>}
          </Link>
          {user ? (
            <details className="relative hidden sm:block">
              <summary className="btn-ghost list-none rounded-full p-2 [&::-webkit-details-marker]:hidden" aria-label={d.nav.account}>
                <UserIcon />
              </summary>
              <div className="card absolute end-0 top-full z-50 mt-2 w-60 p-2 text-sm">
                <p className="truncate px-3 py-2 text-xs text-muted">{user.name}</p>
                {dashboard && <Link className="block rounded-lg px-3 py-2 font-medium hover:bg-sand" href={href(locale, dashboard.path)}>{dashboard.label}</Link>}
                <Link className="block rounded-lg px-3 py-2 hover:bg-sand" href={href(locale, "/account")}>{d.account.title}</Link>
                <Link className="block rounded-lg px-3 py-2 hover:bg-sand" href={href(locale, "/account/orders")}>{d.nav.orders}</Link>
                <Link className="block rounded-lg px-3 py-2 hover:bg-sand" href={href(locale, "/account/messages")}>{d.nav.messages}</Link>
                <form action={signOutAction.bind(null, locale)}>
                  <button className="block w-full rounded-lg px-3 py-2 text-start text-danger hover:bg-sand">{d.nav.signOut}</button>
                </form>
              </div>
            </details>
          ) : (
            <Link href={href(locale, "/auth/sign-in")} className="btn-outline btn-sm ms-1 hidden sm:inline-flex">
              {d.nav.signIn}
            </Link>
          )}
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <SearchBox />
      </div>
      <nav aria-label="Main" className="hidden border-t border-sand/70 lg:block">
        <ul className="container-page flex h-12 items-center gap-7 text-sm text-ink">
          {nav.slice(0, 2).map((n) => (
            <li key={n.path}><Link className="hover:text-champagne-dark" href={href(locale, n.path)}>{n.label}</Link></li>
          ))}
          <li className="group relative">
            <Link href={href(locale, "/categories")} className="inline-flex items-center gap-1 hover:text-champagne-dark">
              {d.nav.categories} <ChevronIcon size={14} className="rotate-90" />
            </Link>
            <div className="invisible absolute start-0 top-full z-50 w-[42rem] pt-3 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
              <div className="card grid grid-cols-3 gap-x-6 gap-y-4 p-6">
                {categories.map((c) => (
                  <div key={c.id}>
                    <Link href={href(locale, `/categories/${c.localSlug}`)} className="font-medium text-charcoal hover:text-champagne-dark">{c.name}</Link>
                    {c.children.length > 0 && (
                      <ul className="mt-1.5 space-y-1">
                        {c.children.map((s) => (
                          <li key={s.id}><Link href={href(locale, `/categories/${s.localSlug}`)} className="text-xs text-muted hover:text-champagne-dark">{s.name}</Link></li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </li>
          {nav.slice(2).map((n) => (
            <li key={n.path}><Link className="hover:text-champagne-dark" href={href(locale, n.path)}>{n.label}</Link></li>
          ))}
          <li className="ms-auto"><Link className="hover:text-champagne-dark" href={href(locale, "/favorites")}>{d.nav.favorites}</Link></li>
          <li><Link className="hover:text-champagne-dark" href={href(locale, "/cart")}>{d.nav.cart}</Link></li>
          <li><Link className="hover:text-champagne-dark" href={href(locale, "/account")}>{d.nav.account}</Link></li>
        </ul>
      </nav>
    </header>
  );
}
