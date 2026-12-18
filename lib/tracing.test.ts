import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { expect, test } from "vitest";
import {
  flushTracing,
  initTracing,
  jobTraceId,
  traceStep,
  traceTask,
  traceTool,
} from "./tracing";

const exporter = new InMemorySpanExporter();
initTracing({ exporter });

const job = { id: "job_123" };
const attr = (span: { attributes: Record<string, unknown> }, key: string) =>
  span.attributes[key];

test("separate calls for the same job share one trace", async () => {
  // Two top-level calls stand in for two Inngest invocations.
  await traceStep(job, "resolve", () => Promise.resolve("acme"));
  await flushTracing();
  await traceTask(
    job,
    { id: "task_1", agent: "product", question: "What launched?" },
    () =>
      traceTool(
        "olostep.scrape",
        { endpoint: "scrapes", url: "https://example.com/changelog" },
        (tool) => {
          tool.update({ metadata: { credits: 1 } });
          return Promise.resolve("page text");
        },
      ),
  );
  await traceStep({ id: "job_other" }, "resolve", () => Promise.resolve());
  await flushTracing();

  const spans = exporter.getFinishedSpans();
  const byName = (name: string) => {
    const span = spans.find((s) => s.name === name);
    if (!span) throw new Error(`no span named ${name}`);
    return span;
  };
  const traceId = await jobTraceId(job.id);
  const mine = spans.filter((s) => s.spanContext().traceId === traceId);
  expect(mine.map((s) => s.name).sort()).toEqual([
    "olostep.scrape",
    "product",
    "resolve",
  ]);
  expect(spans).toHaveLength(4);

  const agent = byName("product");
  const tool = byName("olostep.scrape");
  expect(attr(agent, "langfuse.observation.type")).toBe("agent");
  expect(attr(tool, "langfuse.observation.type")).toBe("tool");
  expect(tool.parentSpanContext?.spanId).toBe(agent.spanContext().spanId);
  expect(attr(agent, "langfuse.observation.metadata.taskId")).toBe('"task_1"');
  expect(attr(tool, "langfuse.observation.metadata.credits")).toBe("1");
  expect(attr(tool, "langfuse.observation.input")).toContain("changelog");

  // LANGFUSE_CAPTURE_IO is unset, so no outputs are recorded.
  for (const span of spans) {
    expect(attr(span, "langfuse.observation.output")).toBeUndefined();
  }
});

test("job tags are sent with the span", async () => {
  await traceStep({ id: "job_tagged", tags: ["eval-demo"] }, "verify", () =>
    Promise.resolve(),
  );
  await flushTracing();
  const traceId = await jobTraceId("job_tagged");
  const span = exporter
    .getFinishedSpans()
    .find((s) => s.spanContext().traceId === traceId);
  expect(span?.attributes["langfuse.trace.tags"]).toEqual(["eval-demo"]);
});

test("a failing step still rethrows", async () => {
  await expect(
    traceStep(job, "verify", () => Promise.reject(new Error("boom"))),
  ).rejects.toThrow("boom");
});
