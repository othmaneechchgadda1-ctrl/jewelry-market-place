import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { parseOrThrow, phoneSchema } from "@/server/services/auth";
import { audit } from "@/server/audit";
import { notify, notifyAdmins } from "@/server/notifications";
import { storePrivateDocument, storePublicImage } from "@/server/storage/uploads";
import { storage } from "@/server/storage";
import { slugify } from "@/lib/slug";
import type { BoutiqueStatus, DocumentType, VerificationDecision } from "@/generated/prisma/client";

export const boutiqueSchema = z.object({
  name: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(250),
  city: z.string().trim().min(2).max(60),
  phone: phoneSchema,
  email: z.string().trim().email().max(200).optional().or(z.literal("").transform(() => undefined)),
  description: z.string().trim().max(3000).optional().default(""),
  legalName: z.string().trim().max(150).optional().default(""),
  businessRegistration: z.string().trim().max(100).optional().default(""),
  taxIdentifier: z.string().trim().max(60).optional().default(""),
});

const EDITABLE_BY_SELLER: BoutiqueStatus[] = ["DRAFT", "INFO_REQUESTED", "REJECTED", "PENDING_VERIFICATION", "APPROVED"];
export const LICENCE_TYPES: DocumentType[] = ["STORE_LICENCE", "BUSINESS_AUTHORIZATION"];

export async function getOwnBoutique(actor: Actor) {
  return db.boutique.findUnique({ where: { ownerId: actor.id } });
}

async function uniqueSlug(name: string, excludeId?: string) {
  const base = slugify(name) || "boutique";
  let slug = base;
  for (let i = 2; ; i++) {
    const clash = await db.boutique.findFirst({ where: { slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { id: true } });
    if (!clash) return slug;
    slug = `${base}-${i}`;
  }
}

/** Step 2 of seller registration: create or update the boutique profile. A buyer account becomes a seller account. */
export async function saveBoutiqueProfile(actor: Actor, input: unknown, logo?: File | null) {
  if (actor.role !== "SELLER" && actor.role !== "BUYER") throw new ForbiddenError();
  const data = parseOrThrow(boutiqueSchema, input);
  let boutique = await getOwnBoutique(actor);
  if (boutique && !EDITABLE_BY_SELLER.includes(boutique.status)) throw new ForbiddenError("boutique_locked");
  let logoKey: string | undefined;
  if (logo && logo.size > 0) logoKey = (await storePublicImage(logo, "logos", 2 * 1024 * 1024)).key;

  if (!boutique) {
    if (actor.role === "BUYER") await db.user.update({ where: { id: actor.id }, data: { role: "SELLER" } });
    boutique = await db.boutique.create({
      data: { ...data, ownerId: actor.id, slug: await uniqueSlug(data.name), logoKey, status: "DRAFT" },
    });
    await audit({ actorId: actor.id, action: "boutique.created", entityType: "Boutique", entityId: boutique.id });
  } else {
    // Name changes after approval keep the slug stable (URLs, SEO).
    boutique = await db.boutique.update({ where: { id: boutique.id }, data: { ...data, ...(logoKey ? { logoKey } : {}) } });
    await audit({ actorId: actor.id, action: "boutique.updated", entityType: "Boutique", entityId: boutique.id });
  }
  return boutique;
}

export async function uploadVerificationDocument(actor: Actor, type: DocumentType, file: File) {
  assertRole(actor, "SELLER");
  const boutique = await getOwnBoutique(actor);
  if (!boutique) throw new NotFoundError("boutique_missing");
  if (!["DRAFT", "INFO_REQUESTED", "REJECTED", "PENDING_VERIFICATION", "APPROVED"].includes(boutique.status)) throw new ForbiddenError("boutique_locked");
  if (!["STORE_LICENCE", "BUSINESS_AUTHORIZATION", "IDENTITY_DOCUMENT", "TRADE_REGISTER", "OTHER"].includes(type)) throw new AppError("invalid_document_type");
  const count = await db.verificationDocument.count({ where: { boutiqueId: boutique.id } });
  if (count >= 20) throw new AppError("too_many_documents");
  const stored = await storePrivateDocument(file, `verification/${boutique.id}`);
  const doc = await db.verificationDocument.create({
    data: {
      boutiqueId: boutique.id, type, storageKey: stored.key, mimeType: stored.mime, sizeBytes: stored.size, sha256: stored.sha256,
      originalName: (file.name || "document").replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120),
    },
  });
  await audit({ actorId: actor.id, action: "verification.document_uploaded", entityType: "VerificationDocument", entityId: doc.id, metadata: { type } });
  return doc;
}

export async function deleteVerificationDocument(actor: Actor, documentId: string) {
  assertRole(actor, "SELLER");
  const doc = await db.verificationDocument.findUnique({ where: { id: documentId }, include: { boutique: true } });
  if (!doc || doc.boutique.ownerId !== actor.id) throw new ForbiddenError();
  if (doc.status === "ACCEPTED") throw new ForbiddenError("document_locked");
  await db.verificationDocument.delete({ where: { id: doc.id } });
  await storage().delete(doc.storageKey, "private");
  await audit({ actorId: actor.id, action: "verification.document_deleted", entityType: "VerificationDocument", entityId: doc.id });
}

/** Step 4: submit the application. Requires a licence/authorization AND an identity document. */
export async function submitForVerification(actor: Actor) {
  assertRole(actor, "SELLER");
  const boutique = await db.boutique.findUnique({ where: { ownerId: actor.id }, include: { documents: true } });
  if (!boutique) throw new NotFoundError("boutique_missing");
  if (!["DRAFT", "INFO_REQUESTED", "REJECTED"].includes(boutique.status)) throw new AppError("invalid_transition");
  const usable = boutique.documents.filter((d) => d.status !== "REJECTED");
  if (!usable.some((d) => LICENCE_TYPES.includes(d.type))) throw new AppError("missing_licence");
  if (!usable.some((d) => d.type === "IDENTITY_DOCUMENT")) throw new AppError("missing_identity");
  await db.$transaction(async (tx) => {
    await tx.boutique.update({ where: { id: boutique.id }, data: { status: "PENDING_VERIFICATION", submittedAt: new Date() } });
    await tx.verificationReview.create({ data: { boutiqueId: boutique.id, actorId: actor.id, decision: "SUBMITTED", fromStatus: boutique.status, toStatus: "PENDING_VERIFICATION" } });
    await audit({ actorId: actor.id, action: "verification.submitted", entityType: "Boutique", entityId: boutique.id }, tx);
    await notifyAdmins("NEW_SELLER_APPLICATION", { boutique: boutique.name }, `/fr/admin/verifications/${boutique.id}`, tx);
  });
}

/** Admin: accept / reject an individual document. */
export async function reviewDocument(actor: Actor, documentId: string, status: "ACCEPTED" | "REJECTED", notes?: string) {
  assertRole(actor, "ADMIN");
  const doc = await db.verificationDocument.update({
    where: { id: documentId },
    data: { status, reviewNotes: notes?.slice(0, 1000) || null, reviewedById: actor.id, reviewedAt: new Date() },
  });
  await audit({ actorId: actor.id, action: `verification.document_${status.toLowerCase()}`, entityType: "VerificationDocument", entityId: doc.id, metadata: { notes } });
  return doc;
}

const DECISIONS: Record<string, { to: BoutiqueStatus; from: BoutiqueStatus[]; decision: VerificationDecision; needsReason: boolean }> = {
  APPROVE: { to: "APPROVED", from: ["PENDING_VERIFICATION", "INFO_REQUESTED"], decision: "APPROVED", needsReason: false },
  REJECT: { to: "REJECTED", from: ["PENDING_VERIFICATION", "INFO_REQUESTED"], decision: "REJECTED", needsReason: true },
  REQUEST_INFO: { to: "INFO_REQUESTED", from: ["PENDING_VERIFICATION"], decision: "INFO_REQUESTED", needsReason: true },
  SUSPEND: { to: "SUSPENDED", from: ["APPROVED"], decision: "SUSPENDED", needsReason: true },
  REINSTATE: { to: "APPROVED", from: ["SUSPENDED"], decision: "REINSTATED", needsReason: false },
};

/**
 * Admin decision on a boutique. Records admin id, date, decision, reason and
 * history. Approval requires at least one ACCEPTED licence/authorization document.
 */
export async function decideBoutique(actor: Actor, boutiqueId: string, action: keyof typeof DECISIONS, reasonRaw?: string, ip?: string) {
  assertRole(actor, "ADMIN");
  const rule = DECISIONS[action];
  if (!rule) throw new AppError("invalid_decision");
  const reason = reasonRaw?.trim().slice(0, 2000) || null;
  if (rule.needsReason && !reason) throw new AppError("reason_required");
  return db.$transaction(async (tx) => {
    const b = await tx.boutique.findUnique({ where: { id: boutiqueId }, include: { documents: true } });
    if (!b) throw new NotFoundError();
    if (!rule.from.includes(b.status)) throw new AppError("invalid_transition");
    if (action === "APPROVE") {
      if (!b.documents.some((d) => LICENCE_TYPES.includes(d.type) && d.status === "ACCEPTED")) throw new AppError("licence_not_accepted");
    }
    const updated = await tx.boutique.update({
      where: { id: b.id },
      data: {
        status: rule.to,
        ...(rule.to === "APPROVED" ? { verifiedAt: b.verifiedAt ?? new Date(), suspendedReason: null } : {}),
        ...(action === "SUSPEND" ? { suspendedReason: reason } : {}),
      },
    });
    await tx.verificationReview.create({ data: { boutiqueId: b.id, actorId: actor.id, decision: rule.decision, reason, fromStatus: b.status, toStatus: rule.to } });
    await audit({ actorId: actor.id, action: `verification.${action.toLowerCase()}`, entityType: "Boutique", entityId: b.id, metadata: { reason, from: b.status, to: rule.to }, ip }, tx);
    const type = action === "APPROVE" || action === "REINSTATE" ? "VERIFICATION_APPROVED" : action === "REJECT" ? "VERIFICATION_REJECTED" : action === "REQUEST_INFO" ? "VERIFICATION_INFO_REQUESTED" : "BOUTIQUE_SUSPENDED";
    await notify(b.ownerId, type, { reason: reason ?? "" }, "/fr/seller/verification", tx);
    await refreshBoutiqueCounters(b.id, tx);
    return updated;
  });
}

/** Authorized access to a private verification document: admins, or the boutique owner. */
export async function getDocumentForViewer(actor: Actor | null, documentId: string, ip?: string) {
  if (!actor) throw new ForbiddenError("unauthenticated");
  const doc = await db.verificationDocument.findUnique({ where: { id: documentId }, include: { boutique: { select: { ownerId: true } } } });
  if (!doc) throw new NotFoundError();
  if (actor.role !== "ADMIN" && doc.boutique.ownerId !== actor.id) {
    await audit({ actorId: actor.id, action: "security.document_access_denied", entityType: "VerificationDocument", entityId: doc.id, ip });
    throw new ForbiddenError();
  }
  const data = await storage().get(doc.storageKey, "private");
  if (!data) throw new NotFoundError();
  await audit({ actorId: actor.id, action: "verification.document_viewed", entityType: "VerificationDocument", entityId: doc.id, ip });
  return { doc, data };
}

export async function refreshBoutiqueCounters(boutiqueId: string, tx: typeof db | Parameters<Parameters<typeof db.$transaction>[0]>[0] = db) {
  const [published, followers] = await Promise.all([
    tx.product.count({ where: { boutiqueId, status: "PUBLISHED" } }),
    tx.boutiqueFollower.count({ where: { boutiqueId } }),
  ]);
  await tx.boutique.update({ where: { id: boutiqueId }, data: { publishedProductCount: published, followerCount: followers } });
}

const settingsSchema = z.object({
  deliveryFee: z.string().trim().regex(/^\d{1,5}(\.\d{1,2})?$/),
  freeDeliveryThreshold: z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/).optional().or(z.literal("").transform(() => undefined)),
  codEnabled: z.boolean(),
  priceRounding: z.enum(["CENTIME", "DIRHAM", "TEN_DIRHAMS"]),
});

export async function saveBoutiqueSettings(actor: Actor, input: unknown) {
  assertRole(actor, "SELLER");
  const b = await getOwnBoutique(actor);
  if (!b) throw new NotFoundError();
  const data = parseOrThrow(settingsSchema, input);
  const roundingChanged = data.priceRounding !== b.priceRounding;
  await db.$transaction(async (tx) => {
    await tx.boutique.update({
      where: { id: b.id },
      data: { deliveryFee: data.deliveryFee, freeDeliveryThreshold: data.freeDeliveryThreshold ?? null, codEnabled: data.codEnabled, priceRounding: data.priceRounding },
    });
    if (roundingChanged) {
      const { repriceProducts } = await import("./pricing");
      await repriceProducts(tx, b.id, "all", { reason: "ROUNDING_CHANGE", actorId: actor.id });
    }
    await audit({ actorId: actor.id, action: "boutique.settings_updated", entityType: "Boutique", entityId: b.id, metadata: data }, tx);
  }, { timeout: 60_000 });
}
