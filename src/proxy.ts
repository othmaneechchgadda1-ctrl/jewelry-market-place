import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, locales, segmentMap, type Locale } from "@/i18n/config";

const LOCALE_COOKIE = "NEXT_LOCALE";

function detectLocale(req: NextRequest): Locale {
  const cookie = req.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(cookie)) return cookie;
  const accept = req.headers.get("accept-language") ?? "";
  for (const part of accept.split(",")) {
    const code = part.split(";")[0].trim().slice(0, 2).toLowerCase();
    if (isLocale(code)) return code;
  }
  return defaultLocale;
}

/**
 * Localized routing:
 *  - "/"                → redirect to "/{locale}"
 *  - "/fr/produits/x"   → rewrite to internal "/fr/products/x"
 *  - "/fr/products/x"   → redirect to canonical localized "/fr/produits/x"
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const parts = pathname.split("/").filter(Boolean);
  const first = parts[0];

  if (!isLocale(first)) {
    const locale = detectLocale(req);
    const url = req.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  const locale = first;
  const seg = parts[1];
  let res: NextResponse;
  if (seg) {
    // localized alias → canonical
    const canonical = Object.entries(segmentMap).find(([, m]) => m[locale] === seg)?.[0];
    if (canonical && canonical !== seg) {
      const url = req.nextUrl.clone();
      url.pathname = ["", locale, canonical, ...parts.slice(2)].join("/");
      res = NextResponse.rewrite(url);
    } else if (segmentMap[seg] && segmentMap[seg][locale] !== seg) {
      // canonical used where a localized alias exists → redirect for SEO consistency
      const url = req.nextUrl.clone();
      url.pathname = ["", locale, segmentMap[seg][locale], ...parts.slice(2)].join("/");
      url.search = search;
      return NextResponse.redirect(url, 308);
    } else {
      res = NextResponse.next();
    }
  } else {
    res = NextResponse.next();
  }
  if (req.cookies.get(LOCALE_COOKIE)?.value !== locale) {
    res.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|media|_next|images|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|.*\\..*).*)"],
};

export const _locales = locales;
