"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/components/providers";
import { href, type Locale } from "@/i18n/config";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";

export function MobileMenu({ locale, nav, categories }: { locale: Locale; nav: { label: string; path: string }[]; categories: { name: string; path: string }[] }) {
  const { dict } = useI18n();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <button className="btn-ghost rounded-full p-2 lg:hidden" aria-label={dict.nav.menu} aria-expanded={open} onClick={() => setOpen(true)}>
        <MenuIcon />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={dict.nav.menu}>
          <div className="absolute inset-0 bg-charcoal/40" onClick={() => setOpen(false)} />
          <nav className="absolute inset-y-0 start-0 flex w-80 max-w-[85vw] flex-col overflow-y-auto bg-ivory p-5 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <span className="font-display text-2xl font-semibold">{dict.meta.siteName}</span>
              <button className="btn-ghost rounded-full p-2" aria-label={dict.common.close} onClick={() => setOpen(false)}><CloseIcon /></button>
            </div>
            <ul className="space-y-1">
              {nav.map((n) => (
                <li key={n.path}><Link className="block rounded-lg px-3 py-3 text-base hover:bg-sand" href={href(locale, n.path)}>{n.label}</Link></li>
              ))}
            </ul>
            <p className="eyebrow mt-6 mb-2 px-3">{dict.nav.categories}</p>
            <ul className="grid grid-cols-2 gap-1">
              {categories.map((c) => (
                <li key={c.path}><Link className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-sand" href={href(locale, c.path)}>{c.name}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </>
  );
}
