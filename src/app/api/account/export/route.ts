import { getCurrentUser } from "@/server/auth/session";
import { exportUserData } from "@/server/services/account";
import { rateLimit } from "@/server/security/rate-limit";

/** Download the signed-in user's personal data as JSON. */
export async function GET() {
  const u = await getCurrentUser();
  if (!u) return new Response("Unauthorized", { status: 401 });
  if (!(await rateLimit(`export:${u.id}`, 5, 3600))) return new Response("Too many requests", { status: 429 });
  const data = await exportUserData({ id: u.id, role: u.role, status: u.status });
  return new Response(JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="dahab-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
