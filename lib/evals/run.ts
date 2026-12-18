import "server-only";
import type { Card, Evidence, Job } from "../contracts";
import { scoreJob } from "../tracing";
import { allChecks, type CheckResult } from "./checks";

/**
 * Runs every check on a job's cards and attaches one boolean score per check
 * to the job's Langfuse trace. Call flushTracing() before the step returns.
 */
export async function runJobChecks(
  job: Job,
  cards: Card[],
  evidence: Evidence[],
): Promise<CheckResult[]> {
  const results = allChecks.map((check) => check({ job, cards, evidence }));
  await scoreJob(
    job.id,
    Object.fromEntries(results.map((r) => [r.name, r.pass])),
  );
  return results;
}
