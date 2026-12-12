import "server-only";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db, type Tx } from "@/lib/db";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { AppError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { audit } from "@/server/audit";
import { notify } from "@/server/notifications";
import { calculatePrice, PricingError, type PricingBreakdown } from "@/server/pricing/engine";
import { marginConfigSchema } from "@/server/pricing/schemas";
import { normalizeSearch, slugify } from "@/lib/slug";
import { getSettings } from "@/server/settings";
import { translateTexts, translationAvailable } from "@/server/integrations/translation";
import { refreshBoutiqueCounters } from "./boutiques";
import type { Locale, Prisma } from "@/generated/prisma/client";

const LOCALES = ["fr", "en", "ar"] as const;
const decimal = (dp: number, max = 1_000_000) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim().replace(",", "."))
    .refine((v) => new RegExp(`^\\d+(\\.\\d{1,${dp}})?$`).test(v) && Number(v) <= max, { message: "invalid_number" });
const optDecimal = (dp: number, max?: number) => z.union([decimal(dp, max), z.literal("").transform(() => null), z.null()]).optional();

const translationSchema = z.object({ title: z.string().trim().max(150), description: z.string().trim().max(5000) });

export const productBaseSchema = z
  .object({
    sourceLocale: z.enum(LOCALES),
    translations: z.object({ fr: translationSchema.optional(), en: translationSchema.optional(), ar: translationSchema.optional() }),
    autoTranslate: z.boolean().default(false),
    categoryId: z.string().min(1),
    collectionIds: z.array(z.string()).max(10).default([]),
    metalId: z.string().min(1),
    totalWeight: decimal(3, 10_000).refine((v) => Number(v) > 0, { message: "must_be_positive" }),
    pricingWeight: decimal(3, 10_000).refine((v) => Number(v) > 0, { message: "must_be_positive" }),
    middlemanPerGram: decimal(2, 100_000).default("0"),
    otherCharges: decimal(2).default("0"),
    marginSource: z.enum(["RULE", "CUSTOM"]),
    pricingRuleId: z.string().nullish(),
    marginConfig: z.unknown().optional(),
    priceOverride: optDecimal(2),
    stones: z
      .array(
        z.object({
          stoneTypeId: z.string().min(1),
          quantity: z.coerce.number().int().min(1).max(10_000),
          caratWeight: optDecimal(3, 10_000),
          certification: z.string().trim().max(200).optional().default(""),
          unitValue: decimal(2).default("0"),
        }),
      )
      .max(20)
      .default([]),
    images: z.array(z.object({ key: z.string().min(1).max(300), width: z.number().optional(), height: z.number().optional() })).max(12).default([]),
    mainImageIndex: z.coerce.number().int().min(0).default(0),
    quantityAvailable: z.coerce.number().int().min(0).max(100_000),
    sku: z.string().trim().max(60).optional().default(""),
    lowStockThreshold: z.coerce.number().int().min(0).max(1000).default(1),
    videoUrl: z.union([z.string().trim().url().max(500).refine((u) => u.startsWith("https://"), "https_only"), z.literal("")]).optional().default(""),
    specs: z.array(z.object({ key: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(200) })).max(20).default([]),
  });
export const productInputSchema = productBaseSchema.superRefine((v, ctx) => {
    const src = v.translations[v.sourceLocale];
    if (!src || src.title.length < 3) ctx.addIssue({ code: "custom", path: ["title"], message: "required" });
    if (!src || src.description.length < 10) ctx.addIssue({ code: "custom", path: ["description"], message: "required" });
    if (Number(v.pricingWeight) > Number(v.totalWeight)) ctx.addIssue({ code: "custom", path: ["pricingWeight"], message: "pricing_weight_exceeds_total" });
    if (v.marginSource === "CUSTOM") {
      const r = marginConfigSchema.safeParse(v.marginConfig);
      if (!r.success) for (const i of r.error.issues) ctx.addIssue({ code: "custom", path: ["marginConfig"], message: i.message });
    }
  });
export type ProductInput = z.output<typeof productInputSchema>;

function parseInput(raw: unknown): ProductInput {
  const r = productInputSchema.safeParse(raw);
  if (!r.success) {
    const fe: Record<string, string[]> = {};
    for (const i of r.error.issues) (fe[String(i.path[0] ?? "_")] ??= []).push(i.message);
    throw new ValidationError(fe);
  }
  return r.data;
}

async function ownBoutique(actor: Actor, tx: Tx | typeof db = db) {
  assertRole(actor, "SELLER");
  const b = await tx.boutique.findUnique({ where: { ownerId: actor.id } });
  if (!b) throw new NotFoundError("boutique_missing");
  return b;
}

async function assertOwnsProduct(actor: Actor, productId: string, tx: Tx | typeof db = db) {
  const b = await ownBoutique(actor, tx);
  const p = await tx.product.findUnique({ where: { id: productId } });
  if (!p) throw new NotFoundError();
  if (p.boutiqueId !== b.id) throw new ForbiddenError("not_boutique_owner");
  return { boutique: b, product: p };
}

/** Compute the authoritative price for a product input using the boutique's own metal price and rules. */
export async function computePriceForInput(boutiqueId: string, input: ProductInput, tx: Tx | typeof db = db): Promise<PricingBreakdown | null> {
  const [boutique, metal, metalPrice] = await Promise.all([
    tx.boutique.findUniqueOrThrow({ where: { id: boutiqueId } }),
    tx.metal.findUniqueOrThrow({ where: { id: input.metalId } }),
    tx.boutiqueMetalPrice.findUnique({ where: { boutiqueId_metalId: { boutiqueId, metalId: input.metalId } } }),
  ]);
  let margin: unknown;
  if (input.marginSource === "CUSTOM") margin = input.marginConfig;
  else {
    const rule = input.pricingRuleId
      ? await tx.pricingRule.findFirst({ where: { id: input.pricingRuleId, boutiqueId, isActive: true } })
      : await tx.pricingRule.findFirst({ where: { boutiqueId, isDefault: true, isActive: true } });
    if (input.pricingRuleId && !rule) throw new ValidationError({ pricingRuleId: ["invalid_rule"] });
    margin = rule?.config ?? { method: "FIXED_PER_PRODUCT", amount: "0" };
  }
  try {
    return calculatePrice({
      metalCode: metal.code,
      metalPricePerGram: metalPrice ? metalPrice.pricePerGram.toString() : null,
      pricingWeight: input.pricingWeight,
      middlemanPerGram: input.middlemanPerGram,
      otherCharges: input.otherCharges,
      stones: input.stones.map((s) => ({ quantity: s.quantity, unitValue: s.unitValue })),
      categoryId: input.categoryId,
      margin: margin as never,
      priceOverride: input.priceOverride ?? null,
      rounding: boutique.priceRounding,
    });
  } catch (e) {
    if (e instanceof PricingError && e.code === "metal_price_missing") return null;
    if (e instanceof PricingError) throw new ValidationError({ pricing: [e.code] });
    throw e;
  }
}

async function validateReferences(boutiqueId: string, input: ProductInput, tx: Tx | typeof db) {
  const [category, metal] = await Promise.all([
    tx.category.findUnique({ where: { id: input.categoryId } }),
    tx.metal.findUnique({ where: { id: input.metalId } }),
  ]);
  if (!category || !category.isActive) throw new ValidationError({ categoryId: ["invalid_category"] });
  if (!metal || !metal.isActive) throw new ValidationError({ metalId: ["invalid_metal"] });
  // Platform policy: 18K is the only gold purity for gold products.
  if (metal.isGold && metal.code !== "GOLD_18K") throw new ValidationError({ metalId: ["gold_purity_not_allowed"] });
  if (input.stones.length) {
    const ids = [...new Set(input.stones.map((s) => s.stoneTypeId))];
    const n = await tx.stoneType.count({ where: { id: { in: ids }, isActive: true } });
    if (n !== ids.length) throw new ValidationError({ stones: ["invalid_stone_type"] });
  }
  for (const img of input.images) {
    if (!img.key.startsWith(`products/${boutiqueId}/`)) throw new ValidationError({ images: ["invalid_image"] });
  }
  if (input.collectionIds.length) {
    const n = await tx.collection.count({ where: { id: { in: input.collectionIds }, isActive: true } });
    if (n !== new Set(input.collectionIds).size) throw new ValidationError({ collectionIds: ["invalid_collection"] });
  }
}

/** Fill missing translations via the translation provider (if configured). */
async function withTranslations(input: ProductInput) {
  const out: { locale: Locale; title: string; description: string; isMachine: boolean }[] = [];
  const src = input.translations[input.sourceLocale]!;
  for (const l of LOCALES) {
    const t = input.translations[l];
    if (t && t.title.trim() && t.description.trim()) out.push({ locale: l, title: t.title, description: t.description, isMachine: false });
    else if (input.autoTranslate && translationAvailable()) {
      const tr = await translateTexts([src.title, src.description], input.sourceLocale, l);
      if (tr) out.push({ locale: l, title: tr[0], description: tr[1], isMachine: true });
    }
  }
  return out;
}

export async function rebuildSearchText(productId: string, tx: Tx | typeof db = db) {
  const p = await tx.product.findUniqueOrThrow({
    where: { id: productId },
    include: {
      translations: true,
      boutique: { select: { name: true, city: true } },
      category: { include: { translations: true, parent: { include: { translations: true } } } },
      metal: { include: { translations: true } },
      stones: { include: { stoneType: { include: { translations: true } } } },
      collections: { include: { collection: { include: { translations: true } } } },
    },
  });
  const parts = [
    ...p.translations.flatMap((t) => [t.title, t.description]),
    p.boutique.name, p.boutique.city, p.sku ?? "",
    ...p.category.translations.map((t) => t.name),
    ...(p.category.parent?.translations.map((t) => t.name) ?? []),
    ...p.metal.translations.map((t) => t.name),
    ...p.stones.flatMap((s) => s.stoneType.translations.map((t) => t.name)),
    ...p.collections.flatMap((c) => c.collection.translations.map((t) => t.name)),
  ];
  await tx.product.update({ where: { id: productId }, data: { searchText: normalizeSearch(parts.join(" | ")).slice(0, 20000) } });
}

function stockStatus(available: number, reserved: number) {
  return available - reserved > 0 ? "IN_STOCK" : "OUT_OF_STOCK";
}

export async function createProduct(actor: Actor, raw: unknown) {
  const boutique = await ownBoutique(actor);
  if (["REJECTED", "SUSPENDED"].includes(boutique.status)) throw new ForbiddenError("boutique_not_allowed");
  const input = parseInput(raw);
  await validateReferences(boutique.id, input, db);
  const breakdown = await computePriceForInput(boutique.id, input);
  const translations = await withTranslations(input);
  const title = input.translations[input.sourceLocale]!.title;
  const slug = `${slugify(title) || "bijou"}-${randomBytes(3).toString("hex")}`;

  const product = await db.$transaction(async (tx) => {
    const p = await tx.product.create({
      data: {
        boutiqueId: boutique.id, categoryId: input.categoryId, metalId: input.metalId, slug, sku: input.sku || null, sourceLocale: input.sourceLocale,
        totalWeight: input.totalWeight, pricingWeight: input.pricingWeight, middlemanPerGram: input.middlemanPerGram, otherCharges: input.otherCharges,
        marginSource: input.marginSource, pricingRuleId: input.marginSource === "RULE" ? input.pricingRuleId || null : null,
        marginMethod: input.marginSource === "CUSTOM" ? (input.marginConfig as { method: never }).method : null,
        marginConfig: input.marginSource === "CUSTOM" ? (input.marginConfig as Prisma.InputJsonValue) : undefined,
        priceOverride: input.priceOverride ?? null,
        finalPrice: breakdown?.finalPrice ?? "0",
        pricingBreakdown: (breakdown ?? undefined) as Prisma.InputJsonValue | undefined,
        quantityAvailable: input.quantityAvailable, lowStockThreshold: input.lowStockThreshold, stockStatus: stockStatus(input.quantityAvailable, 0),
        videoUrl: input.videoUrl || null, specs: input.specs as Prisma.InputJsonValue, status: "DRAFT",
        translations: { create: translations },
        images: { create: input.images.map((img, i) => ({ storageKey: img.key, width: img.width, height: img.height, position: i, isMain: i === Math.min(input.mainImageIndex, input.images.length - 1) })) },
        stones: { create: input.stones.map((s) => ({ stoneTypeId: s.stoneTypeId, quantity: s.quantity, caratWeight: s.caratWeight ?? null, certification: s.certification || null, unitValue: s.unitValue })) },
        collections: { create: [...new Set(input.collectionIds)].map((collectionId) => ({ collectionId })) },
      },
    });
    await tx.inventoryAdjustment.create({ data: { productId: p.id, type: "INITIAL", delta: input.quantityAvailable, actorId: actor.id, reason: "initial stock" } });
    if (breakdown) await tx.priceHistory.create({ data: { boutiqueId: boutique.id, productId: p.id, previousPrice: null, newPrice: breakdown.finalPrice, reason: "PRODUCT_CREATED", actorId: actor.id } });
    await rebuildSearchText(p.id, tx);
    await audit({ actorId: actor.id, action: "product.created", entityType: "Product", entityId: p.id }, tx);
    return p;
  });
  return product;
}

export async function updateProduct(actor: Actor, productId: string, raw: unknown) {
  const { boutique, product } = await assertOwnsProduct(actor, productId);
  if (product.status === "REMOVED") throw new ForbiddenError("product_removed");
  const input = parseInput(raw);
  await validateReferences(boutique.id, input, db);
  const breakdown = await computePriceForInput(boutique.id, input);
  if (product.status === "PUBLISHED" && !breakdown) throw new AppError("metal_price_missing");
  if (input.quantityAvailable < product.quantityReserved) throw new ValidationError({ quantityAvailable: ["below_reserved"] });
  const translations = await withTranslations(input);
  await db.$transaction(async (tx) => {
    await tx.productTranslation.deleteMany({ where: { productId } });
    await tx.productImage.deleteMany({ where: { productId } });
    await tx.productStone.deleteMany({ where: { productId } });
    await tx.productCollection.deleteMany({ where: { productId } });
    const newPrice = breakdown?.finalPrice ?? "0";
    await tx.product.update({
      where: { id: productId },
      data: {
        categoryId: input.categoryId, metalId: input.metalId, sku: input.sku || null, sourceLocale: input.sourceLocale,
        totalWeight: input.totalWeight, pricingWeight: input.pricingWeight, middlemanPerGram: input.middlemanPerGram, otherCharges: input.otherCharges,
        marginSource: input.marginSource, pricingRuleId: input.marginSource === "RULE" ? input.pricingRuleId || null : null,
        marginMethod: input.marginSource === "CUSTOM" ? (input.marginConfig as { method: never }).method : null,
        marginConfig: input.marginSource === "CUSTOM" ? (input.marginConfig as Prisma.InputJsonValue) : undefined,
        priceOverride: input.priceOverride ?? null,
        finalPrice: newPrice, pricingBreakdown: (breakdown ?? undefined) as Prisma.InputJsonValue | undefined, priceCalculatedAt: new Date(),
        quantityAvailable: input.quantityAvailable, lowStockThreshold: input.lowStockThreshold,
        stockStatus: stockStatus(input.quantityAvailable, product.quantityReserved),
        videoUrl: input.videoUrl || null, specs: input.specs as Prisma.InputJsonValue,
        // Moderated products go back to review after an edit.
        ...(product.status === "REJECTED" ? { status: "DRAFT" } : {}),
        translations: { create: translations },
        images: { create: input.images.map((img, i) => ({ storageKey: img.key, width: img.width, height: img.height, position: i, isMain: i === Math.min(input.mainImageIndex, input.images.length - 1) })) },
        stones: { create: input.stones.map((s) => ({ stoneTypeId: s.stoneTypeId, quantity: s.quantity, caratWeight: s.caratWeight ?? null, certification: s.certification || null, unitValue: s.unitValue })) },
        collections: { create: [...new Set(input.collectionIds)].map((collectionId) => ({ collectionId })) },
      },
    });
    if (input.quantityAvailable !== product.quantityAvailable) {
      await tx.inventoryAdjustment.create({ data: { productId, type: "MANUAL", delta: input.quantityAvailable - product.quantityAvailable, actorId: actor.id, reason: "product edit" } });
    }
    if (product.finalPrice.toFixed(2) !== Number(newPrice).toFixed(2)) {
      await tx.priceHistory.create({ data: { boutiqueId: boutique.id, productId, previousPrice: product.finalPrice, newPrice, reason: input.priceOverride ? "OVERRIDE" : "PRODUCT_EDIT", actorId: actor.id } });
    }
    await rebuildSearchText(productId, tx);
    await audit({ actorId: actor.id, action: "product.updated", entityType: "Product", entityId: productId }, tx);
  });
}

/** Publishing requires an APPROVED boutique (mandatory licence rule), a valid price and at least one photo. */
export async function publishProduct(actor: Actor, productId: string) {
  const { boutique, product } = await assertOwnsProduct(actor, productId);
  if (boutique.status !== "APPROVED") throw new ForbiddenError("boutique_not_approved");
  if (["REMOVED"].includes(product.status)) throw new ForbiddenError("product_removed");
  const images = await db.productImage.count({ where: { productId } });
  if (images === 0) throw new ValidationError({ images: ["at_least_one_image"] });
  if (Number(product.finalPrice) <= 0) throw new AppError("metal_price_missing");
  const settings = await getSettings();
  const status = settings.requireProductReview ? "PENDING_REVIEW" : "PUBLISHED";
  await db.product.update({ where: { id: productId }, data: { status, ...(status === "PUBLISHED" && !product.publishedAt ? { publishedAt: new Date() } : {}) } });
  await refreshBoutiqueCounters(boutique.id);
  await audit({ actorId: actor.id, action: "product.publish", entityType: "Product", entityId: productId, metadata: { status } });
  return status;
}

export async function setProductStatusBySeller(actor: Actor, productId: string, status: "DRAFT" | "ARCHIVED") {
  const { boutique, product } = await assertOwnsProduct(actor, productId);
  if (product.status === "REMOVED") throw new ForbiddenError("product_removed");
  await db.product.update({ where: { id: productId }, data: { status } });
  await refreshBoutiqueCounters(boutique.id);
  await audit({ actorId: actor.id, action: `product.${status.toLowerCase()}`, entityType: "Product", entityId: productId });
}

/** Admin product moderation. */
export async function moderateProduct(actor: Actor, productId: string, action: "APPROVE" | "REJECT" | "REMOVE" | "RESTORE", note?: string) {
  assertRole(actor, "ADMIN");
  const p = await db.product.findUnique({ where: { id: productId }, include: { boutique: true, translations: true } });
  if (!p) throw new NotFoundError();
  const map = { APPROVE: "PUBLISHED", REJECT: "REJECTED", REMOVE: "REMOVED", RESTORE: "DRAFT" } as const;
  if ((action === "REJECT" || action === "REMOVE") && !note?.trim()) throw new AppError("reason_required");
  if (action === "APPROVE" && p.boutique.status !== "APPROVED") throw new AppError("boutique_not_approved");
  const status = map[action];
  await db.product.update({ where: { id: productId }, data: { status, moderationNote: note?.trim() || null, ...(status === "PUBLISHED" && !p.publishedAt ? { publishedAt: new Date() } : {}) } });
  if (action === "REMOVE") await db.productReport.updateMany({ where: { productId, status: "OPEN" }, data: { status: "ACTIONED", resolution: note } });
  await refreshBoutiqueCounters(p.boutiqueId);
  await audit({ actorId: actor.id, action: `moderation.product_${action.toLowerCase()}`, entityType: "Product", entityId: productId, metadata: { note } });
  const title = p.translations.find((t) => t.locale === p.sourceLocale)?.title ?? p.slug;
  const statusLabel = { APPROVE: "approved / approuvé", REJECT: "rejected / refusé", REMOVE: "removed / retiré", RESTORE: "restored / rétabli" }[action];
  await notify(p.boutique.ownerId, "PRODUCT_MODERATED", { product: title, status: statusLabel }, `/fr/seller/products/${productId}`);
}

export async function reportProduct(actor: Actor | null, productId: string, reason: string) {
  const r = reason.trim().slice(0, 1000);
  if (r.length < 5) throw new ValidationError({ reason: ["required"] });
  const p = await db.product.findFirst({ where: { id: productId, status: "PUBLISHED" }, include: { translations: true } });
  if (!p) throw new NotFoundError();
  await db.productReport.create({ data: { productId, reporterId: actor?.id ?? null, reason: r } });
  const { notifyAdmins } = await import("@/server/notifications");
  await notifyAdmins("PRODUCT_REPORTED", { product: p.translations[0]?.title ?? p.slug }, `/fr/admin/reports`);
}

/** Manual stock adjustment with log. Cannot go below reserved units. */
export async function adjustInventory(actor: Actor, productId: string, delta: number, reason: string) {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100_000) throw new ValidationError({ delta: ["invalid_number"] });
  return db.$transaction(async (tx) => {
    const { product } = await assertOwnsProduct(actor, productId, tx);
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
    const fresh = await tx.product.findUniqueOrThrow({ where: { id: productId } });
    const next = fresh.quantityAvailable + delta;
    if (next < fresh.quantityReserved) throw new ValidationError({ delta: ["below_reserved"] });
    await tx.product.update({ where: { id: productId }, data: { quantityAvailable: next, stockStatus: stockStatus(next, fresh.quantityReserved) } });
    await tx.inventoryAdjustment.create({ data: { productId, type: "MANUAL", delta, actorId: actor.id, reason: reason.trim().slice(0, 300) || null } });
    await audit({ actorId: actor.id, action: "inventory.adjust", entityType: "Product", entityId: product.id, metadata: { delta, reason } }, tx);
    return next;
  });
}
