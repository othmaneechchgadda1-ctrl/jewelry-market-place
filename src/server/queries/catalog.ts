import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import { mediaUrl } from "@/server/storage";

export type CategoryNode = { id: string; slug: string; localSlug: string; name: string; image: string | null; children: CategoryNode[]; parentId: string | null };

export const getCategoryTree = cache(async (locale: Locale): Promise<CategoryNode[]> => {
  const cats = await db.category.findMany({
    where: { isActive: true },
    orderBy: [{ position: "asc" }],
    include: { translations: true },
  });
  const pick = (c: (typeof cats)[number]) => c.translations.find((t) => t.locale === locale) ?? c.translations.find((t) => t.locale === "fr") ?? c.translations[0];
  const nodes = new Map<string, CategoryNode>();
  for (const c of cats) {
    const t = pick(c);
    nodes.set(c.id, { id: c.id, slug: c.slug, localSlug: t?.slug ?? c.slug, name: t?.name ?? c.slug, image: mediaUrl(c.imageKey), children: [], parentId: c.parentId });
  }
  const roots: CategoryNode[] = [];
  for (const n of nodes.values()) {
    if (n.parentId && nodes.has(n.parentId)) nodes.get(n.parentId)!.children.push(n);
    else if (!n.parentId) roots.push(n);
  }
  return roots;
});

export const getFlatCategories = cache(async (locale: Locale) => {
  const tree = await getCategoryTree(locale);
  const out: { id: string; name: string; depth: number; slug: string; localSlug: string }[] = [];
  const walk = (ns: CategoryNode[], depth: number) => ns.forEach((n) => { out.push({ id: n.id, name: n.name, depth, slug: n.slug, localSlug: n.localSlug }); walk(n.children, depth + 1); });
  walk(tree, 0);
  return out;
});

export const getMetals = cache(async (locale: Locale, includeInactive = false) => {
  const metals = await db.metal.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { position: "asc" }, include: { translations: true } });
  return metals.map((m) => ({
    id: m.id, code: m.code, isGold: m.isGold, isActive: m.isActive,
    name: m.translations.find((t) => t.locale === locale)?.name ?? m.translations[0]?.name ?? m.code,
  }));
});

export const getStoneTypes = cache(async (locale: Locale) => {
  const stones = await db.stoneType.findMany({ where: { isActive: true }, include: { translations: true }, orderBy: { code: "asc" } });
  return stones.map((s) => ({ id: s.id, code: s.code, name: s.translations.find((t) => t.locale === locale)?.name ?? s.code }));
});

export const getCollections = cache(async (locale: Locale) => {
  const cols = await db.collection.findMany({ where: { isActive: true }, orderBy: { position: "asc" }, include: { translations: true } });
  return cols.map((c) => ({ id: c.id, slug: c.slug, image: mediaUrl(c.imageKey), name: c.translations.find((t) => t.locale === locale)?.name ?? c.slug, description: c.translations.find((t) => t.locale === locale)?.description ?? null }));
});

export async function getCitiesWithBoutiques() {
  const rows = await db.boutique.groupBy({ by: ["city"], where: { status: "APPROVED" }, _count: true, orderBy: { city: "asc" } });
  return rows.map((r) => r.city);
}
