import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { href, isLocale, parsePath, defaultLocale } from "@/i18n/config";

/**
 * Language switch: maps the current localized URL to the same page in the
 * target language (including localized category slugs) and remembers the choice.
 * The cart is stored server-side, so it is unaffected.
 */
export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get("to");
  const target = isLocale(to) ? to : defaultLocale;
  const raw = req.nextUrl.searchParams.get("path") ?? "/";
  const path = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  const [pathname, query] = path.split("?");
  const { locale, canonicalPath } = parsePath(pathname);
  let canonical = locale ? canonicalPath : "/";

  const m = canonical.match(/^\/categories\/([^/]+)$/);
  if (m && locale) {
    const t = await db.categoryTranslation.findUnique({ where: { locale_slug: { locale, slug: decodeURIComponent(m[1]) } } });
    if (t) {
      const tt = await db.categoryTranslation.findUnique({ where: { categoryId_locale: { categoryId: t.categoryId, locale: target } } });
      if (tt) canonical = `/categories/${tt.slug}`;
    }
  }
  const dest = href(target, canonical + (query ? `?${query}` : ""));
  const res = NextResponse.redirect(new URL(dest, req.url));
  res.cookies.set("NEXT_LOCALE", target, { path: "/", maxAge: 365 * 86400, sameSite: "lax" });
  // Persist preference for signed-in users.
  const { getCurrentUser } = await import("@/server/auth/session");
  const user = await getCurrentUser().catch(() => null);
  if (user && user.preferredLocale !== target) await db.user.update({ where: { id: user.id }, data: { preferredLocale: target } });
  return res;
}
