import { beforeEach, describe, expect, it } from "vitest";
import { hasTestDb } from "../setup";
import { db } from "@/lib/db";
import { addLicence, baseCatalog, makeBoutique, makeGoldProduct, makeUser, rejectsWith, resetDatabase, setGoldPrice } from "./helpers";
import * as Admin from "@/server/services/admin";
import { decideBoutique, getDocumentForViewer, reviewDocument } from "@/server/services/boutiques";
import { publishProduct, updateProduct } from "@/server/services/products";
import { transitionSellerOrder } from "@/server/services/orders";
import { getPublicProductBySlug } from "@/server/queries/products";

describe.skipIf(!hasTestDb)("security & permissions", () => {
  beforeEach(async () => {
    await resetDatabase();
    await baseCatalog();
  });

  it("refuses admin operations to buyers and sellers", async () => {
    const buyer = await makeUser("BUYER");
    const seller = await makeUser("SELLER");
    const target = await makeUser("BUYER", "target");
    for (const actor of [buyer, seller]) {
      await rejectsWith(Admin.setUserStatus(actor, target.id, "SUSPENDED"), "insufficient_role");
      await rejectsWith(Admin.setUserAdmin(actor, actor.id, true), "insufficient_role");
      await rejectsWith(Admin.savePlatformSettings(actor, { marketplaceWeight: 0, googleWeight: 100, defaultCommissionPercent: "0", orderExpiryHours: 1, vatPercent: "0", requireProductReview: false }), "insufficient_role");
    }
    const b = await makeBoutique(seller, "PENDING_VERIFICATION");
    await rejectsWith(decideBoutique(seller, b.id, "APPROVE"), "insufficient_role");
    expect((await db.user.findUniqueOrThrow({ where: { id: target.id } })).status).toBe("ACTIVE");
  });

  it("refuses suspended accounts even with the right role", async () => {
    const admin = await makeUser("ADMIN");
    const target = await makeUser("BUYER");
    await rejectsWith(Admin.setUserStatus({ ...admin, status: "SUSPENDED" }, target.id, "SUSPENDED"), "account_suspended");
  });

  it("prevents a seller from touching another boutique's products, prices and orders", async () => {
    const ownerA = await makeUser("SELLER", "a");
    const ownerB = await makeUser("SELLER", "b");
    const a = await makeBoutique(ownerA);
    await makeBoutique(ownerB);
    const product = await makeGoldProduct(ownerA, a.id);
    await rejectsWith(updateProduct(ownerB, product.id, {}), /forbidden|not_boutique_owner|not_found/);
    await rejectsWith(publishProduct(ownerB, product.id), /forbidden|not_boutique_owner|not_found/);
    await rejectsWith(setGoldPrice(ownerB, a.id, "1"), /forbidden|not_boutique_owner|not_found/);
    // Seller B cannot act on seller A's order.
    const order = await db.order.create({ data: { number: "T-1", buyerId: (await makeUser("BUYER")).id, subtotal: "1", deliveryTotal: "0", totalAmount: "1", contactName: "x", contactPhone: "x", contactEmail: "x@test.invalid", addressLine1: "x", city: "x" } });
    const so = await db.sellerOrder.create({ data: { orderId: order.id, boutiqueId: a.id, subtotal: "1", deliveryFee: "0", total: "1", commissionRate: "5", expiresAt: new Date(Date.now() + 3600_000) } });
    await rejectsWith(transitionSellerOrder(ownerB, so.id, "ACCEPT"), "not_boutique_owner");
    expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).finalPrice.toString()).toBe(product.finalPrice.toString());
    expect((await db.sellerOrder.findUniqueOrThrow({ where: { id: so.id } })).status).toBe("PENDING");
  });

  it("does not let an unverified seller publish", async () => {
    const owner = await makeUser("SELLER");
    const b = await makeBoutique(owner, "PENDING_VERIFICATION");
    const p = await makeGoldProduct(owner, b.id, { publish: false });
    await rejectsWith(publishProduct(owner, p.id), "boutique_not_approved");
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("DRAFT");
  });

  it("does not approve a boutique until a licence is accepted", async () => {
    const admin = await makeUser("ADMIN");
    const owner = await makeUser("SELLER");
    const b = await makeBoutique(owner, "PENDING_VERIFICATION");
    await rejectsWith(decideBoutique(admin, b.id, "APPROVE"), "licence_not_accepted");
    const doc = await addLicence(b.id);
    await rejectsWith(decideBoutique(admin, b.id, "APPROVE"), "licence_not_accepted");
    await reviewDocument(admin, doc.id, "REJECTED", "illegible");
    await rejectsWith(decideBoutique(admin, b.id, "APPROVE"), "licence_not_accepted");
    await reviewDocument(admin, doc.id, "ACCEPTED");
    await decideBoutique(admin, b.id, "APPROVE");
    const after = await db.boutique.findUniqueOrThrow({ where: { id: b.id } });
    expect(after.status).toBe("APPROVED");
    expect(await db.verificationReview.count({ where: { boutiqueId: b.id, decision: "APPROVED", actorId: admin.id } })).toBe(1);
  });

  it("serves private documents only to admins and the owner, and audits every attempt", async () => {
    const admin = await makeUser("ADMIN");
    const owner = await makeUser("SELLER");
    const other = await makeUser("SELLER", "other");
    const buyer = await makeUser("BUYER");
    const b = await makeBoutique(owner, "PENDING_VERIFICATION");
    const doc = await addLicence(b.id);
    await rejectsWith(getDocumentForViewer(null, doc.id), "unauthenticated");
    await rejectsWith(getDocumentForViewer(other, doc.id), "forbidden");
    await rejectsWith(getDocumentForViewer(buyer, doc.id), "forbidden");
    expect((await getDocumentForViewer(owner, doc.id)).data.toString()).toContain("PDF");
    expect((await getDocumentForViewer(admin, doc.id)).data.toString()).toContain("PDF");
    expect(await db.auditLog.count({ where: { entityId: doc.id, action: "security.document_access_denied" } })).toBe(2);
    expect(await db.auditLog.count({ where: { entityId: doc.id, action: "verification.document_viewed" } })).toBe(2);
  });

  it("never exposes private pricing in the public product payload", async () => {
    const owner = await makeUser("SELLER");
    const b = await makeBoutique(owner);
    const p = await makeGoldProduct(owner, b.id);
    const pub = await getPublicProductBySlug(p.slug, "fr");
    expect(pub).not.toBeNull();
    const json = JSON.stringify(pub);
    for (const secret of ["pricingBreakdown", "middlemanPerGram", "marginConfig", "marginMethod", "pricePerGram", "pricingWeight", "otherCharges", "unitValue", "metalValue"]) {
      expect(json, secret).not.toContain(secret);
    }
    expect(json).toContain(p.finalPrice.toFixed(2));
  });

  it("refuses non-18K gold metals at the platform level", async () => {
    const admin = await makeUser("ADMIN");
    await rejectsWith(Admin.createMetal(admin, { code: "GOLD_22K", purity: "22K", isGold: true, nameFr: "Or 22", nameEn: "Gold 22", nameAr: "ذهب 22" }), "validation");
    await rejectsWith(Admin.createMetal(admin, { code: "OR_14", purity: "14K", nameFr: "Or 14 carats", nameEn: "14K gold", nameAr: "ذهب 14" }), "validation");
    await Admin.createMetal(admin, { code: "GOLD_PLATED_SILVER", nameFr: "Vermeil", nameEn: "Vermeil", nameAr: "فضة مطلية" });
    expect(await db.metal.count({ where: { code: { in: ["GOLD_22K", "OR_14"] } } })).toBe(0);
  });

  it("refuses men's categories", async () => {
    const admin = await makeUser("ADMIN");
    await rejectsWith(Admin.saveCategory(admin, null, { nameFr: "Bagues homme", nameEn: "Men's rings", nameAr: "خواتم رجالية", isActive: true }), /validation|mens/);
  });
});
