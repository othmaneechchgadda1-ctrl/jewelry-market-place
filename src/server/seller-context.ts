import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { href, type Locale } from "@/i18n/config";
import { requireRole } from "@/server/auth/session";
import type { Actor } from "@/server/auth/permissions";

/**
 * Seller pages: require a signed-in SELLER who owns a boutique. Sellers
 * without a boutique are sent to the registration flow. Never trusts a
 * boutique id from the client: the boutique is always resolved by owner.
 */
export const requireSeller = cache(async (locale: Locale) => {
  const user = await requireRole(locale, "SELLER");
  const boutique = await db.boutique.findUnique({ where: { ownerId: user.id } });
  if (!boutique) redirect(href(locale, "/sell"));
  const actor: Actor = { id: user.id, role: user.role, status: user.status };
  return { user, boutique, actor };
});
