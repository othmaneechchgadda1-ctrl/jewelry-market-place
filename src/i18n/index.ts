import en, { type Dictionary } from "./dictionaries/en";
import fr from "./dictionaries/fr";
import ar from "./dictionaries/ar";
import { defaultLocale, type Locale } from "./config";

export type { Dictionary };
export * from "./config";

const dictionaries: Record<Locale, Dictionary> = { fr, en, ar };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? dictionaries[defaultLocale];
}

/** Interpolate {placeholders}. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/**
 * Lookup by dotted path with fallback: requested locale → French → English → key.
 * Used for dynamic keys (statuses, notification types).
 */
export function tKey(locale: Locale, path: string, vars?: Record<string, string | number>): string {
  const get = (d: unknown) =>
    path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), d);
  const value = get(dictionaries[locale]) ?? get(dictionaries.fr) ?? get(dictionaries.en);
  return typeof value === "string" ? fmt(value, vars) : path;
}

// Numbers use space grouping ("5 056,50") in French and Arabic: ICU's fr-MA uses "5.056",
// which reads like a decimal. Dates use the Moroccan locales.
const intlLocale: Record<Locale, string> = { fr: "fr-FR", en: "en-GB", ar: "fr-FR" };
const dateLocale: Record<Locale, string> = { fr: "fr-MA", en: "en-GB", ar: "ar-MA" };

/** Prices are always MAD. Uses Latin digits in all locales for clarity. */
export function formatPrice(amount: string | number | { toString(): string }, locale: Locale): string {
  const n = Number(amount.toString());
  const hasCents = Math.round(n * 100) % 100 !== 0;
  const s = new Intl.NumberFormat(`${intlLocale[locale]}-u-nu-latn`, {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n);
  return locale === "ar" ? `${s} درهم` : `${s} MAD`;
}

export function formatNumber(n: number, locale: Locale, digits = 0) {
  return new Intl.NumberFormat(`${intlLocale[locale]}-u-nu-latn`, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
}

export function formatWeight(g: string | number | { toString(): string }, locale: Locale) {
  const n = Number(g.toString());
  return `${new Intl.NumberFormat(`${intlLocale[locale]}-u-nu-latn`, { maximumFractionDigits: 3 }).format(n)} ${getDictionary(locale).common.grams}`;
}

export function formatDate(d: Date | string, locale: Locale, withTime = false) {
  return new Intl.DateTimeFormat(`${dateLocale[locale]}-u-nu-latn`, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(new Date(d));
}
