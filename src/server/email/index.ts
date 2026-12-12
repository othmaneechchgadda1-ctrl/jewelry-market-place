import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

/**
 * Email abstraction. Providers:
 *  - "log" (development fallback): emails are stored in EmailLog with status LOGGED
 *    and visible to admins at /admin/emails. Nothing is sent.
 *  - "resend": production provider via the Resend HTTP API (requires RESEND_API_KEY).
 */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export async function sendEmail(msg: EmailMessage) {
  const cfg = env();
  if (cfg.EMAIL_PROVIDER === "resend" && cfg.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: cfg.EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text }),
      });
      const ok = res.ok;
      await db.emailLog.create({
        data: { to: msg.to, subject: msg.subject, body: msg.text, provider: "resend", status: ok ? "SENT" : "FAILED", error: ok ? null : `HTTP ${res.status}` },
      });
      return ok;
    } catch (e) {
      await db.emailLog.create({ data: { to: msg.to, subject: msg.subject, body: msg.text, provider: "resend", status: "FAILED", error: String(e).slice(0, 500) } });
      return false;
    }
  }
  await db.emailLog.create({ data: { to: msg.to, subject: msg.subject, body: msg.text, provider: "log", status: "LOGGED" } });
  if (cfg.NODE_ENV !== "test") console.info(`[email:log] to=${msg.to} subject="${msg.subject}"`);
  return true;
}
