// The first slice, shared by `npm run slice` and POST /api/slice: one domain,
// the product agent, launch cards, checks. No LLM.
import "server-only";
import { launchCards, researchLaunches } from "./agents/product";
import type { Card, Job, Task } from "./contracts";
import type { CheckResult } from "./evals/checks";
import { runJobChecks } from "./evals/run";
import { scrapeMarkdown, type Scrape } from "./olostep";
import {
  flushTracing,
  jobTraceId,
  tracingEnabled,
  traceStep,
  traceTask,
} from "./tracing";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type SliceResult = {
  domain: string;
  year: number;
  /** The path the launches were found on, or null when none had any. */
  pathUsed: string | null;
  cards: (Card & { sourceUrl: string })[];
  totals: {
    verifiedLaunches: number;
    /** Entries dated outside the recap year. */
    otherEntries: number;
    busiestMonth: { month: string; count: number } | null;
  };
  checks: CheckResult[];
  credits: number;
  pages: number;
  /** null when Langfuse keys are not set. */
  traceId: string | null;
};

export type SliceOptions = {
  /** Give up asking for new pages after this long (default 9 minutes). */
  budgetMs?: number;
  maxPages?: number;
  scrape?: Scrape;
};

/** `domain` must already be normalized and validated (lib/domain.ts). */
export async function runSlice(
  domain: string,
  year: number,
  options: SliceOptions = {},
): Promise<SliceResult> {
  const now = Date.now();
  const deadline = now + (options.budgetMs ?? 9 * 60_000);
  const job: Job = {
    id: `slice-${domain}-${now}`,
    domain,
    year,
    stage: "dispatch",
    deadline: new Date(deadline).toISOString(),
    remainingCredits: 20,
    result: null,
  };
  const task: Task = {
    id: `${job.id}-product`,
    jobId: job.id,
    agent: "product",
    question: `What did ${domain} launch in ${year}?`,
    parentTaskId: null,
    status: "running",
    checkpoint: null,
    proposedLeads: [],
  };

  try {
    const research = await traceTask(job, task, () =>
      researchLaunches(job, task, options.scrape ?? scrapeMarkdown, {
        deadline,
        maxPages: options.maxPages,
      }),
    );
    const cards = launchCards(job, research.evidence);
    const checks = await traceStep(job, "verify", () =>
      runJobChecks(job, cards, research.evidence),
    );

    const byId = new Map(research.evidence.map((item) => [item.id, item]));
    const verified = research.evidence.filter(
      (item) => item.verificationStatus === "verified",
    );
    const perMonth = new Map<number, number>();
    for (const item of verified) {
      const month = Number(item.eventDate.slice(5, 7));
      perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
    }
    const busiest = [...perMonth].sort((a, b) => b[1] - a[1])[0];

    return {
      domain,
      year,
      pathUsed: research.pathUsed,
      cards: cards.map((card) => ({
        ...card,
        sourceUrl: byId.get(card.evidenceIds[0] ?? "")?.sourceUrl ?? "",
      })),
      totals: {
        verifiedLaunches: verified.length,
        otherEntries: research.evidence.length - verified.length,
        busiestMonth: busiest
          ? { month: MONTH_NAMES[busiest[0] - 1] ?? "?", count: busiest[1] }
          : null,
      },
      checks,
      credits: research.credits,
      pages: research.pages,
      traceId: tracingEnabled() ? await jobTraceId(job.id) : null,
    };
  } finally {
    await flushTracing();
  }
}
