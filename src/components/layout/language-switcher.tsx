"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useI18n } from "@/components/providers";
import { GlobeIcon } from "@/components/ui/icons";
import { locales } from "@/i18n/config";

const names = { fr: "Français", en: "English", ar: "العربية" } as const;

/** Switches language while keeping the current page (cart lives server-side, so it is preserved). */
export function LanguageSwitcher() {
  const { locale, dict } = useI18n();
  const pathname = usePathname();
  const sp = useSearchParams();
  const current = pathname + (sp.toString() ? `?${sp.toString()}` : "");
  return (
    <details className="relative">
      <summary className="btn-ghost list-none gap-1.5 rounded-full px-2.5 py-2 text-xs font-medium uppercase [&::-webkit-details-marker]:hidden" aria-label={dict.common.language}>
        <GlobeIcon size={18} /> <span>{locale}</span>
      </summary>
      <ul className="card absolute end-0 top-full z-50 mt-2 w-40 p-1.5 text-sm">
        {locales.map((l) => (
          <li key={l}>
            <a
              href={`/api/i18n/switch?to=${l}&path=${encodeURIComponent(current)}`}
              hrefLang={l}
              lang={l}
              aria-current={l === locale ? "true" : undefined}
              className={`block rounded-lg px-3 py-2 hover:bg-sand ${l === locale ? "font-semibold text-champagne-dark" : ""}`}
            >
              {names[l]}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
