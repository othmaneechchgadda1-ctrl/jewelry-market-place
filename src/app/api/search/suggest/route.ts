import { NextResponse, type NextRequest } from "next/server";
import { suggest } from "@/server/queries/products";
import { isLocale, href } from "@/i18n/config";
import { getCurrentUser } from "@/server/auth/session";
import { db } from "@/lib/db";
import { rateLimit } from "@/server/security/rate-limit";

/** Autocomplete: product, boutique and category suggestions + personal recent searches. */
export async function GET(req: NextRequest) {
  const locale = req.nextUrl.searchParams.get("locale");
  const l = isLocale(locale) ? locale : "fr";
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
  if (!(await rateLimit(`suggest:${ip}`, 120, 60))) return NextResponse.json({ items: [] }, { status: 429 });
  const items: { type: string; label: string; path: string; sub?: string }[] = [];
  if (q.trim().length < 2) {
    const user = await getCurrentUser();
    if (user) {
      const hist = await db.searchHistory.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 15 });
      const seen = new Set<string>();
      for (const h of hist) {
        if (seen.has(h.query.toLowerCase())) continue;
        seen.add(h.query.toLowerCase());
        items.push({ type: "history", label: h.query, path: href(l, `/products?q=${encodeURIComponent(h.query)}`) });
        if (items.length >= 5) break;
      }
    }
    return NextResponse.json({ items });
  }
  const r = await suggest(l, q);
  if (!Array.isArray(r)) {
    items.push({ type: "query", label: q, path: href(l, `/products?q=${encodeURIComponent(q)}`) });
    for (const c of r.cats) items.push({ type: "category", label: c.name, path: href(l, `/categories/${c.slug}`) });
    for (const b of r.boutiques) items.push({ type: "boutique", label: `${b.name} · ${b.city}`, path: href(l, `/boutiques/${b.slug}`) });
    for (const p of r.prods) items.push({ type: "product", label: p.title, path: href(l, `/products/${p.slug}`), sub: p.boutique.city });
  }
  return NextResponse.json({ items });
}
