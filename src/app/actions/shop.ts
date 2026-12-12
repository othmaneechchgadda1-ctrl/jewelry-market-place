"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { run, formObject, type ActionResult } from "@/lib/action";
import { getCurrentUser } from "@/server/auth/session";
import { addToCart, setCartQuantity, removeFromCart, acknowledgeCartPrices } from "@/server/services/cart";
import { placeOrder, buyerRequest, openDispute, replyDispute } from "@/server/services/orders";
import { reportProduct } from "@/server/services/products";
import { createReview } from "@/server/services/reviews";
import { refreshBoutiqueCounters } from "@/server/services/boutiques";
import { rateLimit } from "@/server/security/rate-limit";
import { clientIp } from "@/server/security/request";
import { AppError } from "@/server/errors";
import { notify } from "@/server/notifications";
import { href, type Locale } from "@/i18n/config";

async function needUser() {
  const u = await getCurrentUser();
  if (!u) throw new AppError("unauthenticated", 401);
  return u;
}

export async function addToCartAction(productId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    if (!(await rateLimit(`cart:${await clientIp()}`, 60, 60))) throw new AppError("rate_limited", 429);
    const u = await getCurrentUser();
    await addToCart(u?.id ?? null, productId, Number(fd.get("quantity") ?? 1));
    revalidatePath("/", "layout");
  }, "added");
}

export async function updateCartAction(productId: string, fd: FormData) {
  const u = await getCurrentUser();
  await setCartQuantity(u?.id ?? null, productId, Number(fd.get("quantity") ?? 1));
  revalidatePath("/", "layout");
}
export async function removeCartAction(productId: string) {
  const u = await getCurrentUser();
  await removeFromCart(u?.id ?? null, productId);
  revalidatePath("/", "layout");
}
export async function acknowledgePricesAction() {
  const u = await getCurrentUser();
  await acknowledgeCartPrices(u?.id ?? null);
  revalidatePath("/", "layout");
}

export async function placeOrderAction(locale: Locale, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  let orderId = "";
  const res = await run(async () => {
    const u = await needUser();
    if (!(await rateLimit(`checkout:${u.id}`, 10, 600))) throw new AppError("rate_limited", 429);
    const f = formObject(fd);
    const order = await placeOrder({ id: u.id, role: u.role, status: u.status }, { ...f, acceptTerms: f.acceptTerms === "on", saveAddress: f.saveAddress === "on" }, locale);
    orderId = order.id;
  });
  if (res.ok) redirect(href(locale, `/checkout/success?order=${orderId}`));
  return res;
}

export async function toggleFavoriteAction(productId: string) {
  const u = await needUser();
  const existing = await db.favorite.findUnique({ where: { userId_productId: { userId: u.id, productId } } });
  if (existing) await db.favorite.delete({ where: { userId_productId: { userId: u.id, productId } } });
  else {
    const p = await db.product.findFirst({ where: { id: productId, status: "PUBLISHED" } });
    if (p) await db.favorite.create({ data: { userId: u.id, productId } });
  }
  revalidatePath("/", "layout");
}

export async function toggleFollowAction(boutiqueId: string) {
  const u = await needUser();
  const existing = await db.boutiqueFollower.findUnique({ where: { userId_boutiqueId: { userId: u.id, boutiqueId } } });
  if (existing) await db.boutiqueFollower.delete({ where: { userId_boutiqueId: { userId: u.id, boutiqueId } } });
  else if (await db.boutique.findFirst({ where: { id: boutiqueId, status: "APPROVED" } })) await db.boutiqueFollower.create({ data: { userId: u.id, boutiqueId } });
  await refreshBoutiqueCounters(boutiqueId);
  revalidatePath("/", "layout");
}

export async function contactSellerAction(boutiqueId: string, productId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const u = await needUser();
    if (!(await rateLimit(`msg:${u.id}`, 20, 3600))) throw new AppError("rate_limited", 429);
    const subject = String(fd.get("subject") ?? "").trim().slice(0, 150);
    const body = String(fd.get("body") ?? "").trim().slice(0, 3000);
    if (subject.length < 2 || body.length < 2) throw new AppError("validation");
    const b = await db.boutique.findFirst({ where: { id: boutiqueId, status: "APPROVED" } });
    if (!b) throw new AppError("not_found");
    if (b.ownerId === u.id) throw new AppError("forbidden");
    const conv = await db.conversation.create({ data: { buyerId: u.id, boutiqueId, productId, subject, messages: { create: { senderId: u.id, body } } } });
    await notify(b.ownerId, "NEW_MESSAGE", { subject }, `/fr/seller/messages/${conv.id}`);
  }, "sent");
}

export async function replyMessageAction(conversationId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const u = await needUser();
    if (!(await rateLimit(`msg:${u.id}`, 60, 3600))) throw new AppError("rate_limited", 429);
    const conv = await db.conversation.findUnique({ where: { id: conversationId }, include: { boutique: true } });
    if (!conv) throw new AppError("not_found");
    const isBuyer = conv.buyerId === u.id, isSeller = conv.boutique.ownerId === u.id;
    if (!isBuyer && !isSeller) throw new AppError("forbidden");
    const body = String(fd.get("body") ?? "").trim().slice(0, 3000);
    if (!body) throw new AppError("validation");
    await db.message.create({ data: { conversationId, senderId: u.id, body } });
    await db.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    await notify(isBuyer ? conv.boutique.ownerId : conv.buyerId, "NEW_MESSAGE", { subject: conv.subject }, isBuyer ? `/fr/seller/messages/${conv.id}` : `/fr/account/messages/${conv.id}`);
    revalidatePath("/", "layout");
  });
}

export async function reportProductAction(productId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    if (!(await rateLimit(`report:${await clientIp()}`, 5, 3600))) throw new AppError("rate_limited", 429);
    const u = await getCurrentUser();
    await reportProduct(u ? { id: u.id, role: u.role } : null, productId, String(fd.get("reason") ?? ""));
  }, "reported");
}

export async function buyerRequestAction(sellerOrderId: string, type: "CANCELLATION" | "RETURN", _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const u = await needUser();
    await buyerRequest({ id: u.id, role: u.role }, sellerOrderId, type, String(fd.get("reason") ?? ""));
    revalidatePath("/", "layout");
  });
}

export async function openDisputeAction(orderId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const u = await needUser();
    if (!(await rateLimit(`dispute:${u.id}`, 5, 3600))) throw new AppError("rate_limited", 429);
    await openDispute({ id: u.id, role: u.role }, orderId, String(fd.get("subject") ?? ""), String(fd.get("message") ?? ""), String(fd.get("sellerOrderId") ?? "") || undefined);
    revalidatePath("/", "layout");
  });
}

export async function replyDisputeAction(disputeId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const u = await needUser();
    const status = String(fd.get("status") ?? "") as "IN_REVIEW" | "RESOLVED" | "CLOSED" | "";
    await replyDispute({ id: u.id, role: u.role }, disputeId, String(fd.get("body") ?? ""), status || undefined, String(fd.get("resolution") ?? ""));
    revalidatePath("/", "layout");
  });
}

export async function createReviewAction(orderItemId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const u = await needUser();
    const photos = fd.getAll("photos").filter((f): f is File => f instanceof File);
    await createReview({ id: u.id, role: u.role }, { orderItemId, rating: fd.get("rating"), comment: fd.get("comment") }, photos);
    revalidatePath("/", "layout");
  }, "thanks");
}
