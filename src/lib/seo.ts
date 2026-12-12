import { href, locales, type Locale } from "@/i18n/config";

export const siteUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Canonical + hreflang alternates for a canonical path. Optional per-locale paths (e.g. localized slugs). */
export function alternates(locale: Locale, canonicalPath: string, perLocale?: Partial<Record<Locale, string>>) {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[l] = siteUrl() + href(l, perLocale?.[l] ?? canonicalPath);
  languages["x-default"] = siteUrl() + href("fr", perLocale?.fr ?? canonicalPath);
  return { canonical: siteUrl() + href(locale, perLocale?.[locale] ?? canonicalPath), languages };
}
