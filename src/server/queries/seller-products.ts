import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/server/storage";
import { getCollections, getFlatCategories, getMetals, getStoneTypes } from "@/server/queries/catalog";
import { translationAvailable } from "@/server/integrations/translation";
import type { Locale } from "@/i18n/config";

/** Reference data for the seller product form (only 18K is offered among gold purities). */
export async function productFormOptions(boutiqueId: string, locale: Locale) {
  const [categories, collections, metals, stoneTypes, rules] = await Promise.all([
    getFlatCategories(locale), getCollections(locale), getMetals(locale), getStoneTypes(locale),
    db.pricingRule.findMany({ where: { boutiqueId, isActive: true }, orderBy: [{ isDefault: "desc" }, { name: "asc" }] }),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.id, name: c.name, depth: c.depth })),
    collections: collections.map((c) => ({ id: c.id, name: c.name })),
    metals: metals.filter((m) => !m.isGold || m.code === "GOLD_18K").map((m) => ({ id: m.id, name: m.name, code: m.code })),
    stoneTypes: stoneTypes.map((s) => ({ id: s.id, name: s.name })),
    rules: rules.map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault, method: r.method })),
    translationEnabled: translationAvailable(),
  };
}

/** Load a product owned by the boutique, shaped for the edit form. Private fields are fine here (seller only). */
export async function loadProductForEdit(boutiqueId: string, productId: string) {
  const p = await db.product.findFirst({
    where: { id: productId, boutiqueId },
    include: { translations: true, images: { orderBy: { position: "asc" } }, stones: true, collections: true },
  });
  if (!p) return null;
  const t = (l: "fr" | "en" | "ar") => {
    const x = p.translations.find((y) => y.locale === l);
    return { title: x?.title ?? "", description: x?.description ?? "" };
  };
  const mainIdx = Math.max(0, p.images.findIndex((i) => i.isMain));
  return {
    product: p,
    value: {
      sourceLocale: p.sourceLocale as "fr" | "en" | "ar",
      translations: { fr: t("fr"), en: t("en"), ar: t("ar") },
      autoTranslate: false,
      categoryId: p.categoryId,
      collectionIds: p.collections.map((c) => c.collectionId),
      metalId: p.metalId,
      totalWeight: p.totalWeight.toString(),
      pricingWeight: p.pricingWeight.toString(),
      middlemanPerGram: p.middlemanPerGram.toString(),
      otherCharges: p.otherCharges.toString(),
      marginSource: p.marginSource,
      pricingRuleId: p.pricingRuleId,
      marginConfig: (p.marginConfig as never) ?? { method: "FIXED_PER_GRAM", amountPerGram: "50" },
      priceOverride: p.priceOverride ? p.priceOverride.toString() : null,
      stones: p.stones.map((s) => ({ stoneTypeId: s.stoneTypeId, quantity: String(s.quantity), caratWeight: s.caratWeight?.toString() ?? "", certification: s.certification ?? "", unitValue: s.unitValue.toString() })),
      images: p.images.map((i) => ({ key: i.storageKey, url: mediaUrl(i.storageKey) ?? "", width: i.width ?? undefined, height: i.height ?? undefined })),
      mainImageIndex: mainIdx,
      quantityAvailable: String(p.quantityAvailable),
      sku: p.sku ?? "",
      lowStockThreshold: String(p.lowStockThreshold),
      videoUrl: p.videoUrl ?? "",
      specs: Array.isArray(p.specs) ? (p.specs as { key: string; value: string }[]) : [],
    },
  };
}
