import { ForbiddenError } from "@/server/errors";

export type Role = "BUYER" | "SELLER" | "ADMIN";
export interface Actor {
  id: string;
  role: Role;
  status?: string;
}

export function assertRole(actor: Actor | null | undefined, ...roles: Role[]): asserts actor is Actor {
  if (!actor) throw new ForbiddenError("unauthenticated");
  if (actor.status && actor.status !== "ACTIVE") throw new ForbiddenError("account_suspended");
  if (!roles.includes(actor.role)) throw new ForbiddenError("insufficient_role");
}

export const isAdmin = (a?: Actor | null) => a?.role === "ADMIN";
