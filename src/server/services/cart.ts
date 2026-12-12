import "server-only";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { findCart, getOrCreateCart } from "@/server/cart-identity";
import { AppError, NotFoundError } from "@/server/errors";
import { getPublicProductsByIds, publicWhere, type PublicProduct } from "@/server/queries/products";
import type { Locale } from "@/i18n/config";

const MAX_QTY = 20;

export async function addToCart(userId: string | null, productId: string, quantity = 1) {
  const q = Math.floor(Number(quantity));
  if (!Number.isFinite(q) || q < 1 || q > MAX_QTY) throw new AppError("invalid_quantity");
  const p = await db.product.findFirst({ where: { id: productId, ...publicWhere }, select: { id: true, boutiqueId: true, finalPrice: true, quantityAvailable: true, quantityReserved: true } });
  if (!p) throw new NotFoundError();
  const sellable = p.quantityAvailable - p.quantityReserved;
  const cart = await getOrCreateCart(userId);
  const existing = await db.cartItem.findUnique({ where: { cartId_productId: { cartId: cart.id, productId } } });
  const nextQty = Math.min((existing?.quantity ?? 0) + q, MAX_QTY);
  if (nextQty > sellable) throw new AppError("out_of_stock", 409, { product: "", count: sellable });
  await db.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId } },
    create: { cartId: cart.id, productId, quantity: nextQty, priceAtAdd: p.finalPrice },
    // The buyer sees the current price when (re)adding, so the reference price is refreshed.
    update: { quantity: nextQty, priceAtAdd: p.finalPrice },
  });
  await db.analyticsEvent.create({ data: { type: "ADD_TO_CART", productId, boutiqueId: p.boutiqueId, userId } }).catch(() => {});
}

export async function setCartQuantity(userId: string | null, productId: string, quantity: number) {
  const cart = await findCart(userId);
  if (!cart) return;
  const q = Math.floor(Number(quantity));
  if (!Number.isFinite(q) || q < 0 || q > MAX_QTY) throw new AppError("invalid_quantity");
  if (q === 0) {
    await db.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
    return;
  }
  await db.cartItem.updateMany({ where: { cartId: cart.id, productId }, data: { quantity: q } });
}

export async function removeFromCart(userId: string | null, productId: string) {
  const cart = await findCart(userId);
  if (cart) await db.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
}

export type CartLine = {
  productId: string;
  product: PublicProduct | null; // null → no longer available publicly
  quantity: number;
  priceAtAdd: string;
  currentPrice: string | null;
  priceChanged: boolean;
  available: boolean;
  insufficient: boolean;
  lineTotal: string;
};
export type CartGroup = { boutique: PublicProduct["boutique"]; codEnabled: boolean; lines: CartLine[]; subtotal: string; delivery: string; total: string };

/**
 * Cart view with server-side revalidation of availability and current prices,
 * grouped by boutique. Delivery fees follow each boutique's own settings.
 */
export async function getCartView(userId: string | null, locale: Locale) {
  const cart = await findCart(userId);
  const items = cart ? await db.cartItem.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: "asc" } }) : [];
  const products = await getPublicProductsByIds(items.map((i) => i.productId), locale);
  const byId = new Map(products.map((p) => [p.id, p]));
  const boutiqueIds = [...new Set(products.map((p) => p.boutique.id))];
  const boutiques = await db.boutique.findMany({ where: { id: { in: boutiqueIds } }, select: { id: true, deliveryFee: true, freeDeliveryThreshold: true, codEnabled: true } });
  const bMap = new Map(boutiques.map((b) => [b.id, b]));

  const groups = new Map<string, CartGroup>();
  const orphans: CartLine[] = [];
  let changed = false;
  let blocking = false;
  for (const it of items) {
    const p = byId.get(it.productId) ?? null;
    const current = p ? p.price : null;
    const priceChanged = !!p && new Decimal(it.priceAtAdd.toString()).toFixed(2) !== current;
    const insufficient = !!p && it.quantity > p.available;
    const available = !!p && p.available > 0;
    const line: CartLine = {
      productId: it.productId, product: p, quantity: it.quantity, priceAtAdd: it.priceAtAdd.toFixed(2), currentPrice: current, priceChanged,
      available, insufficient, lineTotal: p ? new Decimal(p.price).mul(it.quantity).toFixed(2) : "0.00",
    };
    if (priceChanged) changed = true;
    if (!p || !available || insufficient) blocking = true;
    if (!p) { orphans.push(line); continue; }
    const g = groups.get(p.boutique.id) ?? { boutique: p.boutique, codEnabled: bMap.get(p.boutique.id)?.codEnabled ?? false, lines: [], subtotal: "0", delivery: "0", total: "0" };
    g.lines.push(line);
    groups.set(p.boutique.id, g);
  }
  let subtotal = new Decimal(0), delivery = new Decimal(0);
  for (const g of groups.values()) {
    const sub = g.lines.filter((l) => l.available).reduce((s, l) => s.plus(l.lineTotal), new Decimal(0));
    const b = bMap.get(g.boutique.id)!;
    const free = b.freeDeliveryThreshold && sub.gte(b.freeDeliveryThreshold.toString());
    const del = sub.gt(0) && !free ? new Decimal(b.deliveryFee.toString()) : new Decimal(0);
    g.subtotal = sub.toFixed(2);
    g.delivery = del.toFixed(2);
    g.total = sub.plus(del).toFixed(2);
    subtotal = subtotal.plus(sub);
    delivery = delivery.plus(del);
    if (!g.codEnabled) blocking = true;
  }
  return {
    groups: [...groups.values()],
    orphans,
    count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal: subtotal.toFixed(2),
    delivery: delivery.toFixed(2),
    total: subtotal.plus(delivery).toFixed(2),
    priceChanged: changed,
    blocking,
  };
}

/** Buyer confirms the updated prices: reference prices are refreshed to current ones. */
export async function acknowledgeCartPrices(userId: string | null) {
  const cart = await findCart(userId);
  if (!cart) return;
  const items = await db.cartItem.findMany({ where: { cartId: cart.id }, include: { product: { select: { finalPrice: true } } } });
  for (const it of items) await db.cartItem.update({ where: { id: it.id }, data: { priceAtAdd: it.product.finalPrice } });
}
