/**
 * CLI runner: `npm run jobs` (all) or `npm run jobs -- expire-orders`.
 * Uses the same job implementations as POST /api/cron.
 */
import { runAllJobs, runJob, JOBS, type JobName } from "./index";
import { db } from "@/lib/db";

const name = process.argv[2] as JobName | undefined;
if (name && !(name in JOBS)) {
  console.error(`Unknown job "${name}". Available: ${Object.keys(JOBS).join(", ")}`);
  process.exit(1);
}
const result = name ? [await runJob(name)] : await runAllJobs();
console.log(JSON.stringify(result, null, 2));
await db.$disconnect();
process.exit(result.every((r) => r.ok) ? 0 : 1);
