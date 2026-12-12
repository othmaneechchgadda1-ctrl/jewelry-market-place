"use server";
import { revalidatePath } from "next/cache";
import { run, type ActionResult } from "@/lib/action";
import { getCurrentUser } from "@/server/auth/session";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { clientIp } from "@/server/security/request";
import { reviewDocument, decideBoutique } from "@/server/services/boutiques";

/** Every admin action re-checks the ADMIN role on the server. */
async function admin(): Promise<Actor> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("unauthenticated", 401);
  const a: Actor = { id: u.id, role: u.role, status: u.status };
  assertRole(a, "ADMIN");
  return a;
}
const refresh = () => revalidatePath("/", "layout");

export async function reviewDocumentAction(documentId: string, status: "ACCEPTED" | "REJECTED", _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    await reviewDocument(await admin(), documentId, status, String(fd.get("notes") ?? ""));
    refresh();
  });
}

export async function decideBoutiqueAction(boutiqueId: string, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const action = String(fd.get("decision") ?? "");
    await decideBoutique(await admin(), boutiqueId, action as never, String(fd.get("reason") ?? ""), await clientIp());
    refresh();
  });
}

export async function moderateReviewAction(reviewId: string, status: "PUBLISHED" | "HIDDEN", _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const { moderateReview } = await import("@/server/services/reviews");
    await moderateReview(await admin(), reviewId, status, String(fd.get("note") ?? ""));
    refresh();
  });
}

// ───────── Management actions (each re-checks ADMIN inside the service) ─────────
import * as A from "@/server/services/admin";
import { moderateProduct } from "@/server/services/products";
import { formObject } from "@/lib/action";

type R = Promise<ActionResult>;
const done = <T,>(fn: (a: Actor) => Promise<T>): R => run(async () => { await fn(await admin()); refresh(); });

export async function moderateProductAction(productId: string, action: "APPROVE" | "REJECT" | "REMOVE" | "RESTORE", _p: ActionResult | null, fd: FormData): R {
  return done((a) => moderateProduct(a, productId, action, String(fd.get("note") ?? "")));
}
export async function resolveReportAction(reportId: string, status: "DISMISSED" | "ACTIONED", _p: ActionResult | null, fd: FormData): R {
  return done((a) => A.resolveReport(a, reportId, status, String(fd.get("resolution") ?? "")));
}
export async function userStatusAction(userId: string, status: "ACTIVE" | "SUSPENDED", _p: ActionResult | null, _fd: FormData): R {
  return done((a) => A.setUserStatus(a, userId, status));
}
export async function userAdminAction(userId: string, makeAdmin: boolean, _p: ActionResult | null, _fd: FormData): R {
  return done((a) => A.setUserAdmin(a, userId, makeAdmin));
}
export async function saveCategoryAction(id: string | null, _p: ActionResult | null, fd: FormData): R {
  const f = formObject(fd);
  const img = fd.get("image");
  return done((a) => A.saveCategory(a, id, { ...f, isActive: f.isActive === "on" }, img instanceof File ? img : null));
}
export async function createMetalAction(_p: ActionResult | null, fd: FormData): R {
  const f = formObject(fd);
  return done((a) => A.createMetal(a, { ...f, isGold: f.isGold === "on" }));
}
export async function toggleMetalAction(id: string, _p: ActionResult | null, _fd: FormData): R { return done((a) => A.toggleMetal(a, id)); }
export async function createStoneAction(_p: ActionResult | null, fd: FormData): R { return done((a) => A.createStoneType(a, formObject(fd))); }
export async function toggleStoneAction(id: string, _p: ActionResult | null, _fd: FormData): R { return done((a) => A.toggleStoneType(a, id)); }
export async function saveCommissionRuleAction(_p: ActionResult | null, fd: FormData): R {
  const f = formObject(fd);
  return done((a) => A.saveCommissionRule(a, { name: f.name ?? "", rate: f.rate ?? "", boutiqueId: f.boutiqueId, categoryId: f.categoryId }));
}
export async function toggleCommissionRuleAction(id: string, _p: ActionResult | null, _fd: FormData): R { return done((a) => A.toggleCommissionRule(a, id)); }
export async function savePlatformSettingsAction(_p: ActionResult | null, fd: FormData): R {
  const f = formObject(fd);
  return done((a) => A.savePlatformSettings(a, { ...f, requireProductReview: f.requireProductReview === "on" }));
}
export async function addFeaturedAction(type: "PRODUCT" | "BOUTIQUE", _p: ActionResult | null, fd: FormData): R {
  return done((a) => A.addFeatured(a, type, String(fd.get("slug") ?? "")));
}
export async function removeFeaturedAction(id: string, _p: ActionResult | null, _fd: FormData): R { return done((a) => A.removeFeatured(a, id)); }
export async function createBannerAction(_p: ActionResult | null, fd: FormData): R {
  const img = fd.get("image");
  return done((a) => A.createBanner(a, formObject(fd), img instanceof File ? img : null));
}
export async function toggleBannerAction(id: string, _p: ActionResult | null, _fd: FormData): R { return done((a) => A.toggleBanner(a, id)); }
export async function deleteBannerAction(id: string, _p: ActionResult | null, _fd: FormData): R { return done((a) => A.deleteBanner(a, id)); }
export async function resolveDataRequestAction(id: string, status: "COMPLETED" | "REJECTED", _p: ActionResult | null, fd: FormData): R {
  return done((a) => A.resolveDataRequest(a, id, status, String(fd.get("note") ?? "")));
}
