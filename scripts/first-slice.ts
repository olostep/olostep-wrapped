// The "first slice" end to end, with no LLM: one company, the product agent,
// launch cards from its changelog. Costs a few Olostep credits.
// Run: npm run slice -- <domain> [year]
import { launchCards, researchChangelog } from "../lib/agents/product";
import type { Job, Task } from "../lib/contracts";
import { isDomain, normalizeDomain } from "../lib/domain";
import { runJobChecks } from "../lib/evals/run";
import { scrapeMarkdown } from "../lib/olostep";
import {
  flushTracing,
  initTracing,
  jobTraceId,
  tracingEnabled,
  traceStep,
  traceTask,
} from "../lib/tracing";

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

async function main(): Promise<void> {
  const domain = normalizeDomain(process.argv[2] ?? "");
  const year = Number(process.argv[3] ?? new Date().getUTCFullYear());
  if (!isDomain(domain) || !Number.isInteger(year)) {
    console.error("Usage: npm run slice -- <domain> [year]");
    process.exitCode = 1;
    return;
  }
  initTracing();

  const now = Date.now();
  const job: Job = {
    id: `slice-${domain}-${now}`,
    domain,
    year,
    stage: "dispatch",
    deadline: new Date(now + 10 * 60_000).toISOString(),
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
      researchChangelog(job, task, scrapeMarkdown),
    );
    const cards = launchCards(job, research.evidence);
    const results = await traceStep(job, "verify", () =>
      runJobChecks(job, cards, research.evidence),
    );
    const byId = new Map(research.evidence.map((item) => [item.id, item]));

    console.log(`${domain} · ${year}\n`);
    cards.forEach((card, i) => {
      const source = byId.get(card.evidenceIds[0] ?? "")?.sourceUrl ?? "";
      console.log(`${i + 1}. ${card.headline}\n   ${card.copy}\n   ${source}`);
    });
    if (cards.length === 0) console.log("No verified launches found.");

    const verified = research.evidence.filter(
      (item) => item.verificationStatus === "verified",
    );
    const perMonth = new Map<number, number>();
    for (const item of verified) {
      const month = Number(item.eventDate.slice(5, 7));
      perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
    }
    const busiest = [...perMonth].sort((a, b) => b[1] - a[1])[0];
    console.log(`\nVerified launches in ${year}: ${verified.length}`);
    if (busiest) {
      console.log(
        `Busiest month: ${MONTH_NAMES[busiest[0] - 1] ?? "?"} (${busiest[1]})`,
      );
    }
    console.log(
      `Entries outside ${year} (unverified): ${research.evidence.length - verified.length}`,
    );

    console.log("\nChecks:");
    const width = Math.max(...results.map((r) => r.name.length));
    for (const result of results) {
      const verdict = result.pass ? "PASS" : `FAIL  ${result.reason}`;
      console.log(`${result.name.padEnd(width)}  ${verdict}`);
    }
    console.log(
      `\nOlostep credits spent: ${research.credits} (${research.pages} pages)`,
    );
    console.log(
      tracingEnabled()
        ? `Trace ID: ${await jobTraceId(job.id)}`
        : "Langfuse keys not set: no trace was sent.",
    );
  } finally {
    await flushTracing();
  }
}

void main();
