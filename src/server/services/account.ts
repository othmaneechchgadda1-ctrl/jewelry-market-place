import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Actor } from "@/server/auth/permissions";
import { AppError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { hashPassword, isStrongPassword, verifyPassword } from "@/server/auth/password";
import { parseOrThrow, phoneSchema } from "@/server/services/auth";
import { audit } from "@/server/audit";
import { notifyAdmins } from "@/server/notifications";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema.optional().or(z.literal("").transform(() => undefined)),
  preferredLocale: z.enum(["fr", "en", "ar"]),
});

export async function updateProfile(actor: Actor, input: unknown) {
  const data = parseOrThrow(profileSchema, input);
  await db.user.update({ where: { id: actor.id }, data: { name: data.name, phone: data.phone ?? null, preferredLocale: data.preferredLocale } });
  await audit({ actorId: actor.id, action: "account.profile_updated", entityType: "User", entityId: actor.id });
}

/** Change password: requires the current one, and signs out every other session. */
export async function changePassword(actor: Actor, current: string, next: string, keepSessionId: string | null) {
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (!(await verifyPassword(current, user.passwordHash))) throw new ValidationError({ currentPassword: ["invalid_credentials"] });
  if (!isStrongPassword(next)) throw new ValidationError({ newPassword: ["weak_password"] });
  await db.$transaction([
    db.user.update({ where: { id: actor.id }, data: { passwordHash: await hashPassword(next) } }),
    db.session.deleteMany({ where: { userId: actor.id, ...(keepSessionId ? { NOT: { id: keepSessionId } } : {}) } }),
  ]);
  await audit({ actorId: actor.id, action: "auth.password_changed", entityType: "User", entityId: actor.id });
}

export const addressSchema = z.object({
  label: z.string().trim().max(40).optional().default(""),
  fullName: z.string().trim().min(2).max(100),
  phone: phoneSchema,
  line1: z.string().trim().min(5).max(250),
  line2: z.string().trim().max(250).optional().default(""),
  city: z.string().trim().min(2).max(60),
  postalCode: z.string().trim().max(10).optional().default(""),
  instructions: z.string().trim().max(500).optional().default(""),
  isDefault: z.boolean().default(false),
});

export async function saveAddress(actor: Actor, id: string | null, input: unknown) {
  const data = parseOrThrow(addressSchema, input);
  if (id) {
    const a = await db.address.findUnique({ where: { id } });
    if (!a || a.userId !== actor.id) throw new ForbiddenError();
  } else if ((await db.address.count({ where: { userId: actor.id } })) >= 20) throw new AppError("too_many_addresses");
  const isFirst = !id && (await db.address.count({ where: { userId: actor.id } })) === 0;
  return db.$transaction(async (tx) => {
    if (data.isDefault || isFirst) await tx.address.updateMany({ where: { userId: actor.id }, data: { isDefault: false } });
    const payload = { ...data, label: data.label || null, line2: data.line2 || null, postalCode: data.postalCode || null, instructions: data.instructions || null, isDefault: data.isDefault || isFirst };
    return id ? tx.address.update({ where: { id }, data: payload }) : tx.address.create({ data: { ...payload, userId: actor.id } });
  });
}

export async function deleteAddress(actor: Actor, id: string) {
  const a = await db.address.findUnique({ where: { id } });
  if (!a || a.userId !== actor.id) throw new ForbiddenError();
  await db.address.delete({ where: { id } });
}

export async function setDefaultAddress(actor: Actor, id: string) {
  const a = await db.address.findUnique({ where: { id } });
  if (!a || a.userId !== actor.id) throw new ForbiddenError();
  await db.$transaction([
    db.address.updateMany({ where: { userId: actor.id }, data: { isDefault: false } }),
    db.address.update({ where: { id }, data: { isDefault: true } }),
  ]);
}

export async function markNotificationsRead(actor: Actor, id?: string) {
  await db.notification.updateMany({ where: { userId: actor.id, readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
}

/** Mark messages the actor received in a conversation as read (buyer or boutique owner only). */
export async function openConversation(actor: Actor, conversationId: string) {
  const c = await db.conversation.findUnique({ where: { id: conversationId }, include: { boutique: { select: { ownerId: true, name: true, slug: true } }, buyer: { select: { name: true } }, product: { select: { slug: true, translations: true } } } });
  if (!c) throw new NotFoundError();
  if (c.buyerId !== actor.id && c.boutique.ownerId !== actor.id) throw new ForbiddenError();
  await db.message.updateMany({ where: { conversationId, readAt: null, senderId: { not: actor.id } }, data: { readAt: new Date() } });
  const messages = await db.message.findMany({ where: { conversationId }, orderBy: { createdAt: "asc" } });
  return { conversation: c, messages };
}

export async function requestData(actor: Actor, type: "ACCESS" | "DELETION", note?: string) {
  const open = await db.dataRequest.findFirst({ where: { userId: actor.id, type, status: "OPEN" } });
  if (open) return open;
  const r = await db.dataRequest.create({ data: { userId: actor.id, type, note: note?.trim().slice(0, 1000) || null } });
  await audit({ actorId: actor.id, action: `privacy.${type.toLowerCase()}_requested`, entityType: "DataRequest", entityId: r.id });
  await notifyAdmins("DATA_REQUEST", { type }, "/admin/data-requests");
  return r;
}

export async function clearSearchHistory(actor: Actor) {
  await db.searchHistory.deleteMany({ where: { userId: actor.id } });
}

/**
 * Personal data export (JSON). Contains the user's own data only — never
 * password hashes, session tokens, or a seller's private pricing.
 */
export async function exportUserData(actor: Actor) {
  const u = await db.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: {
      id: true, name: true, email: true, phone: true, role: true, preferredLocale: true, emailVerifiedAt: true, createdAt: true,
      addresses: true,
      orders: { include: { items: { select: { titleSnapshot: true, metalSnapshot: true, weightSnapshot: true, quantity: true, unitPrice: true, lineTotal: true } }, sellerOrders: { select: { status: true, total: true, boutique: { select: { name: true } } } } } },
      reviews: { select: { rating: true, comment: true, createdAt: true, boutique: { select: { name: true } } } },
      favorites: { select: { createdAt: true, product: { select: { slug: true } } } },
      follows: { select: { createdAt: true, boutique: { select: { name: true } } } },
      searchHistory: { select: { query: true, createdAt: true } },
      notifications: { select: { type: true, data: true, createdAt: true, readAt: true } },
      messages: { select: { body: true, createdAt: true, conversationId: true } },
      orderRequests: true,
    },
  });
  await audit({ actorId: actor.id, action: "privacy.export_downloaded", entityType: "User", entityId: actor.id });
  return { exportedAt: new Date().toISOString(), user: u };
}
