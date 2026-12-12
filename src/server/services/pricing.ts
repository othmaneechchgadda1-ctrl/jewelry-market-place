import "server-only";
import Decimal from "decimal.js";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { calculatePrice, PricingError, type PricingBreakdown } from "@/server/pricing/engine";
import { marginConfigSchema, type MarginConfig } from "@/server/pricing/schemas";
import { AppError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { audit } from "@/server/audit";
import type { Prisma } from "@/generated/prisma/client";

const priceSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim().replace(",", "."))
  .refine((v) => /^\d{1,6}(\.\d{1,2})?$/.test(v) && Number(v) > 0, { message: "invalid_price" });

/** Loads the seller's boutique and verifies ownership. Admins are NOT allowed to change seller prices. */
export async function assertBoutiqueOwner(actor: Actor, boutiqueId: string, tx: Tx | typeof db = db) {
  assertRole(actor, "SELLER");
  const b = await tx.boutique.findUnique({ where: { id: boutiqueId } });
  if (!b) throw new NotFoundError();
  if (b.ownerId !== actor.id) throw new ForbiddenError("not_boutique_owner");
  return b;
}

type ProductForPricing = Prisma.ProductGetPayload<{
  include: { stones: true; pricingRule: true; metal: true; translations: true };
}>;

const pricingInclude = { stones: true, pricingRule: true, metal: true, translations: true } as const;

/** Resolve which margin configuration applies to a product. */
export async function resolveMargin(p: ProductForPricing, tx: Tx | typeof db = db): Promise<MarginConfig> {
  if (p.marginSource === "CUSTOM") {
    const parsed = marginConfigSchema.safeParse(p.marginConfig);
    if (!parsed.success) throw new AppError("invalid_margin_config");
    return parsed.data;
  }
  let rule = p.pricingRule && p.pricingRule.isActive && p.pricingRule.boutiqueId === p.boutiqueId ? p.pricingRule : null;
  if (!rule) rule = await tx.pricingRule.findFirst({ where: { boutiqueId: p.boutiqueId, isDefault: true, isActive: true } });
  if (!rule) return { method: "FIXED_PER_PRODUCT", amount: "0" }; // no margin configured yet — explicit zero
  const parsed = marginConfigSchema.safeParse(rule.config);
  if (!parsed.success) throw new AppError("invalid_margin_config");
  return parsed.data;
}

export async function priceProduct(p: ProductForPricing, metalPricePerGram: Decimal.Value | null, rounding: "CENTIME" | "DIRHAM" | "TEN_DIRHAMS", tx: Tx | typeof db = db): Promise<PricingBreakdown> {
  const margin = await resolveMargin(p, tx);
  return calculatePrice({
    metalCode: p.metal.code,
    metalPricePerGram: metalPricePerGram === null ? null : metalPricePerGram.toString(),
    pricingWeight: p.pricingWeight.toString(),
    middlemanPerGram: p.middlemanPerGram.toString(),
    otherCharges: p.otherCharges.toString(),
    stones: p.stones.map((s) => ({ quantity: s.quantity, unitValue: s.unitValue.toString() })),
    categoryId: p.categoryId,
    margin,
    priceOverride: p.priceOverride ? p.priceOverride.toString() : null,
    rounding,
  });
}

async function metalPriceMap(boutiqueId: string, tx: Tx | typeof db) {
  const prices = await tx.boutiqueMetalPrice.findMany({ where: { boutiqueId } });
  return new Map(prices.map((p) => [p.metalId, p.pricePerGram]));
}

/**
 * Recalculate and persist the price of the given products (same boutique).
 * Records PriceHistory for every change. Returns the number of changed prices.
 */
export async function repriceProducts(
  tx: Tx,
  boutiqueId: string,
  productIds: string[] | "all",
  opts: { reason: string; actorId?: string; metalPriceUpdateId?: string; overrideMetalPrice?: { metalId: string; price: Decimal.Value } },
) {
  const boutique = await tx.boutique.findUniqueOrThrow({ where: { id: boutiqueId } });
  const prices = await metalPriceMap(boutiqueId, tx);
  if (opts.overrideMetalPrice) prices.set(opts.overrideMetalPrice.metalId, new Decimal(opts.overrideMetalPrice.price.toString()) as never);
  const products = await tx.product.findMany({
    where: { boutiqueId, ...(productIds === "all" ? {} : { id: { in: productIds } }) },
    include: pricingInclude,
  });
  let changed = 0;
  const failures: { productId: string; code: string }[] = [];
  for (const p of products) {
    let b: PricingBreakdown;
    try {
      b = await priceProduct(p, prices.get(p.metalId) ?? null, boutique.priceRounding, tx);
    } catch (e) {
      if (e instanceof PricingError || e instanceof AppError) {
        failures.push({ productId: p.id, code: e instanceof PricingError ? e.code : e.code });
        continue;
      }
      throw e;
    }
    const prev = p.finalPrice.toFixed(2);
    await tx.product.update({
      where: { id: p.id },
      data: { finalPrice: b.finalPrice, pricingBreakdown: b as unknown as Prisma.InputJsonValue, priceCalculatedAt: new Date() },
    });
    if (prev !== b.finalPrice) {
      changed++;
      await tx.priceHistory.create({
        data: { boutiqueId, productId: p.id, previousPrice: prev, newPrice: b.finalPrice, reason: opts.reason, actorId: opts.actorId, metalPriceUpdateId: opts.metalPriceUpdateId },
      });
    }
  }
  return { changed, total: products.length, failures };
}

/** Preview a boutique-wide metal price change without writing anything. */
export async function previewMetalPriceUpdate(actor: Actor, boutiqueId: string, metalId: string, newPriceRaw: unknown) {
  const boutique = await assertBoutiqueOwner(actor, boutiqueId);
  const parsed = priceSchema.safeParse(newPriceRaw);
  if (!parsed.success) throw new ValidationError({ price: ["invalid_price"] });
  const products = await db.product.findMany({ where: { boutiqueId, metalId }, include: pricingInclude, orderBy: { createdAt: "desc" } });
  const rows: { id: string; title: string; status: string; oldPrice: string; newPrice: string; overridden: boolean }[] = [];
  for (const p of products) {
    const title = p.translations.find((t) => t.locale === p.sourceLocale)?.title ?? p.translations[0]?.title ?? p.slug;
    if (p.priceOverride) {
      rows.push({ id: p.id, title, status: p.status, oldPrice: p.finalPrice.toFixed(2), newPrice: p.finalPrice.toFixed(2), overridden: true });
      continue;
    }
    const b = await priceProduct(p, parsed.data, boutique.priceRounding);
    rows.push({ id: p.id, title, status: p.status, oldPrice: p.finalPrice.toFixed(2), newPrice: b.finalPrice, overridden: false });
  }
  return {
    affected: rows.filter((r) => !r.overridden).length,
    skipped: rows.filter((r) => r.overridden).length,
    rows,
  };
}

/**
 * ONE-CLICK BOUTIQUE-WIDE METAL PRICE UPDATE.
 * Atomic: the boutique row is locked, the price is saved, every applicable
 * product is repriced, and history + audit are written in ONE transaction.
 * Only this boutique's products are touched. Orders keep their agreed prices
 * because OrderItem.unitPrice is a snapshot.
 */
export async function updateMetalPrice(actor: Actor, boutiqueId: string, metalId: string, newPriceRaw: unknown, ip?: string) {
  const parsed = priceSchema.safeParse(newPriceRaw);
  if (!parsed.success) throw new ValidationError({ price: ["invalid_price"] });
  const newPrice = parsed.data;
  const metal = await db.metal.findUnique({ where: { id: metalId } });
  if (!metal || !metal.isActive) throw new NotFoundError("metal_not_found");

  return db.$transaction(
    async (tx) => {
      await assertBoutiqueOwner(actor, boutiqueId, tx);
      // Serialize concurrent price updates for this boutique.
      await tx.$queryRaw`SELECT id FROM "Boutique" WHERE id = ${boutiqueId} FOR UPDATE`;
      const existing = await tx.boutiqueMetalPrice.findUnique({ where: { boutiqueId_metalId: { boutiqueId, metalId } } });
      await tx.boutiqueMetalPrice.upsert({
        where: { boutiqueId_metalId: { boutiqueId, metalId } },
        create: { boutiqueId, metalId, pricePerGram: newPrice },
        update: { pricePerGram: newPrice },
      });
      const all = await tx.product.findMany({ where: { boutiqueId, metalId }, select: { id: true, priceOverride: true } });
      const applicable = all.filter((p) => !p.priceOverride).map((p) => p.id);
      const update = await tx.metalPriceUpdate.create({
        data: { boutiqueId, metalId, previousPrice: existing?.pricePerGram ?? null, newPrice, affectedCount: applicable.length, skippedOverride: all.length - applicable.length, actorId: actor.id },
      });
      const result = await repriceProducts(tx, boutiqueId, applicable, { reason: "METAL_PRICE_UPDATE", actorId: actor.id, metalPriceUpdateId: update.id });
      await audit(
        {
          actorId: actor.id, action: "pricing.metal_price_update", entityType: "Boutique", entityId: boutiqueId, ip,
          metadata: { metal: metal.code, previous: existing?.pricePerGram?.toFixed(2) ?? null, next: newPrice, affected: applicable.length, changed: result.changed, failures: result.failures.length },
        },
        tx,
      );
      return { updateId: update.id, affected: applicable.length, changed: result.changed, skipped: all.length - applicable.length };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

const ruleInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(80),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  config: marginConfigSchema,
});

/** Create or update a pricing rule, then reprice every product that depends on it. */
export async function savePricingRule(actor: Actor, boutiqueId: string, input: unknown) {
  const r = ruleInputSchema.safeParse(input);
  if (!r.success) {
    const fe: Record<string, string[]> = {};
    for (const i of r.error.issues) (fe[i.path.join(".") || "config"] ??= []).push(i.message);
    throw new ValidationError(fe);
  }
  const data = r.data;
  return db.$transaction(async (tx) => {
    await assertBoutiqueOwner(actor, boutiqueId, tx);
    if (data.id) {
      const existing = await tx.pricingRule.findUnique({ where: { id: data.id } });
      if (!existing || existing.boutiqueId !== boutiqueId) throw new ForbiddenError();
    }
    if (data.isDefault) await tx.pricingRule.updateMany({ where: { boutiqueId }, data: { isDefault: false } });
    const payload = { name: data.name, method: data.config.method, config: data.config as unknown as Prisma.InputJsonValue, isDefault: data.isDefault, isActive: data.isActive };
    const rule = data.id
      ? await tx.pricingRule.update({ where: { id: data.id }, data: payload })
      : await tx.pricingRule.create({ data: { ...payload, boutiqueId } });
    const affected = await tx.product.findMany({
      where: { boutiqueId, marginSource: "RULE", OR: [{ pricingRuleId: rule.id }, ...(rule.isDefault ? [{ pricingRuleId: null }] : [])] },
      select: { id: true },
    });
    const res = await repriceProducts(tx, boutiqueId, affected.map((a) => a.id), { reason: "RULE_CHANGE", actorId: actor.id });
    await audit({ actorId: actor.id, action: "pricing.rule_saved", entityType: "PricingRule", entityId: rule.id, metadata: { method: rule.method, repriced: res.changed } }, tx);
    return { rule, repriced: res.changed };
  }, { timeout: 60_000 });
}

export async function deletePricingRule(actor: Actor, boutiqueId: string, ruleId: string) {
  return db.$transaction(async (tx) => {
    await assertBoutiqueOwner(actor, boutiqueId, tx);
    const rule = await tx.pricingRule.findUnique({ where: { id: ruleId } });
    if (!rule || rule.boutiqueId !== boutiqueId) throw new ForbiddenError();
    const using = await tx.product.findMany({ where: { pricingRuleId: ruleId }, select: { id: true } });
    await tx.pricingRule.delete({ where: { id: ruleId } });
    await repriceProducts(tx, boutiqueId, using.map((u) => u.id), { reason: "RULE_CHANGE", actorId: actor.id });
    await audit({ actorId: actor.id, action: "pricing.rule_deleted", entityType: "PricingRule", entityId: ruleId }, tx);
  });
}
