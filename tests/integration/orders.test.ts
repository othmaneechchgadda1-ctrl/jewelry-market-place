import { beforeEach, describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { hasTestDb } from "../setup";
import { db } from "@/lib/db";
import { baseCatalog, checkoutInput, makeBoutique, makeGoldProduct, makeUser, rejectsWith, resetDatabase, setGoldPrice } from "./helpers";
import { acknowledgeCartPrices, addToCart } from "@/server/services/cart";
import { buyerRequest, expirePendingOrders, placeOrder, resolveBuyerRequest, transitionSellerOrder } from "@/server/services/orders";
import { createReview } from "@/server/services/reviews";
import type { Actor } from "@/server/auth/permissions";

async function cartTotal(buyer: Actor) {
  const items = await db.cartItem.findMany({ where: { cart: { userId: buyer.id } }, include: { product: { include: { boutique: true } } } });
  const per = new Map<string, Decimal>();
  for (const it of items) per.set(it.product.boutiqueId, (per.get(it.product.boutiqueId) ?? new Decimal(0)).plus(new Decimal(it.product.finalPrice.toString()).mul(it.quantity)));
  let total = new Decimal(0);
  for (const [bid, sub] of per) {
    const b = items.find((i) => i.product.boutiqueId === bid)!.product.boutique;
    const free = b.freeDeliveryThreshold && sub.gte(b.freeDeliveryThreshold.toString());
    total = total.plus(sub).plus(free ? 0 : b.deliveryFee.toString());
  }
  return total.toFixed(2);
}

describe.skipIf(!hasTestDb)("pricing, checkout and fulfilment", () => {
  let sellerA: Actor, sellerB: Actor, buyer: Actor;
  let boutiqueA: { id: string }, boutiqueB: { id: string };

  beforeEach(async () => {
    await resetDatabase();
    await baseCatalog();
    sellerA = await makeUser("SELLER", "a");
    sellerB = await makeUser("SELLER", "b");
    buyer = await makeUser("BUYER");
    boutiqueA = await makeBoutique(sellerA, "APPROVED", "700");
    boutiqueB = await makeBoutique(sellerB, "APPROVED", "650");
  });

  it("prices gold with the boutique's own gold price, per-gram middleman and margin (decimal-exact)", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id, { weight: "4.5", middleman: "20", margin: "50" });
    // 4.5 g × (700 + 20 + 50) = 3465.00
    expect(p.finalPrice.toFixed(2)).toBe("3465.00");
  });

  it("updates one boutique's gold price atomically without touching other boutiques or past orders", async () => {
    const pa = await makeGoldProduct(sellerA, boutiqueA.id);
    const pb = await makeGoldProduct(sellerB, boutiqueB.id);
    const manual = await makeGoldProduct(sellerA, boutiqueA.id, { publish: false });
    await db.product.update({ where: { id: manual.id }, data: { priceOverride: "9999" } });
    await addToCart(buyer.id, pa.id, 1);
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });

    const res = await setGoldPrice(sellerA, boutiqueA.id, "800");
    expect(res).toMatchObject({ affected: 1, skipped: 1 });

    const paAfter = await db.product.findUniqueOrThrow({ where: { id: pa.id } });
    expect(paAfter.finalPrice.toFixed(2)).toBe(new Decimal(4).mul(800 + 20 + 50).toFixed(2));
    expect((await db.product.findUniqueOrThrow({ where: { id: pb.id } })).finalPrice.toFixed(2)).toBe(pb.finalPrice.toFixed(2));
    expect((await db.boutiqueMetalPrice.findFirstOrThrow({ where: { boutiqueId: boutiqueB.id } })).pricePerGram.toFixed(2)).toBe("650.00");
    // Historical order keeps the agreed price.
    const itemAfter = await db.orderItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(itemAfter.unitPrice.toFixed(2)).toBe(pa.finalPrice.toFixed(2));
    // History + audit are written.
    expect(await db.priceHistory.count({ where: { productId: pa.id, reason: "METAL_PRICE_UPDATE" } })).toBe(1);
    expect(await db.auditLog.count({ where: { action: "pricing.metal_price_update", entityId: boutiqueA.id } })).toBe(1);
  });

  it("refuses checkout when a price changed after the buyer saw it, then accepts once acknowledged", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id);
    await addToCart(buyer.id, p.id, 1);
    const seenTotal = await cartTotal(buyer);
    await setGoldPrice(sellerA, boutiqueA.id, "750");
    await rejectsWith(placeOrder(buyer, checkoutInput(seenTotal), "fr"), "price_changed");
    expect(await db.order.count()).toBe(0);
    await acknowledgeCartPrices(buyer.id);
    // The client must also send the new total it displayed.
    await rejectsWith(placeOrder(buyer, checkoutInput(seenTotal), "fr"), "price_changed");
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    expect(order.totalAmount.toFixed(2)).toBe(new Decimal(4).mul(750 + 70).plus(30).toFixed(2));
  });

  it("reserves stock at checkout so the last piece cannot be sold twice", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id, { qty: 1 });
    const buyer2 = await makeUser("BUYER", "buyer2");
    await addToCart(buyer.id, p.id, 1);
    await addToCart(buyer2.id, p.id, 1);
    await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const after = await db.product.findUniqueOrThrow({ where: { id: p.id } });
    expect(after.quantityReserved).toBe(1);
    expect(after.stockStatus).toBe("OUT_OF_STOCK");
    await rejectsWith(placeOrder(buyer2, checkoutInput(await cartTotal(buyer2)), "fr"), "out_of_stock");
    const buyer3 = await makeUser("BUYER", "buyer3");
    await rejectsWith(addToCart(buyer3.id, p.id, 1), "out_of_stock");
  });

  it("splits a multi-boutique cart into one fulfilment, payment and commission per boutique", async () => {
    const pa = await makeGoldProduct(sellerA, boutiqueA.id);
    const pb = await makeGoldProduct(sellerB, boutiqueB.id);
    await addToCart(buyer.id, pa.id, 1);
    await addToCart(buyer.id, pb.id, 2);
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const sos = await db.sellerOrder.findMany({ where: { orderId: order.id }, include: { payment: true, items: true } });
    expect(sos).toHaveLength(2);
    expect(new Set(sos.map((s) => s.boutiqueId))).toEqual(new Set([boutiqueA.id, boutiqueB.id]));
    for (const so of sos) {
      expect(so.payment?.method).toBe("CASH_ON_DELIVERY");
      expect(so.payment?.amount.toFixed(2)).toBe(so.total.toFixed(2));
    }
    const sum = sos.reduce((s, x) => s.plus(x.total.toString()), new Decimal(0));
    expect(sum.toFixed(2)).toBe(order.totalAmount.toFixed(2));
    expect(await db.cartItem.count({ where: { cart: { userId: buyer.id } } })).toBe(0);
    // Each boutique sees only its own items.
    expect(sos.find((s) => s.boutiqueId === boutiqueB.id)!.items[0].quantity).toBe(2);
    // Delivering A only → order partially fulfilled; B rejects → order follows A.
    const soA = sos.find((s) => s.boutiqueId === boutiqueA.id)!;
    const soB = sos.find((s) => s.boutiqueId === boutiqueB.id)!;
    await transitionSellerOrder(sellerA, soA.id, "ACCEPT");
    await transitionSellerOrder(sellerA, soA.id, "SHIP", { carrier: "Amana", trackingNumber: "T1" });
    await transitionSellerOrder(sellerA, soA.id, "DELIVER");
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("PARTIALLY_FULFILLED");
    await transitionSellerOrder(sellerB, soB.id, "REJECT", { reason: "rupture" });
    const final = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(final.status).toBe("DELIVERED");
    expect((await db.product.findUniqueOrThrow({ where: { id: pb.id } })).quantityReserved).toBe(0);
    expect(await db.platformCommission.count({ where: { sellerOrderId: soA.id } })).toBe(1);
    expect(await db.platformCommission.count({ where: { sellerOrderId: soB.id } })).toBe(0);
  });

  it("enforces the fulfilment state machine", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id);
    await addToCart(buyer.id, p.id, 1);
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const so = await db.sellerOrder.findFirstOrThrow({ where: { orderId: order.id } });
    await rejectsWith(transitionSellerOrder(sellerA, so.id, "DELIVER"), "invalid_transition");
    await rejectsWith(transitionSellerOrder(sellerA, so.id, "SHIP"), "invalid_transition");
  });

  it("handles buyer cancellation: approved request releases the reservation", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id, { qty: 2 });
    await addToCart(buyer.id, p.id, 1);
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const so = await db.sellerOrder.findFirstOrThrow({ where: { orderId: order.id } });
    await transitionSellerOrder(sellerA, so.id, "ACCEPT");
    const stranger = await makeUser("BUYER", "stranger");
    await rejectsWith(buyerRequest(stranger, so.id, "CANCELLATION", "changed my mind"), /forbidden|not_found/);
    await buyerRequest(buyer, so.id, "CANCELLATION", "J'ai changé d'avis");
    const req = await db.orderRequest.findFirstOrThrow({ where: { sellerOrderId: so.id } });
    await rejectsWith(resolveBuyerRequest(sellerB, req.id, true), /forbidden|not_boutique_owner|not_found/);
    await resolveBuyerRequest(sellerA, req.id, true, "OK");
    expect((await db.sellerOrder.findUniqueOrThrow({ where: { id: so.id } })).status).toBe("CANCELLED");
    const prod = await db.product.findUniqueOrThrow({ where: { id: p.id } });
    expect(prod.quantityAvailable - prod.quantityReserved).toBe(2);
  });

  it("auto-cancels unaccepted orders after the deadline and frees stock", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id, { qty: 1 });
    await addToCart(buyer.id, p.id, 1);
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    expect(await expirePendingOrders(new Date())).toBe(0);
    expect(await expirePendingOrders(new Date(Date.now() + 1000 * 3600 * 24 * 30))).toBe(1);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("CANCELLED");
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).quantityReserved).toBe(0);
  });

  it("allows one verified-purchase review per item, only after delivery", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id);
    await addToCart(buyer.id, p.id, 1);
    const order = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const so = await db.sellerOrder.findFirstOrThrow({ where: { orderId: order.id } });
    const item = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    const review = { orderItemId: item.id, rating: 5, comment: "Très belle bague, conforme." };
    await rejectsWith(createReview(buyer, review), "not_eligible");
    await transitionSellerOrder(sellerA, so.id, "ACCEPT");
    await transitionSellerOrder(sellerA, so.id, "SHIP", { carrier: "Amana", trackingNumber: "T2" });
    await transitionSellerOrder(sellerA, so.id, "DELIVER");
    const other = await makeUser("BUYER", "other");
    await rejectsWith(createReview(other, review), "forbidden");
    await createReview(buyer, review);
    await rejectsWith(createReview(buyer, review), "already_reviewed");
    expect(await db.review.count()).toBe(1);
    const b = await db.boutique.findUniqueOrThrow({ where: { id: boutiqueA.id } });
    expect(Number(b.marketplaceRating)).toBe(5);
  });

  it("cancels a pending order immediately, and cannot approve a cancellation once shipped", async () => {
    const p = await makeGoldProduct(sellerA, boutiqueA.id, { qty: 2 });
    await addToCart(buyer.id, p.id, 1);
    const o1 = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const so1 = await db.sellerOrder.findFirstOrThrow({ where: { orderId: o1.id } });
    await buyerRequest(buyer, so1.id, "CANCELLATION", "Commande en double");
    expect((await db.sellerOrder.findUniqueOrThrow({ where: { id: so1.id } })).status).toBe("CANCELLED");
    expect((await db.product.findUniqueOrThrow({ where: { id: p.id } })).quantityReserved).toBe(0);

    await addToCart(buyer.id, p.id, 1);
    const o2 = await placeOrder(buyer, checkoutInput(await cartTotal(buyer)), "fr");
    const so2 = await db.sellerOrder.findFirstOrThrow({ where: { orderId: o2.id } });
    await transitionSellerOrder(sellerA, so2.id, "ACCEPT");
    await buyerRequest(buyer, so2.id, "CANCELLATION", "Finalement non");
    await transitionSellerOrder(sellerA, so2.id, "SHIP", { carrier: "Amana", trackingNumber: "T3" });
    const req = await db.orderRequest.findFirstOrThrow({ where: { sellerOrderId: so2.id } });
    await rejectsWith(resolveBuyerRequest(sellerA, req.id, true), "invalid_transition");
    expect((await db.orderRequest.findUniqueOrThrow({ where: { id: req.id } })).status).toBe("OPEN");
    expect((await db.sellerOrder.findUniqueOrThrow({ where: { id: so2.id } })).status).toBe("SHIPPED");
  });
});
