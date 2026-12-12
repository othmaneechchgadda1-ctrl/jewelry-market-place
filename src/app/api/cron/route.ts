import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runAllJobs, runJob, JOBS, type JobName } from "@/server/jobs";

/**
 * Scheduler entry point. Requires `Authorization: Bearer <CRON_SECRET>`.
 * Disabled (404) when CRON_SECRET is not configured.
 */
export async function POST(req: Request) {
  const secret = env().CRON_SECRET;
  if (!secret) return new Response("Not found", { status: 404 });
  const given = Buffer.from(req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("Unauthorized", { status: 401 });
  const job = new URL(req.url).searchParams.get("job");
  if (job && !(job in JOBS)) return Response.json({ error: "unknown_job" }, { status: 400 });
  const result = job ? [await runJob(job as JobName)] : await runAllJobs();
  return Response.json({ ranAt: new Date().toISOString(), result }, { headers: { "Cache-Control": "no-store" } });
}
