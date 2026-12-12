import { defaultMargin, type MarginConfig } from "./margin-types";

export type Option = { id: string; name: string };
export type Img = { key: string; url: string; width?: number; height?: number };
export type Stone = { stoneTypeId: string; quantity: string; caratWeight: string; certification: string; unitValue: string };
export type LocaleKey = "fr" | "en" | "ar";

export type ProductFormValue = {
  sourceLocale: LocaleKey;
  translations: Record<LocaleKey, { title: string; description: string }>;
  autoTranslate: boolean;
  categoryId: string;
  collectionIds: string[];
  metalId: string;
  totalWeight: string;
  pricingWeight: string;
  middlemanPerGram: string;
  otherCharges: string;
  marginSource: "RULE" | "CUSTOM";
  pricingRuleId: string | null;
  marginConfig: MarginConfig;
  priceOverride: string | null;
  stones: Stone[];
  images: Img[];
  mainImageIndex: number;
  quantityAvailable: string;
  sku: string;
  lowStockThreshold: string;
  videoUrl: string;
  specs: { key: string; value: string }[];
};

export type Breakdown = { metalValue: string; middlemanValue: string; stonesValue: string; otherCharges: string; baseCost: string; marginValue: string; marginMethod: string; matchedRule: string | null; calculatedPrice: string | null; finalPrice: string; overridden: boolean };

export function emptyProduct(locale: LocaleKey, defaults: { metalId: string; categoryId: string; ruleId: string | null }): ProductFormValue {
  return {
    sourceLocale: locale,
    translations: { fr: { title: "", description: "" }, en: { title: "", description: "" }, ar: { title: "", description: "" } },
    autoTranslate: false, categoryId: defaults.categoryId, collectionIds: [], metalId: defaults.metalId,
    totalWeight: "", pricingWeight: "", middlemanPerGram: "0", otherCharges: "0",
    marginSource: "RULE", pricingRuleId: defaults.ruleId, marginConfig: defaultMargin("FIXED_PER_GRAM"), priceOverride: null,
    stones: [], images: [], mainImageIndex: 0, quantityAvailable: "1", sku: "", lowStockThreshold: "1", videoUrl: "", specs: [],
  };
}

export function toPayload(v: ProductFormValue) {
  return {
    ...v,
    pricingRuleId: v.marginSource === "RULE" ? v.pricingRuleId || null : null,
    marginConfig: v.marginSource === "CUSTOM" ? v.marginConfig : undefined,
    priceOverride: v.priceOverride && v.priceOverride.trim() ? v.priceOverride : null,
    stones: v.stones.map((s) => ({ ...s, quantity: Number(s.quantity) || 0, caratWeight: s.caratWeight || null })),
    images: v.images.map(({ key, width, height }) => ({ key, width, height })),
    quantityAvailable: Number(v.quantityAvailable) || 0,
    lowStockThreshold: Number(v.lowStockThreshold) || 0,
    specs: v.specs.filter((s) => s.key.trim() && s.value.trim()),
  };
}

