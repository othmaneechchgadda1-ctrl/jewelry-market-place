import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { newToken, sha256 } from "@/server/security/tokens";
import { isProd } from "@/lib/env";

export const CART_COOKIE = "mj_cart";

/** Find the current cart (user cart when signed in, otherwise guest cart from cookie). */
export async function findCart(userId: string | null) {
  if (userId) return db.cart.findUnique({ where: { userId } });
  const token = (await cookies()).get(CART_COOKIE)?.value;
  if (!token) return null;
  return db.cart.findUnique({ where: { guestToken: sha256(token) } });
}

export async function getOrCreateCart(userId: string | null) {
  const existing = await findCart(userId);
  if (existing) return existing;
  if (userId) return db.cart.upsert({ where: { userId }, create: { userId }, update: {} });
  const token = newToken();
  (await cookies()).set(CART_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: isProd(), path: "/", maxAge: 60 * 86400 });
  return db.cart.create({ data: { guestToken: sha256(token) } });
}

/** On sign-in, merge the guest cart into the user's cart so nothing is lost. */
export async function mergeGuestCart(userId: string) {
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  if (!token) return;
  const guest = await db.cart.findUnique({ where: { guestToken: sha256(token) }, include: { items: true } });
  if (guest && guest.items.length) {
    const cart = await db.cart.upsert({ where: { userId }, create: { userId }, update: {} });
    for (const it of guest.items) {
      await db.cartItem.upsert({
        where: { cartId_productId: { cartId: cart.id, productId: it.productId } },
        create: { cartId: cart.id, productId: it.productId, quantity: it.quantity, priceAtAdd: it.priceAtAdd },
        update: { quantity: { increment: it.quantity } },
      });
    }
  }
  if (guest) await db.cart.delete({ where: { id: guest.id } });
  jar.delete(CART_COOKIE);
}

export async function getCartCount(userId: string | null) {
  const cart = await findCart(userId);
  if (!cart) return 0;
  const agg = await db.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
  return agg._sum.quantity ?? 0;
}
