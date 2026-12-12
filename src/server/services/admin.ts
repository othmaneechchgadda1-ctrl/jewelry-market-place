import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { parseOrThrow } from "@/server/services/auth";
import { audit } from "@/server/audit";
import { setSetting } from "@/server/settings";
import { slugify } from "@/lib/slug";
import { storePublicImage } from "@/server/storage/uploads";
import { refreshBoutiqueCounters } from "@/server/services/boutiques";
import { recomputeBoutiqueRating } from "@/server/services/reviews";

const percent = z.string().trim().regex(/^\d{1,2}(\.\d{1,2})?$|^100$/, "invalid_percent");

// ───────── Users ─────────

export async function setUserStatus(actor: Actor, userId: string, status: "ACTIVE" | "SUSPENDED") {
  assertRole(actor, "ADMIN");
  if (userId === actor.id) throw new AppError("cannot_modify_self");
  const u = await db.user.update({ where: { id: userId }, data: { status } });
  if (status === "SUSPENDED") await db.session.deleteMany({ where: { userId } });
  await audit({ actorId: actor.id, action: `admin.user_${status.toLowerCase()}`, entityType: "User", entityId: u.id });
}

export async function setUserAdmin(actor: Actor, userId: string, makeAdmin: boolean) {
  assertRole(actor, "ADMIN");
  if (userId === actor.id) throw new AppError("cannot_modify_self");
  const u = await db.user.findUnique({ where: { id: userId }, include: { boutique: { select: { id: true } } } });
  if (!u) throw new NotFoundError();
  const role = makeAdmin ? "ADMIN" : u.boutique ? "SELLER" : "BUYER";
  await db.user.update({ where: { id: userId }, data: { role } });
  await db.session.deleteMany({ where: { userId } }); // role change → re-authenticate
  await audit({ actorId: actor.id, action: makeAdmin ? "admin.grant_admin" : "admin.revoke_admin", entityType: "User", entityId: userId });
}

// ───────── Reports ─────────

export async function resolveReport(actor: Actor, reportId: string, status: "DISMISSED" | "ACTIONED", resolution?: string) {
  assertRole(actor, "ADMIN");
  await db.productReport.update({ where: { id: reportId }, data: { status, resolution: resolution?.trim().slice(0, 1000) || null } });
  await audit({ actorId: actor.id, action: `moderation.report_${status.toLowerCase()}`, entityType: "ProductReport", entityId: reportId });
}

// ───────── Categories ─────────

/** Platform rule: no men's jewelry category. Rejected by name/slug in any language. */
const MENS_PATTERN = /\b(men|mens|men's|man|homme|hommes|masculin)\b|رجال|رجالي/i;

const categorySchema = z.object({
  parentId: z.string().optional().or(z.literal("").transform(() => undefined)),
  nameFr: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().min(2).max(60),
  nameAr: z.string().trim().min(2).max(60),
  slugFr: z.string().trim().max(80).optional().default(""),
  position: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

export async function saveCategory(actor: Actor, id: string | null, input: unknown, image?: File | null) {
  assertRole(actor, "ADMIN");
  const d = parseOrThrow(categorySchema, input);
  if ([d.nameFr, d.nameEn, d.nameAr, d.slugFr].some((v) => MENS_PATTERN.test(v))) throw new ValidationError({ nameEn: ["mens_category_forbidden"] });
  if (d.parentId && d.parentId === id) throw new ValidationError({ parentId: ["invalid"] });
  const enSlug = slugify(d.nameEn);
  const frSlug = slugify(d.slugFr || d.nameFr);
  const arSlug = enSlug; // Arabic URLs use the canonical slug
  const imageKey = image && image.size > 0 ? (await storePublicImage(image, "categories", 4 * 1024 * 1024)).key : undefined;
  const translations = [
    { locale: "fr" as const, name: d.nameFr, slug: frSlug },
    { locale: "en" as const, name: d.nameEn, slug: enSlug },
    { locale: "ar" as const, name: d.nameAr, slug: arSlug },
  ];
  try {
    const cat = await db.$transaction(async (tx) => {
      const c = id
        ? await tx.category.update({ where: { id }, data: { parentId: d.parentId ?? null, position: d.position, isActive: d.isActive, ...(imageKey ? { imageKey } : {}) } })
        : await tx.category.create({ data: { slug: enSlug, parentId: d.parentId ?? null, position: d.position, isActive: d.isActive, imageKey } });
      for (const t of translations) {
        await tx.categoryTranslation.upsert({ where: { categoryId_locale: { categoryId: c.id, locale: t.locale } }, create: { categoryId: c.id, ...t }, update: { name: t.name, slug: t.slug } });
      }
      return c;
    });
    await audit({ actorId: actor.id, action: id ? "admin.category_updated" : "admin.category_created", entityType: "Category", entityId: cat.id });
    return cat;
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new ValidationError({ slugFr: ["slug_taken"] });
    throw e;
  }
}

// ───────── Metals & stones ─────────

const metalSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,30}$/),
  purity: z.string().trim().max(20).optional().default(""),
  isGold: z.boolean().default(false),
  nameFr: z.string().trim().min(2).max(60),
  nameEn: z.string().trim().min(2).max(60),
  nameAr: z.string().trim().min(2).max(60),
});

/** Platform policy: 18K is the only gold purity. Any other solid-gold metal is refused. */
export async function createMetal(actor: Actor, input: unknown) {
  assertRole(actor, "ADMIN");
  const d = parseOrThrow(metalSchema, input);
  const looksGold = d.isGold || /GOLD|OR_|^OR\d|\bK\b|\d{2}K/.test(d.code) || /\b(9|10|14|21|22|24)\s?k/i.test(`${d.purity} ${d.nameEn} ${d.nameFr}`);
  if (looksGold && d.code !== "GOLD_18K" && !/PLATED|PLAQUE/.test(d.code)) throw new ValidationError({ code: ["gold_purity_not_allowed"] });
  const m = await db.metal.create({
    data: {
      code: d.code, purity: d.purity || null, isGold: d.isGold && d.code === "GOLD_18K",
      translations: { create: [{ locale: "fr", name: d.nameFr }, { locale: "en", name: d.nameEn }, { locale: "ar", name: d.nameAr }] },
    },
  });
  await audit({ actorId: actor.id, action: "admin.metal_created", entityType: "Metal", entityId: m.id, metadata: { code: d.code } });
}

export async function toggleMetal(actor: Actor, id: string) {
  assertRole(actor, "ADMIN");
  const m = await db.metal.findUniqueOrThrow({ where: { id } });
  // Gold purities other than 18K can never be re-enabled.
  if (!m.isActive && m.isGold && m.code !== "GOLD_18K") throw new AppError("gold_purity_not_allowed");
  await db.metal.update({ where: { id }, data: { isActive: !m.isActive } });
  await audit({ actorId: actor.id, action: "admin.metal_toggled", entityType: "Metal", entityId: id, metadata: { active: !m.isActive } });
}

const stoneSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,30}$/),
  nameFr: z.string().trim().min(2).max(60), nameEn: z.string().trim().min(2).max(60), nameAr: z.string().trim().min(2).max(60),
});
export async function createStoneType(actor: Actor, input: unknown) {
  assertRole(actor, "ADMIN");
  const d = parseOrThrow(stoneSchema, input);
  await db.stoneType.create({ data: { code: d.code, translations: { create: [{ locale: "fr", name: d.nameFr }, { locale: "en", name: d.nameEn }, { locale: "ar", name: d.nameAr }] } } });
  await audit({ actorId: actor.id, action: "admin.stone_created", entityType: "StoneType", metadata: { code: d.code } });
}
export async function toggleStoneType(actor: Actor, id: string) {
  assertRole(actor, "ADMIN");
  const s = await db.stoneType.findUniqueOrThrow({ where: { id } });
  await db.stoneType.update({ where: { id }, data: { isActive: !s.isActive } });
}

// ───────── Commissions ─────────

export async function saveCommissionRule(actor: Actor, input: { name: string; rate: string; boutiqueId?: string; categoryId?: string }) {
  assertRole(actor, "ADMIN");
  const rate = percent.safeParse(input.rate);
  if (!rate.success) throw new ValidationError({ rate: ["invalid_percent"] });
  if (!input.name.trim()) throw new ValidationError({ name: ["required"] });
  const r = await db.commissionRule.create({ data: { name: input.name.trim().slice(0, 80), ratePercent: rate.data, boutiqueId: input.boutiqueId || null, categoryId: input.categoryId || null } });
  await audit({ actorId: actor.id, action: "admin.commission_rule_created", entityType: "CommissionRule", entityId: r.id, metadata: { rate: rate.data } });
}
export async function toggleCommissionRule(actor: Actor, id: string) {
  assertRole(actor, "ADMIN");
  const r = await db.commissionRule.findUniqueOrThrow({ where: { id } });
  await db.commissionRule.update({ where: { id }, data: { isActive: !r.isActive } });
  await audit({ actorId: actor.id, action: "admin.commission_rule_toggled", entityType: "CommissionRule", entityId: id });
}

// ───────── Platform settings ─────────

const settingsSchema = z.object({
  marketplaceWeight: z.coerce.number().int().min(0).max(100),
  googleWeight: z.coerce.number().int().min(0).max(100),
  defaultCommissionPercent: percent,
  orderExpiryHours: z.coerce.number().int().min(1).max(720),
  vatPercent: percent,
  requireProductReview: z.boolean(),
}).refine((v) => v.marketplaceWeight + v.googleWeight === 100, { path: ["googleWeight"], message: "weights_must_sum_100" });

export async function savePlatformSettings(actor: Actor, input: unknown) {
  assertRole(actor, "ADMIN");
  const d = parseOrThrow(settingsSchema, input);
  await setSetting("ratingWeights", { marketplace: d.marketplaceWeight, google: d.googleWeight });
  await setSetting("defaultCommissionPercent", d.defaultCommissionPercent);
  await setSetting("orderExpiryHours", d.orderExpiryHours);
  await setSetting("vatPercent", d.vatPercent);
  await setSetting("requireProductReview", d.requireProductReview);
  await audit({ actorId: actor.id, action: "admin.settings_updated", entityType: "PlatformSetting", metadata: d });
  // Rating weights changed → recompute every cached combined rating.
  const boutiques = await db.boutique.findMany({ select: { id: true } });
  for (const b of boutiques) await recomputeBoutiqueRating(b.id);
}

// ───────── Featured content & banners ─────────

/** Paid (sponsored) placements stay disabled until billing exists; editorial picks only. */
export async function addFeatured(actor: Actor, type: "PRODUCT" | "BOUTIQUE", slug: string) {
  assertRole(actor, "ADMIN");
  const s = slug.trim();
  if (type === "PRODUCT") {
    const p = await db.product.findFirst({ where: { slug: s, status: "PUBLISHED" } });
    if (!p) throw new AppError("item_not_found");
    await db.featuredPlacement.create({ data: { type, productId: p.id, position: await db.featuredPlacement.count({ where: { type } }) } });
  } else {
    const b = await db.boutique.findFirst({ where: { slug: s, status: "APPROVED" } });
    if (!b) throw new AppError("item_not_found");
    await db.featuredPlacement.create({ data: { type, boutiqueId: b.id, position: await db.featuredPlacement.count({ where: { type } }) } });
  }
  await audit({ actorId: actor.id, action: "admin.featured_added", entityType: "FeaturedPlacement", metadata: { type, slug: s } });
}
export async function removeFeatured(actor: Actor, id: string) {
  assertRole(actor, "ADMIN");
  await db.featuredPlacement.delete({ where: { id } });
  await audit({ actorId: actor.id, action: "admin.featured_removed", entityType: "FeaturedPlacement", entityId: id });
}

const bannerSchema = z.object({
  titleFr: z.string().trim().min(2).max(120), titleEn: z.string().trim().min(2).max(120), titleAr: z.string().trim().min(2).max(120),
  subtitleFr: z.string().trim().max(240).optional().default(""), subtitleEn: z.string().trim().max(240).optional().default(""), subtitleAr: z.string().trim().max(240).optional().default(""),
  link: z.string().trim().max(300).regex(/^\/[\w\-/?=&%.]*$/, "internal_link_only").optional().or(z.literal("").transform(() => undefined)),
  position: z.coerce.number().int().min(0).max(99).default(0),
});
export async function createBanner(actor: Actor, input: unknown, image?: File | null) {
  assertRole(actor, "ADMIN");
  const d = parseOrThrow(bannerSchema, input);
  const imageKey = image && image.size > 0 ? (await storePublicImage(image, "banners", 6 * 1024 * 1024)).key : null;
  const b = await db.homepageBanner.create({
    data: {
      imageKey, link: d.link ?? null, position: d.position,
      content: { fr: { title: d.titleFr, subtitle: d.subtitleFr }, en: { title: d.titleEn, subtitle: d.subtitleEn }, ar: { title: d.titleAr, subtitle: d.subtitleAr } },
    },
  });
  await audit({ actorId: actor.id, action: "admin.banner_created", entityType: "HomepageBanner", entityId: b.id });
}
export async function toggleBanner(actor: Actor, id: string) {
  assertRole(actor, "ADMIN");
  const b = await db.homepageBanner.findUniqueOrThrow({ where: { id } });
  await db.homepageBanner.update({ where: { id }, data: { isActive: !b.isActive } });
}
export async function deleteBanner(actor: Actor, id: string) {
  assertRole(actor, "ADMIN");
  await db.homepageBanner.delete({ where: { id } });
  await audit({ actorId: actor.id, action: "admin.banner_deleted", entityType: "HomepageBanner", entityId: id });
}

// ───────── Data requests ─────────

export async function resolveDataRequest(actor: Actor, id: string, status: "COMPLETED" | "REJECTED", note?: string) {
  assertRole(actor, "ADMIN");
  await db.dataRequest.update({ where: { id }, data: { status, note: note?.trim().slice(0, 1000) || undefined, resolvedAt: new Date() } });
  await audit({ actorId: actor.id, action: `privacy.request_${status.toLowerCase()}`, entityType: "DataRequest", entityId: id });
}

export { refreshBoutiqueCounters };
