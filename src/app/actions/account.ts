"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { run, formObject, type ActionResult } from "@/lib/action";
import { getCurrentUser, SESSION_COOKIE } from "@/server/auth/session";
import { sha256 } from "@/server/security/tokens";
import { rateLimit } from "@/server/security/rate-limit";
import { AppError } from "@/server/errors";
import type { Actor } from "@/server/auth/permissions";
import {
  updateProfile, changePassword, saveAddress, deleteAddress, setDefaultAddress, markNotificationsRead, requestData, clearSearchHistory,
} from "@/server/services/account";

async function me(): Promise<Actor> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("unauthenticated", 401);
  return { id: u.id, role: u.role, status: u.status };
}
const refresh = () => revalidatePath("/", "layout");

export async function updateProfileAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => { await updateProfile(await me(), formObject(fd)); refresh(); });
}

export async function changePasswordAction(_p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await me();
    if (!(await rateLimit(`pw-change:${a.id}`, 5, 900))) throw new AppError("rate_limited", 429);
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    await changePassword(a, String(fd.get("currentPassword") ?? ""), String(fd.get("newPassword") ?? ""), token ? sha256(token) : null);
  });
}

export async function saveAddressAction(id: string | null, _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const f = formObject(fd);
    await saveAddress(await me(), id, { ...f, isDefault: f.isDefault === "on" });
    refresh();
  });
}
export async function deleteAddressAction(id: string) { await deleteAddress(await me(), id); refresh(); }
export async function setDefaultAddressAction(id: string) { await setDefaultAddress(await me(), id); refresh(); }

export async function markNotificationsReadAction(id?: string) { await markNotificationsRead(await me(), id); refresh(); }

export async function requestDataAction(type: "ACCESS" | "DELETION", _p: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const a = await me();
    if (!(await rateLimit(`data-req:${a.id}`, 5, 86400))) throw new AppError("rate_limited", 429);
    await requestData(a, type, String(fd.get("note") ?? ""));
    refresh();
  });
}

export async function clearSearchHistoryAction() { await clearSearchHistory(await me()); refresh(); }
