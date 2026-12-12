"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { run, formObject, type ActionResult } from "@/lib/action";
import { getCurrentUser } from "@/server/auth/session";
import type { Actor } from "@/server/auth/permissions";
import { AppError, ValidationError } from "@/server/errors";
import { rateLimit } from "@/server/security/rate-limit";
import { clientIp } from "@/server/security/request";
import { saveBoutiqueProfile, uploadVerificationDocument, deleteVerificationDocument, submitForVerification, saveBoutiqueSettings } from "@/server/services/boutiques";
import { previewMetalPriceUpdate, updateMetalPrice, savePricingRule, deletePricingRule } from "@/server/services/pricing";
import {
  createProduct, updateProduct, publishProduct, setProductStatusBySeller, adjustInventory, computePriceForInput, productBaseSchema,
} from "@/server/services/products";
import { marginConfigSchema } from "@/server/pricing/schemas";
import { storePublicImage } from "@/server/storage/uploads";
import { mediaUrl } from "@/server/storage";
import { respondToReview, setGooglePlaceId, syncGoogleRating } from "@/server/services/reviews";
import { transitionSellerOrder, resolveBuyerRequest } from "@/server/services/orders";
import { href, type Locale } from "@/i18n/config";
import type { DocumentType } from "@/generated/prisma/client";

async function actor(): Promise<Actor> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("unauthenticated", 401);
  return { id: u.id, role: u.role, status: u.status };
}

/** Resolve the caller's own boutique — the boutique id is never taken from the client. */
async function sellerBoutique(a: Actor) {
  if (a.role !== "SELLER") throw new AppError("insufficient_role", 403);
  const b = await db.boutique.findUnique({ where: { ownerId: a.id } });
  if (!b) throw new AppError("boutique_missing", 404);
  return b;
}

const revalidateSeller = () => revalidatePath("/[locale]/seller", "layout");

// ─────────────── Registration & verification ───────────────

export async function saveBoutiqueProfileAction(locale: Locale, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let created = false;
  const res = await run(async () => {
    const a = await actor();
    if (!(await rateLimit(`boutique-profile:${a.id}`, 20, 3600))) throw new AppError("rate_limited", 429);
    created = !(await db.boutique.findUnique({ where: { ownerId: a.id }, select: { id: true } }));
    const logo = fd.get("logo");
    await saveBoutiqueProfile(a, formObject(fd), logo instanceof File ? logo : null);
    revalidatePath("/", "layout");
  }, "saved");
  // A buyer just became a seller: move on to the documents step.
  if (res.ok && created) redirect(href(locale, "/sell?step=documents"));
  return res;
}

export async function uploadDocumentAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    if (!(await rateLimit(`doc-upload:${a.id}`, 30, 3600))) throw new AppError("rate_limited", 429);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ValidationError({ file: ["required"] });
    await uploadVerificationDocument(a, String(fd.get("type")) as DocumentType, file);
    revalidatePath("/", "layout");
  });
}

export async function deleteDocumentAction(documentId: string) {
  const a = await actor();
  await deleteVerificationDocument(a, documentId);
  revalidatePath("/", "layout");
}

export async function submitVerificationAction(_p: ActionResult | null, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await submitForVerification(await actor());
    revalidatePath("/", "layout");
  });
}

// ─────────────── Metal prices ───────────────

export async function previewMetalPriceAction(metalId: string, price: string): Promise<ActionResult<Awaited<ReturnType<typeof previewMetalPriceUpdate>>>> {
  return run(async () => {
    const a = await actor();
    const b = await sellerBoutique(a);
    return previewMetalPriceUpdate(a, b.id, metalId, price);
  });
}

export async function updateMetalPriceAction(metalId: string, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    if (!(await rateLimit(`metal-price:${a.id}`, 30, 3600))) throw new AppError("rate_limited", 429);
    const b = await sellerBoutique(a);
    const r = await updateMetalPrice(a, b.id, metalId, String(fd.get("price") ?? ""), await clientIp());
    revalidatePath("/", "layout");
    return { ok: true, data: { count: r.changed, affected: r.affected, skipped: r.skipped } };
  });
}

// ─────────────── Pricing rules ───────────────

export async function savePricingRuleAction(payload: unknown): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    const b = await sellerBoutique(a);
    const r = await savePricingRule(a, b.id, payload);
    revalidateSeller();
    return { ok: true, data: { count: r.repriced, id: r.rule.id } };
  });
}

export async function deletePricingRuleAction(ruleId: string) {
  const a = await actor();
  const b = await sellerBoutique(a);
  await deletePricingRule(a, b.id, ruleId);
  revalidateSeller();
}

// ─────────────── Products ───────────────

/** Upload one product photo; stored under products/{boutiqueId}/ so the product form can only reference its own images. */
export async function uploadProductImageAction(fd: FormData): Promise<ActionResult<{ key: string; url: string; width: number; height: number }>> {
  return run(async () => {
    const a = await actor();
    if (!(await rateLimit(`img-upload:${a.id}`, 120, 3600))) throw new AppError("rate_limited", 429);
    const b = await sellerBoutique(a);
    const file = fd.get("file");
    if (!(file instanceof File)) throw new AppError("file_missing");
    const img = await storePublicImage(file, `products/${b.id}`);
    return { key: img.key, url: mediaUrl(img.key) ?? "", width: img.width, height: img.height };
  });
}

/** Live, authoritative price preview for the product form (uses the boutique's own metal price and rules). */
export async function previewProductPriceAction(payload: unknown): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    const b = await sellerBoutique(a);
    // Titles and descriptions are not needed for a price preview, so only the base fields are validated here.
    const r = productBaseSchema.safeParse(payload);
    if (!r.success) {
      const fe: Record<string, string[]> = {};
      for (const i of r.error.issues) (fe[String(i.path[0] ?? "_")] ??= []).push(i.message);
      throw new ValidationError(fe);
    }
    const input = r.data;
    if (Number(input.pricingWeight) > Number(input.totalWeight)) throw new ValidationError({ pricingWeight: ["pricing_weight_exceeds_total"] });
    if (input.marginSource === "CUSTOM") {
      const m = marginConfigSchema.safeParse(input.marginConfig);
      if (!m.success) throw new ValidationError({ marginConfig: m.error.issues.map((i) => i.message) });
    }
    const breakdown = await computePriceForInput(b.id, input);
    return { breakdown };
  });
}

export async function saveProductAction(locale: Locale, productId: string | null, payload: unknown, publish: boolean): Promise<ActionResult> {
  let id = productId;
  const res = await run(async () => {
    const a = await actor();
    if (!(await rateLimit(`product-save:${a.id}`, 120, 3600))) throw new AppError("rate_limited", 429);
    if (id) await updateProduct(a, id, payload);
    else id = (await createProduct(a, payload)).id;
    if (publish) await publishProduct(a, id);
    revalidatePath("/", "layout");
  });
  if (res.ok && !productId && id) redirect(href(locale, `/seller/products/${id}?saved=${publish ? "published" : "draft"}`));
  return res;
}

export async function productStatusAction(productId: string, action: "PUBLISH" | "DRAFT" | "ARCHIVED", _p: ActionResult | null, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    if (action === "PUBLISH") await publishProduct(a, productId);
    else await setProductStatusBySeller(a, productId, action);
    revalidatePath("/", "layout");
  });
}

export async function adjustInventoryAction(productId: string, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    await adjustInventory(a, productId, Number(fd.get("delta")), String(fd.get("reason") ?? ""));
    revalidateSeller();
  });
}

// ─────────────── Settings ───────────────

export async function saveSettingsAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    const f = formObject(fd);
    await saveBoutiqueSettings(a, { ...f, codEnabled: f.codEnabled === "on" });
    revalidatePath("/", "layout");
  });
}

export async function saveGooglePlaceAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    await setGooglePlaceId(a, String(fd.get("placeId") ?? ""));
    revalidatePath("/", "layout");
  });
}

export async function syncGoogleAction(_p: ActionResult | null, _fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    if (!(await rateLimit(`google-sync:${a.id}`, 5, 3600))) throw new AppError("rate_limited", 429);
    const b = await sellerBoutique(a);
    await syncGoogleRating(b.id);
    revalidatePath("/", "layout");
  });
}

// ─────────────── Orders & reviews ───────────────

export async function sellerOrderAction(sellerOrderId: string, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    const f = formObject(fd);
    await transitionSellerOrder(a, sellerOrderId, f.action as never, f);
    revalidateSeller();
  });
}

export async function resolveRequestAction(requestId: string, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    await resolveBuyerRequest(a, requestId, fd.get("decision") === "APPROVE", String(fd.get("response") ?? ""));
    revalidateSeller();
  });
}

export async function respondReviewAction(reviewId: string, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await actor();
    await respondToReview(a, reviewId, String(fd.get("response") ?? ""));
    revalidateSeller();
  });
}
