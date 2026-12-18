// Runs the card checks over every fixture and prints PASS or FAIL per check.
// With Langfuse keys in .env.local, each fixture also becomes its own trace,
// tagged "eval-demo", with one boolean score per check.
// Calls no Olostep endpoint and no LLM. Run: npm run eval:demo
import { fixtures } from "../lib/evals/fixtures/index";
import { runJobChecks } from "../lib/evals/run";
import {
  flushTracing,
  initTracing,
  jobTraceId,
  tracingEnabled,
  traceStep,
} from "../lib/tracing";

async function main(): Promise<void> {
  initTracing();
  const stamp = Date.now();
  const rows: string[][] = [];
  const failures: string[] = [];
  const traces: string[] = [];

  for (const [name, fixture] of Object.entries(fixtures)) {
    const job = { ...fixture.job, id: `${name}-${stamp}` };
    const cards = fixture.cards.map((card) => ({ ...card, jobId: job.id }));
    const results = await traceStep(
      { id: job.id, tags: ["eval-demo"] },
      "verify",
      () => runJobChecks(job, cards, fixture.evidence),
    );
    if (rows.length === 0) rows.push(["case", ...results.map((r) => r.name)]);
    rows.push([name, ...results.map((r) => (r.pass ? "PASS" : "FAIL"))]);
    for (const result of results) {
      if (!result.pass) {
        failures.push(`${name} / ${result.name}: ${result.reason}`);
      }
    }
    if (tracingEnabled()) {
      traces.push(`${name}: ${await jobTraceId(job.id)}`);
    }
  }
  await flushTracing();

  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? "").length)),
  );
  for (const row of rows) {
    console.log(row.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  "));
  }
  console.log(`\nFailures:\n${failures.map((f) => `- ${f}`).join("\n")}`);
  console.log(
    traces.length > 0
      ? `\nLangfuse traces (tag eval-demo):\n${traces.join("\n")}`
      : "\nLangfuse keys not set: nothing was sent.",
  );
}

void main();
