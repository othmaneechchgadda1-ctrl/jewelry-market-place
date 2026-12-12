import "server-only";
import { AppError, ValidationError } from "@/server/errors";
import { isRedirectError } from "next/dist/client/components/redirect-error";

export type ActionResult<T = unknown> = {
  ok: boolean;
  error?: string; // error code, translated client-side
  fieldErrors?: Record<string, string[]>;
  message?: string; // success message key or text
  data?: T;
  nonce?: number;
};

/** Wrap a server action body: converts domain errors into a serializable result. */
export async function run<T>(fn: () => Promise<T | ActionResult<T> | void>, successMessage?: string): Promise<ActionResult<T>> {
  try {
    const r = await fn();
    if (r && typeof r === "object" && "ok" in (r as object)) return { nonce: Date.now(), ...(r as ActionResult<T>) };
    return { ok: true, message: successMessage, data: r as T, nonce: Date.now() };
  } catch (e) {
    if (isRedirectError(e)) throw e;
    if (e instanceof ValidationError) return { ok: false, error: "validation", fieldErrors: e.fieldErrors, nonce: Date.now() };
    if (e instanceof AppError) return { ok: false, error: e.code, data: e.details as T, nonce: Date.now() };
    console.error("[action]", e);
    return { ok: false, error: "generic", nonce: Date.now() };
  }
}

export function formObject(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}
