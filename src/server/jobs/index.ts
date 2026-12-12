import "server-only";
import { db } from "@/lib/db";
import { expirePendingOrders } from "@/server/services/orders";
import { syncAllGoogleRatings } from "@/server/services/reviews";

/**
 * Background jobs. Each run is recorded in JobRun. Safe to run repeatedly
 * (idempotent): run every 10–15 minutes from a scheduler (cron, platform
 * scheduled function) via `npm run jobs` or POST /api/cron.
 */
export const JOBS = {
  /** Auto-cancel boutique orders not accepted in time; releases reserved stock. */
  "expire-orders": () => expirePendingOrders(),
  /** Refresh Google ratings older than 24h (no-op without GOOGLE_PLACES_API_KEY). */
  "sync-google-ratings": () => syncAllGoogleRatings(),
  /** Purge expired sessions, used/expired tokens and stale rate-limit buckets. */
  cleanup: async () => {
    const now = new Date();
    const day = new Date(now.getTime() - 86400_000);
    const [s, t, r] = await Promise.all([
      db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.authToken.deleteMany({ where: { OR: [{ expiresAt: { lt: day } }, { usedAt: { lt: day } }] } }),
      db.rateLimitBucket.deleteMany({ where: { windowStart: { lt: day } } }),
    ]);
    return { sessions: s.count, tokens: t.count, rateLimits: r.count };
  },
} as const;
export type JobName = keyof typeof JOBS;

export async function runJob(name: JobName) {
  const run = await db.jobRun.create({ data: { name } });
  try {
    const result = await JOBS[name]();
    await db.jobRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), result: result as never } });
    return { name, ok: true, result };
  } catch (e) {
    await db.jobRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), error: String((e as Error).message).slice(0, 500) } });
    return { name, ok: false, error: (e as Error).message };
  }
}

export async function runAllJobs() {
  const out = [];
  for (const name of Object.keys(JOBS) as JobName[]) out.push(await runJob(name));
  return out;
}
