// Sends one fake job's trace to Langfuse to check the keys and the helpers.
// Calls no Olostep endpoint and no LLM: the npm script replaces OLOSTEP_API_KEY
// with a placeholder, so it also runs without one. Run: npm run trace:smoke
import {
  flushTracing,
  initTracing,
  jobTraceId,
  scoreJob,
  traceStep,
  traceTask,
  traceTool,
} from "../lib/tracing";

async function main(): Promise<void> {
  initTracing();
  const job = { id: `smoke-${Date.now()}` };

  await traceStep(job, "resolve", () => Promise.resolve("example.com"));

  await traceTask(
    job,
    { id: `${job.id}-task-1`, agent: "product", question: "What launched?" },
    () =>
      traceTool(
        "olostep.scrape",
        { endpoint: "scrapes", url: "https://example.com/changelog" },
        (tool) => {
          tool.update({ metadata: { credits: 0, fake: true } });
          return Promise.resolve("fake page text");
        },
      ),
  );

  await scoreJob(job.id, { smoke_ok: true, evidence_count: 1 });
  await flushTracing();
  console.log(await jobTraceId(job.id));
}

void main();
