import "server-only";
import Decimal from "decimal.js";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { assertRole, type Actor } from "@/server/auth/permissions";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { parseOrThrow, phoneSchema } from "@/server/services/auth";
import { audit } from "@/server/audit";
import { notify, notifyAdmins, type NotificationType } from "@/server/notifications";
import { getSettings } from "@/server/settings";
import { findCart } from "@/server/cart-identity";
import type { FulfillmentStatus, OrderStatus, Prisma, Locale } from "@/generated/prisma/client";

export const checkoutSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().email().max(200),
  line1: z.string().trim().min(5).max(250),
  line2: z.string().trim().max(250).optional().default(""),
  city: z.string().trim().min(2).max(60),
  postalCode: z.string().trim().max(10).optional().default(""),
  instructions: z.string().trim().max(500).optional().default(""),
  expectedTotal: z.string().trim().regex(/^\d+(\.\d{1,2})?$/),
  acceptTerms: z.literal(true, { message: "required" }),
  saveAddress: z.boolean().default(false),
});

function orderNumber() {
  const d = new Date();
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  const rand = randomBytes(4).toString("base64url").replace(/[-_]/g, "X").toUpperCase().slice(0, 6);
  return `DH-${ymd}-${rand}`;
}

async function commissionRate(tx: Tx, boutiqueId: string, categoryIds: string[]) {
  const rules = await tx.commissionRule.findMany({ where: { isActive: true, OR: [{ boutiqueId }, { categoryId: { in: categoryIds } }, { boutiqueId: null, categoryId: null }] } });
  const byBoutique = rules.find((r) => r.boutiqueId === boutiqueId);
  if (byBoutique) return byBoutique.ratePercent.toString();
  const byCat = rules.find((r) => r.categoryId && categoryIds.includes(r.categoryId));
  if (byCat) return byCat.ratePercent.toString();
  const global = rules.find((r) => !r.boutiqueId && !r.categoryId);
  if (global) return global.ratePercent.toString();
  return (await getSettings()).defaultCommissionPercent;
}

/**
 * CHECKOUT — cash on delivery.
 * In ONE transaction: lock products, revalidate availability and CURRENT prices,
 * refuse if anything changed since the buyer last confirmed (never charge a
 * different amount silently), create the order + one fulfilment record per
 * boutique, snapshot agreed prices, reserve inventory, clear the cart.
 */
export async function placeOrder(actor: Actor, raw: unknown, locale: Locale) {
  assertRole(actor, "BUYER", "SELLER", "ADMIN");
  const input = parseOrThrow(checkoutSchema, raw);
  const cart = await findCart(actor.id);
  if (!cart) throw new AppError("cart_empty");
  const settings = await getSettings();

  const result = await db.$transaction(async (tx) => {
    const items = await tx.cartItem.findMany({ where: { cartId: cart.id }, orderBy: { productId: "asc" } });
    if (!items.length) throw new AppError("cart_empty");
    // Lock rows in a stable order to avoid deadlocks.
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ANY(${items.map((i) => i.productId)}::text[]) ORDER BY id FOR UPDATE`;
    const products = await tx.product.findMany({
      where: { id: { in: items.map((i) => i.productId) } },
      include: { boutique: true, translations: true, metal: { include: { translations: true } }, images: { orderBy: { position: "asc" } } },
    });
    const pMap = new Map(products.map((p) => [p.id, p]));

    const changes: { productId: string; old: string; now: string }[] = [];
    const byBoutique = new Map<string, { boutique: (typeof products)[number]["boutique"]; lines: { item: (typeof items)[number]; product: (typeof products)[number] }[] }>();
    for (const it of items) {
      const p = pMap.get(it.productId);
      const title = p?.translations.find((t) => t.locale === locale)?.title ?? p?.translations[0]?.title ?? "";
      if (!p || p.status !== "PUBLISHED" || p.boutique.status !== "APPROVED") throw new AppError("out_of_stock", 409, { product: title, count: 0 });
      if (!p.boutique.codEnabled) throw new AppError("cod_unavailable", 409, { boutique: p.boutique.name });
      if (p.quantityAvailable - p.quantityReserved < it.quantity) throw new AppError("out_of_stock", 409, { product: title, count: p.quantityAvailable - p.quantityReserved });
      if (p.finalPrice.toFixed(2) !== it.priceAtAdd.toFixed(2)) changes.push({ productId: p.id, old: it.priceAtAdd.toFixed(2), now: p.finalPrice.toFixed(2) });
      const g = byBoutique.get(p.boutiqueId) ?? { boutique: p.boutique, lines: [] };
      g.lines.push({ item: it, product: p });
      byBoutique.set(p.boutiqueId, g);
    }
    if (changes.length) throw new AppError("price_changed", 409, { changes });

    let subtotal = new Decimal(0), deliveryTotal = new Decimal(0);
    const plan = [...byBoutique.values()].map((g) => {
      const sub = g.lines.reduce((s, l) => s.plus(new Decimal(l.product.finalPrice.toString()).mul(l.item.quantity)), new Decimal(0));
      const free = g.boutique.freeDeliveryThreshold && sub.gte(g.boutique.freeDeliveryThreshold.toString());
      const del = free ? new Decimal(0) : new Decimal(g.boutique.deliveryFee.toString());
      subtotal = subtotal.plus(sub);
      deliveryTotal = deliveryTotal.plus(del);
      return { ...g, sub, del };
    });
    const total = subtotal.plus(deliveryTotal);
    if (total.toFixed(2) !== new Decimal(input.expectedTotal).toFixed(2)) throw new AppError("price_changed", 409, { changes: [] });

    const expiresAt = new Date(Date.now() + settings.orderExpiryHours * 3600_000);
    const order = await tx.order.create({
      data: {
        number: orderNumber(), buyerId: actor.id, status: "PENDING", paymentStatus: "PENDING", paymentMethod: "CASH_ON_DELIVERY",
        subtotal: subtotal.toFixed(2), deliveryTotal: deliveryTotal.toFixed(2), totalAmount: total.toFixed(2), locale,
        contactName: input.fullName, contactPhone: input.phone, contactEmail: input.email, addressLine1: input.line1, addressLine2: input.line2 || null,
        city: input.city, postalCode: input.postalCode || null, instructions: input.instructions || null,
      },
    });
    for (const g of plan) {
      const rate = await commissionRate(tx, g.boutique.id, g.lines.map((l) => l.product.categoryId));
      const so = await tx.sellerOrder.create({
        data: { orderId: order.id, boutiqueId: g.boutique.id, status: "PENDING", subtotal: g.sub.toFixed(2), deliveryFee: g.del.toFixed(2), total: g.sub.plus(g.del).toFixed(2), commissionRate: rate, expiresAt },
      });
      await tx.payment.create({ data: { orderId: order.id, sellerOrderId: so.id, method: "CASH_ON_DELIVERY", status: "PENDING", amount: g.sub.plus(g.del).toFixed(2), provider: "cod" } });
      await tx.orderStatusHistory.create({ data: { sellerOrderId: so.id, fromStatus: null, toStatus: "PENDING", actorId: actor.id } });
      for (const { item, product: p } of g.lines) {
        const title = p.translations.find((t) => t.locale === locale)?.title ?? p.translations[0]?.title ?? p.slug;
        const oi = await tx.orderItem.create({
          data: {
            orderId: order.id, sellerOrderId: so.id, productId: p.id, boutiqueId: p.boutiqueId, quantity: item.quantity,
            unitPrice: p.finalPrice, lineTotal: new Decimal(p.finalPrice.toString()).mul(item.quantity).toFixed(2),
            titleSnapshot: title, metalSnapshot: p.metal.translations.find((t) => t.locale === locale)?.name ?? p.metal.code,
            weightSnapshot: p.totalWeight, imageSnapshot: (p.images.find((i) => i.isMain) ?? p.images[0])?.storageKey ?? null,
            pricingSnapshot: (p.pricingBreakdown ?? undefined) as Prisma.InputJsonValue | undefined,
          },
        });
        const sellable = p.quantityAvailable - p.quantityReserved - item.quantity;
        await tx.product.update({ where: { id: p.id }, data: { quantityReserved: { increment: item.quantity }, stockStatus: sellable > 0 ? "IN_STOCK" : "OUT_OF_STOCK" } });
        await tx.inventoryReservation.create({ data: { productId: p.id, orderItemId: oi.id, quantity: item.quantity, expiresAt } });
        await tx.inventoryAdjustment.create({ data: { productId: p.id, type: "RESERVE", delta: 0, reservedDelta: item.quantity, reason: `order ${order.number}`, actorId: actor.id } });
        await tx.analyticsEvent.create({ data: { type: "PURCHASE", productId: p.id, boutiqueId: p.boutiqueId, userId: actor.id, metadata: { orderId: order.id, quantity: item.quantity } } });
      }
      await notify(g.boutique.ownerId, "NEW_ORDER", { number: order.number }, `/seller/orders/${so.id}`, tx);
    }
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    if (input.saveAddress) {
      const exists = await tx.address.findFirst({ where: { userId: actor.id, line1: input.line1, city: input.city } });
      if (!exists) await tx.address.create({ data: { userId: actor.id, fullName: input.fullName, phone: input.phone, line1: input.line1, line2: input.line2 || null, city: input.city, postalCode: input.postalCode || null, instructions: input.instructions || null, isDefault: (await tx.address.count({ where: { userId: actor.id } })) === 0 } });
    }
    await notify(actor.id, "ORDER_CONFIRMED", { number: order.number }, `/${locale}/account/orders/${order.id}`, tx);
    await audit({ actorId: actor.id, action: "order.placed", entityType: "Order", entityId: order.id, metadata: { total: total.toFixed(2), boutiques: plan.length } }, tx);
    return order;
  }, { timeout: 60_000, maxWait: 10_000 });
  return result;
}

// ───────────────────────── Fulfilment state machine ─────────────────────────

type SellerAction = "ACCEPT" | "REJECT" | "PREPARE" | "SHIP" | "DELIVER" | "CANCEL" | "RETURN" | "REFUND";
const TRANSITIONS: Record<SellerAction, { from: FulfillmentStatus[]; to: FulfillmentStatus; notif: NotificationType }> = {
  ACCEPT: { from: ["PENDING"], to: "ACCEPTED", notif: "ORDER_ACCEPTED" },
  REJECT: { from: ["PENDING"], to: "CANCELLED", notif: "ORDER_REJECTED" },
  PREPARE: { from: ["ACCEPTED"], to: "PREPARING", notif: "ORDER_PREPARING" },
  SHIP: { from: ["ACCEPTED", "PREPARING"], to: "SHIPPED", notif: "ORDER_SHIPPED" },
  DELIVER: { from: ["SHIPPED"], to: "DELIVERED", notif: "ORDER_DELIVERED" },
  CANCEL: { from: ["ACCEPTED", "PREPARING"], to: "CANCELLED", notif: "ORDER_CANCELLED" },
  RETURN: { from: ["SHIPPED", "DELIVERED"], to: "RETURNED", notif: "ORDER_RETURNED" },
  REFUND: { from: ["RETURNED"], to: "REFUNDED", notif: "ORDER_REFUNDED" },
};

export function canTransition(from: FulfillmentStatus, action: SellerAction) {
  return TRANSITIONS[action].from.includes(from);
}

async function releaseReservations(tx: Tx, sellerOrderId: string, reason: string, actorId?: string) {
  const items = await tx.orderItem.findMany({ where: { sellerOrderId }, include: { reservation: true } });
  for (const it of items) {
    if (!it.productId || !it.reservation || it.reservation.status !== "ACTIVE") continue;
    const p = await tx.product.update({ where: { id: it.productId }, data: { quantityReserved: { decrement: it.quantity } } });
    await tx.product.update({ where: { id: p.id }, data: { stockStatus: p.quantityAvailable - p.quantityReserved > 0 ? "IN_STOCK" : "OUT_OF_STOCK" } });
    await tx.inventoryReservation.update({ where: { id: it.reservation.id }, data: { status: "RELEASED" } });
    await tx.inventoryAdjustment.create({ data: { productId: it.productId, type: "RELEASE", delta: 0, reservedDelta: -it.quantity, reason, actorId } });
  }
}

async function consumeReservations(tx: Tx, sellerOrderId: string, actorId: string) {
  const items = await tx.orderItem.findMany({ where: { sellerOrderId }, include: { reservation: true, boutique: true } });
  for (const it of items) {
    if (!it.productId || !it.reservation || it.reservation.status !== "ACTIVE") continue;
    const p = await tx.product.update({
      where: { id: it.productId },
      data: { quantityAvailable: { decrement: it.quantity }, quantityReserved: { decrement: it.quantity }, quantitySold: { increment: it.quantity }, salesCount: { increment: it.quantity } },
    });
    await tx.product.update({ where: { id: p.id }, data: { stockStatus: p.quantityAvailable - p.quantityReserved > 0 ? "IN_STOCK" : "OUT_OF_STOCK" } });
    await tx.inventoryReservation.update({ where: { id: it.reservation.id }, data: { status: "CONSUMED" } });
    await tx.inventoryAdjustment.create({ data: { productId: it.productId, type: "SALE", delta: -it.quantity, reservedDelta: -it.quantity, reason: "order accepted", actorId } });
    await tx.boutique.update({ where: { id: it.boutiqueId }, data: { salesCount: { increment: it.quantity } } });
    if (p.quantityAvailable - p.quantityReserved <= p.lowStockThreshold) {
      await notify(it.boutique.ownerId, "LOW_STOCK", { product: it.titleSnapshot, count: p.quantityAvailable - p.quantityReserved }, `/seller/inventory`, tx);
    }
  }
}

async function restock(tx: Tx, sellerOrderId: string, reason: string, actorId?: string) {
  const items = await tx.orderItem.findMany({ where: { sellerOrderId }, include: { reservation: true } });
  for (const it of items) {
    if (!it.productId || it.reservation?.status !== "CONSUMED") continue;
    const p = await tx.product.update({ where: { id: it.productId }, data: { quantityAvailable: { increment: it.quantity }, quantitySold: { decrement: it.quantity }, salesCount: { decrement: it.quantity } } });
    await tx.product.update({ where: { id: p.id }, data: { stockStatus: p.quantityAvailable - p.quantityReserved > 0 ? "IN_STOCK" : "OUT_OF_STOCK" } });
    await tx.inventoryReservation.update({ where: { id: it.reservation.id }, data: { status: "RELEASED" } });
    await tx.inventoryAdjustment.create({ data: { productId: it.productId, type: "RESTOCK", delta: it.quantity, reason, actorId } });
    await tx.boutique.update({ where: { id: it.boutiqueId }, data: { salesCount: { decrement: it.quantity } } });
  }
}

/** Recompute the buyer-facing order status from its boutique fulfilments. */
async function syncOrderStatus(tx: Tx, orderId: string) {
  const sos = await tx.sellerOrder.findMany({ where: { orderId }, include: { payment: true } });
  const statuses = new Set(sos.map((s) => s.status));
  let status: OrderStatus;
  if (statuses.size === 1) status = [...statuses][0] as OrderStatus;
  else {
    const active = sos.filter((s) => s.status !== "CANCELLED");
    const activeStatuses = new Set(active.map((s) => s.status));
    status = activeStatuses.size === 1 ? ([...activeStatuses][0] as OrderStatus) : "PARTIALLY_FULFILLED";
  }
  const live = sos.filter((s) => s.status !== "CANCELLED");
  const paymentStatus = live.length === 0 ? "CANCELLED" : live.every((s) => s.payment?.status === "PAID" || s.payment?.status === "REFUNDED") ? (live.every((s) => s.payment?.status === "REFUNDED") ? "REFUNDED" : "PAID") : "PENDING";
  await tx.order.update({ where: { id: orderId }, data: { status, paymentStatus } });
}

async function invoiceNumber(tx: Tx) {
  const year = new Date().getUTCFullYear();
  const n = await tx.invoice.count({ where: { number: { startsWith: `F-${year}-` } } });
  return `F-${year}-${String(n + 1).padStart(6, "0")}`;
}

export async function transitionSellerOrder(
  actor: Actor | null,
  sellerOrderId: string,
  action: SellerAction,
  payload: { reason?: string; carrier?: string; trackingNumber?: string; trackingUrl?: string } = {},
  opts: { system?: boolean } = {},
) {
  if (!opts.system) assertRole(actor, "SELLER");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "SellerOrder" WHERE id = ${sellerOrderId} FOR UPDATE`;
    const so = await tx.sellerOrder.findUnique({ where: { id: sellerOrderId }, include: { boutique: true, order: true } });
    if (!so) throw new NotFoundError();
    if (!opts.system && so.boutique.ownerId !== actor!.id) throw new ForbiddenError("not_boutique_owner");
    const rule = TRANSITIONS[action];
    if (!rule.from.includes(so.status)) throw new AppError("invalid_transition");
    if (action === "ACCEPT" && so.boutique.status !== "APPROVED") throw new ForbiddenError("boutique_not_approved");
    const reason = payload.reason?.trim().slice(0, 1000);
    if ((action === "REJECT" || action === "CANCEL") && !reason) throw new AppError("reason_required");
    if (action === "SHIP" && !payload.carrier?.trim()) throw new AppError("validation");
    if (payload.trackingUrl && !/^https:\/\//.test(payload.trackingUrl)) throw new AppError("validation");

    const now = new Date();
    const data: Prisma.SellerOrderUpdateInput = { status: rule.to };
    switch (action) {
      case "ACCEPT":
        await consumeReservations(tx, so.id, actor!.id);
        data.acceptedAt = now;
        break;
      case "REJECT":
        await releaseReservations(tx, so.id, `rejected: ${reason}`, actor?.id);
        data.rejectionReason = reason;
        data.cancelledAt = now;
        await tx.payment.updateMany({ where: { sellerOrderId: so.id }, data: { status: "CANCELLED" } });
        break;
      case "CANCEL":
        await restock(tx, so.id, `cancelled: ${reason}`, actor?.id);
        data.rejectionReason = reason;
        data.cancelledAt = now;
        await tx.payment.updateMany({ where: { sellerOrderId: so.id }, data: { status: "CANCELLED" } });
        break;
      case "SHIP":
        data.shippedAt = now;
        await tx.shipment.upsert({
          where: { sellerOrderId: so.id },
          create: { sellerOrderId: so.id, carrier: payload.carrier!.trim().slice(0, 80), trackingNumber: payload.trackingNumber?.trim().slice(0, 80) || null, trackingUrl: payload.trackingUrl || null, shippedAt: now },
          update: { carrier: payload.carrier!.trim().slice(0, 80), trackingNumber: payload.trackingNumber?.trim().slice(0, 80) || null, trackingUrl: payload.trackingUrl || null, shippedAt: now },
        });
        break;
      case "DELIVER": {
        data.deliveredAt = now;
        await tx.shipment.updateMany({ where: { sellerOrderId: so.id }, data: { deliveredAt: now } });
        await tx.payment.updateMany({ where: { sellerOrderId: so.id }, data: { status: "PAID", paidAt: now } });
        const amount = new Decimal(so.subtotal.toString()).mul(so.commissionRate.toString()).div(100).toDecimalPlaces(2);
        await tx.platformCommission.upsert({
          where: { sellerOrderId: so.id },
          create: { sellerOrderId: so.id, ratePercent: so.commissionRate, baseAmount: so.subtotal, amount: amount.toFixed(2) },
          update: { status: "ACCRUED" },
        });
        const vat = new Decimal((await getSettings()).vatPercent);
        const total = new Decimal(so.total.toString());
        const taxAmount = total.minus(total.div(vat.div(100).plus(1))).toDecimalPlaces(2); // prices are VAT-inclusive
        const existingInvoice = await tx.invoice.findUnique({ where: { sellerOrderId: so.id } });
        if (!existingInvoice) await tx.invoice.create({ data: { sellerOrderId: so.id, number: await invoiceNumber(tx), subtotal: total.minus(taxAmount).toFixed(2), taxRate: vat.toFixed(2), taxAmount: taxAmount.toFixed(2), total: total.toFixed(2) } });
        break;
      }
      case "RETURN":
        await restock(tx, so.id, "returned", actor?.id);
        await tx.platformCommission.updateMany({ where: { sellerOrderId: so.id }, data: { status: "REVERSED" } });
        break;
      case "REFUND":
        await tx.payment.updateMany({ where: { sellerOrderId: so.id }, data: { status: "REFUNDED" } });
        break;
    }
    await tx.sellerOrder.update({ where: { id: so.id }, data });
    await tx.orderStatusHistory.create({ data: { sellerOrderId: so.id, fromStatus: so.status, toStatus: rule.to, actorId: actor?.id ?? null, note: reason ?? payload.trackingNumber ?? null } });
    await syncOrderStatus(tx, so.orderId);
    await notify(so.order.buyerId, rule.notif, { number: so.order.number, boutique: so.boutique.name }, `/${so.order.locale}/account/orders/${so.orderId}`, tx);
    await audit({ actorId: actor?.id ?? null, action: `order.${action.toLowerCase()}`, entityType: "SellerOrder", entityId: so.id, metadata: { from: so.status, to: rule.to, reason: reason ?? null, system: !!opts.system } }, tx);
    return rule.to;
  }, { timeout: 30_000 });
}

/** Background job: auto-cancel PENDING boutique orders past their acceptance deadline and release stock. */
export async function expirePendingOrders(now = new Date()) {
  const due = await db.sellerOrder.findMany({ where: { status: "PENDING", expiresAt: { lt: now } }, select: { id: true } });
  let n = 0;
  for (const so of due) {
    try {
      await db.$transaction(async (tx) => {
        const fresh = await tx.sellerOrder.findUnique({ where: { id: so.id }, include: { order: true, boutique: true } });
        if (!fresh || fresh.status !== "PENDING") return;
        await releaseReservations(tx, so.id, "expired");
        await tx.sellerOrder.update({ where: { id: so.id }, data: { status: "CANCELLED", cancelledAt: now, rejectionReason: "expired" } });
        await tx.payment.updateMany({ where: { sellerOrderId: so.id }, data: { status: "CANCELLED" } });
        await tx.orderStatusHistory.create({ data: { sellerOrderId: so.id, fromStatus: "PENDING", toStatus: "CANCELLED", note: "expired" } });
        await syncOrderStatus(tx, fresh.orderId);
        await notify(fresh.order.buyerId, "ORDER_CANCELLED", { number: fresh.order.number, boutique: fresh.boutique.name }, `/${fresh.order.locale}/account/orders/${fresh.orderId}`, tx);
        await audit({ action: "order.expired", entityType: "SellerOrder", entityId: so.id }, tx);
      });
      n++;
    } catch (e) {
      console.error("[expirePendingOrders]", so.id, e);
    }
  }
  return n;
}

// ───────────────────────── Buyer requests & disputes ─────────────────────────

export async function buyerRequest(actor: Actor, sellerOrderId: string, type: "CANCELLATION" | "RETURN", reasonRaw: string) {
  assertRole(actor, "BUYER", "SELLER", "ADMIN");
  const reason = reasonRaw.trim().slice(0, 1000);
  if (reason.length < 3) throw new AppError("reason_required");
  const so = await db.sellerOrder.findUnique({ where: { id: sellerOrderId }, include: { order: true, boutique: true, requests: true } });
  if (!so || so.order.buyerId !== actor.id) throw new ForbiddenError();
  if (so.requests.some((r) => r.status === "OPEN")) throw new AppError("request_already_open");
  if (type === "CANCELLATION") {
    if (so.status === "PENDING") {
      // Not yet accepted: cancel immediately and release stock.
      await db.$transaction(async (tx) => {
        await releaseReservations(tx, so.id, "cancelled by buyer", actor.id);
        await tx.sellerOrder.update({ where: { id: so.id }, data: { status: "CANCELLED", cancelledAt: new Date(), rejectionReason: `buyer: ${reason}` } });
        await tx.payment.updateMany({ where: { sellerOrderId: so.id }, data: { status: "CANCELLED" } });
        await tx.orderStatusHistory.create({ data: { sellerOrderId: so.id, fromStatus: "PENDING", toStatus: "CANCELLED", actorId: actor.id, note: reason } });
        await tx.orderRequest.create({ data: { sellerOrderId: so.id, buyerId: actor.id, type, reason, status: "COMPLETED", resolvedAt: new Date() } });
        await syncOrderStatus(tx, so.orderId);
        await notify(so.boutique.ownerId, "ORDER_CANCELLED", { number: so.order.number, boutique: so.boutique.name }, `/seller/orders/${so.id}`, tx);
      });
      return "CANCELLED";
    }
    if (!["ACCEPTED", "PREPARING"].includes(so.status)) throw new AppError("invalid_transition");
  } else {
    if (so.status !== "DELIVERED") throw new AppError("invalid_transition");
    const days = (Date.now() - (so.deliveredAt?.getTime() ?? 0)) / 86400_000;
    if (days > 14) throw new AppError("return_window_closed");
  }
  await db.orderRequest.create({ data: { sellerOrderId: so.id, buyerId: actor.id, type, reason } });
  await notify(so.boutique.ownerId, "BUYER_REQUEST", { type, number: so.order.number }, `/seller/orders/${so.id}`);
  return "REQUESTED";
}

export async function resolveBuyerRequest(actor: Actor, requestId: string, approve: boolean, response?: string) {
  assertRole(actor, "SELLER");
  const req = await db.orderRequest.findUnique({ where: { id: requestId }, include: { sellerOrder: { include: { boutique: true, order: true } } } });
  if (!req || req.sellerOrder.boutique.ownerId !== actor.id) throw new ForbiddenError();
  if (req.status !== "OPEN") throw new AppError("invalid_transition");
  if (!approve && !response?.trim()) throw new AppError("reason_required");
  // Check the cancellation is still possible BEFORE recording the decision.
  const cancelAction = req.sellerOrder.status === "PENDING" ? "REJECT" : "CANCEL";
  if (approve && req.type === "CANCELLATION" && !canTransition(req.sellerOrder.status, cancelAction)) throw new AppError("invalid_transition");
  await db.orderRequest.update({ where: { id: req.id }, data: { status: approve ? "APPROVED" : "REJECTED", response: response?.trim().slice(0, 1000) || null, resolvedAt: new Date() } });
  if (approve && req.type === "CANCELLATION") await transitionSellerOrder(actor, req.sellerOrderId, cancelAction, { reason: `buyer request: ${req.reason}` });
  await notify(req.buyerId, "REQUEST_UPDATE", { type: req.type, number: req.sellerOrder.order.number, status: approve ? "APPROVED" : "REJECTED" }, `/${req.sellerOrder.order.locale}/account/orders/${req.sellerOrder.orderId}`);
  await audit({ actorId: actor.id, action: `order.request_${approve ? "approved" : "rejected"}`, entityType: "OrderRequest", entityId: req.id });
}

export async function openDispute(actor: Actor, orderId: string, subject: string, message: string, sellerOrderId?: string) {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order || order.buyerId !== actor.id) throw new ForbiddenError();
  if (subject.trim().length < 3 || message.trim().length < 10) throw new AppError("validation");
  const d = await db.dispute.create({
    data: { orderId, sellerOrderId: sellerOrderId || null, openedById: actor.id, subject: subject.trim().slice(0, 150), messages: { create: { authorId: actor.id, body: message.trim().slice(0, 5000) } } },
  });
  await notifyAdmins("NEW_DISPUTE", { number: order.number }, `/admin/disputes/${d.id}`);
  await audit({ actorId: actor.id, action: "dispute.opened", entityType: "Dispute", entityId: d.id });
  return d;
}

export async function replyDispute(actor: Actor, disputeId: string, body: string, status?: "IN_REVIEW" | "RESOLVED" | "CLOSED", resolution?: string) {
  const d = await db.dispute.findUnique({ where: { id: disputeId }, include: { order: true } });
  if (!d) throw new NotFoundError();
  const isAdmin = actor.role === "ADMIN";
  if (!isAdmin && d.openedById !== actor.id) throw new ForbiddenError();
  if (!isAdmin && status) throw new ForbiddenError();
  if (body.trim()) await db.disputeMessage.create({ data: { disputeId, authorId: actor.id, body: body.trim().slice(0, 5000) } });
  if (isAdmin && status) await db.dispute.update({ where: { id: disputeId }, data: { status, resolution: resolution?.trim() || d.resolution } });
  if (isAdmin) await notify(d.openedById, "DISPUTE_REPLY", {}, `/${d.order.locale}/account/orders/${d.orderId}`);
  await audit({ actorId: actor.id, action: "dispute.reply", entityType: "Dispute", entityId: disputeId, metadata: { status } });
}
