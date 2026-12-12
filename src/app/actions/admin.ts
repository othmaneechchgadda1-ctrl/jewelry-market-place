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
