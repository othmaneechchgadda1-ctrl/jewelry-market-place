export const locales = ["fr", "en", "ar"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "fr";
export const rtlLocales: Locale[] = ["ar"];

export function isLocale(v: string | undefined | null): v is Locale {
  return !!v && (locales as readonly string[]).includes(v);
}
export const dir = (l: Locale) => (rtlLocales.includes(l) ? "rtl" : "ltr");

/**
 * Localized public URL segments (SEO). Internal routes use the canonical
 * (English) segment; the proxy rewrites localized segments to canonical ones.
 */
export const segmentMap: Record<string, Record<Locale, string>> = {
  products: { fr: "produits", en: "products", ar: "products" },
  boutiques: { fr: "boutiques", en: "boutiques", ar: "boutiques" },
  categories: { fr: "categories", en: "categories", ar: "categories" },
  "new-arrivals": { fr: "nouveautes", en: "new-arrivals", ar: "new-arrivals" },
  wedding: { fr: "mariage", en: "wedding", ar: "wedding" },
  favorites: { fr: "favoris", en: "favorites", ar: "favorites" },
  cart: { fr: "panier", en: "cart", ar: "cart" },
  collections: { fr: "collections", en: "collections", ar: "collections" },
};

export function localizeSegment(canonical: string, locale: Locale) {
  return segmentMap[canonical]?.[locale] ?? canonical;
}

export function canonicalSegment(segment: string, locale: Locale): string | null {
  for (const [canonical, map] of Object.entries(segmentMap)) {
    if (map[locale] === segment) return canonical;
  }
  return null;
}

/** Build a localized href from a canonical path such as "/products/abc". */
export function href(locale: Locale, canonicalPath = "/"): string {
  const [pathPart, query] = canonicalPath.split("?");
  const parts = pathPart.split("/").filter(Boolean);
  if (parts.length > 0) parts[0] = localizeSegment(parts[0], locale);
  const path = `/${locale}${parts.length ? "/" + parts.join("/") : ""}`;
  return query ? `${path}?${query}` : path;
}

/** Convert a public (localized) pathname to { locale, canonicalPath }. */
export function parsePath(pathname: string): { locale: Locale | null; canonicalPath: string } {
  const parts = pathname.split("/").filter(Boolean);
  const first = parts[0];
  if (!isLocale(first)) return { locale: null, canonicalPath: pathname };
  const rest = parts.slice(1);
  if (rest.length > 0) {
    const c = canonicalSegment(rest[0], first);
    if (c) rest[0] = c;
  }
  return { locale: first, canonicalPath: "/" + rest.join("/") };
}

/** Notification links are stored as canonical paths ("/seller/orders/x"); localize them for display or email. */
export function localizeLink(link: string | null | undefined, locale: Locale): string {
  if (!link) return href(locale);
  const stripped = link.replace(/^\/(fr|en|ar)(?=\/|$)/, "") || "/";
  return href(locale, stripped);
}
