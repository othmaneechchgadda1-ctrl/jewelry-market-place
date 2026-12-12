import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { Actor } from "@/server/auth/permissions";
import { storage } from "@/server/storage";
import { createProduct, publishProduct } from "@/server/services/products";
import { updateMetalPrice } from "@/server/services/pricing";

/**
 * Integration tests run against a SEPARATE database. They refuse to run unless
 * DATABASE_URL (or TEST_DATABASE_URL) points at a database whose name contains
 * "test", because every suite truncates all tables.
 */
export function assertTestDatabase() {
  const url = process.env.DATABASE_URL ?? "";
  const name = url.split("/").pop()?.split("?")[0] ?? "";
  if (!/test/i.test(name)) throw new Error(`Refusing to run integration tests on database "${name}". Set TEST_DATABASE_URL to a database whose name contains "test".`);
}

export async function resetDatabase() {
  assertTestDatabase();
  const rows = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

const uid = () => randomBytes(4).toString("hex");

export async function makeUser(role: "BUYER" | "SELLER" | "ADMIN", name = role.toLowerCase()): Promise<Actor> {
  const u = await db.user.create({ data: { name, email: `${name}-${uid()}@test.invalid`, passwordHash: "x", role, status: "ACTIVE" } });
  return { id: u.id, role: u.role, status: u.status };
}

export async function baseCatalog() {
  const gold = await db.metal.create({ data: { code: "GOLD_18K", isGold: true, purity: "18K", translations: { create: [{ locale: "fr", name: "Or 18 carats" }, { locale: "en", name: "18K gold" }, { locale: "ar", name: "ذهب 18" }] } } });
  const silver = await db.metal.create({ data: { code: "SILVER_925", purity: "925", translations: { create: [{ locale: "fr", name: "Argent 925" }, { locale: "en", name: "Silver 925" }, { locale: "ar", name: "فضة 925" }] } } });
  const category = await db.category.create({ data: { slug: "rings", translations: { create: [{ locale: "fr", name: "Bagues", slug: "bagues" }, { locale: "en", name: "Rings", slug: "rings" }, { locale: "ar", name: "خواتم", slug: "rings" }] } } });
  return { gold, silver, category };
}

export async function makeBoutique(owner: Actor, status: "DRAFT" | "PENDING_VERIFICATION" | "APPROVED" = "APPROVED", goldPrice = "700") {
  const name = `Boutique ${uid()}`;
  const b = await db.boutique.create({
    data: { ownerId: owner.id, name, slug: name.toLowerCase().replace(/\s+/g, "-"), city: "Casablanca", address: "1 rue du Test", phone: "+212600000000", status, deliveryFee: "30", codEnabled: true, verifiedAt: status === "APPROVED" ? new Date() : null },
  });
  const gold = await db.metal.findUniqueOrThrow({ where: { code: "GOLD_18K" } });
  await db.boutiqueMetalPrice.create({ data: { boutiqueId: b.id, metalId: gold.id, pricePerGram: goldPrice } });
  return b;
}

/** Create a gold product through the real service (pricing engine included) and publish it. */
export async function makeGoldProduct(owner: Actor, boutiqueId: string, opts: { weight?: string; middleman?: string; margin?: string; qty?: number; publish?: boolean } = {}) {
  const { gold, category } = { gold: await db.metal.findUniqueOrThrow({ where: { code: "GOLD_18K" } }), category: await db.category.findFirstOrThrow() };
  const key = `products/${boutiqueId}/${uid()}.webp`;
  const p = await createProduct(owner, {
    sourceLocale: "fr",
    translations: { fr: { title: `Bague test ${uid()}`, description: "Bague en or 18 carats pour les tests." } },
    categoryId: category.id, metalId: gold.id,
    totalWeight: opts.weight ?? "4", pricingWeight: opts.weight ?? "4", middlemanPerGram: opts.middleman ?? "20", otherCharges: "0",
    marginSource: "CUSTOM", marginConfig: { method: "FIXED_PER_GRAM", amountPerGram: opts.margin ?? "50" },
    stones: [], images: [{ key }], mainImageIndex: 0, quantityAvailable: opts.qty ?? 3,
  });
  if (opts.publish !== false) await publishProduct(owner, p.id);
  return db.product.findUniqueOrThrow({ where: { id: p.id } });
}

export async function setGoldPrice(owner: Actor, boutiqueId: string, price: string) {
  const gold = await db.metal.findUniqueOrThrow({ where: { code: "GOLD_18K" } });
  return updateMetalPrice(owner, boutiqueId, gold.id, price);
}

export async function addLicence(boutiqueId: string, status: "PENDING" | "ACCEPTED" | "REJECTED" = "PENDING") {
  const key = `documents/${boutiqueId}/${uid()}.pdf`;
  await storage().put(key, Buffer.from("%PDF-1.4 test licence"), "application/pdf", "private");
  return db.verificationDocument.create({ data: { boutiqueId, type: "STORE_LICENCE", storageKey: key, originalName: "licence.pdf", mimeType: "application/pdf", sizeBytes: 20, sha256: uid(), status } });
}

export const checkoutInput = (expectedTotal: string) => ({
  fullName: "Acheteur Test", phone: "+212611111111", email: "buyer@test.invalid", line1: "12 avenue des Tests", city: "Rabat",
  expectedTotal, acceptTerms: true,
});

/** Expect a promise to reject with an error whose code/message matches. */
export async function rejectsWith(p: Promise<unknown>, code: string | RegExp) {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; message?: string; name?: string };
    const hay = `${err.code ?? ""} ${err.message ?? ""} ${err.name ?? ""}`;
    if (typeof code === "string" ? hay.includes(code) : code.test(hay)) return err;
    throw new Error(`Expected error matching ${code}, got: ${hay}`);
  }
  throw new Error(`Expected rejection matching ${code}, but it resolved`);
}
