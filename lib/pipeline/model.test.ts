import { InMemorySpanExporter } from "@opentelemetry/sdk-trace-base";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { flushTracing, initTracing, jobTraceId, traceTask } from "../tracing";
import { generate } from "./model";

const exporter = new InMemorySpanExporter();
initTracing({ exporter });

const answer = z.object({ company: z.string() });
const task = {
  id: "product",
  agent: "product" as const,
  question: "What launched?",
};

function mockProvider(body: unknown, status = 200) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(Response.json(body, { status })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  exporter.reset();
});

test("generate() records a generation under its task with model and usage", async () => {
  const fetchMock = mockProvider({
    choices: [{ message: { content: '{"company":"Acme"}' } }],
    usage: {
      prompt_tokens: 120,
      completion_tokens: 30,
      total_tokens: 150,
      cost: 0.0004,
    },
  });
  const job = { id: "job_generation" };

  const result = await traceTask(job, task, () =>
    generate(
      answer,
      "Name the company.",
      { secret: "page text" },
      AbortSignal.timeout(5000),
      "product",
    ),
  );
  await flushTracing();

  // The shape the pipeline reads is unchanged.
  expect(result).toEqual({ value: { company: "Acme" }, tokens: 150 });
  expect(fetchMock).toHaveBeenCalledOnce();

  const spans = exporter.getFinishedSpans();
  const agent = spans.find(
    (s) => s.attributes["langfuse.observation.type"] === "agent",
  );
  const generation = spans.find(
    (s) => s.attributes["langfuse.observation.type"] === "generation",
  );
  expect(generation?.name).toBe("product");
  expect(generation?.spanContext().traceId).toBe(await jobTraceId(job.id));
  expect(generation?.parentSpanContext?.spanId).toBe(
    agent?.spanContext().spanId,
  );

  const attributes = generation?.attributes ?? {};
  expect(attributes["langfuse.observation.model.name"]).toBe(
    "openai/gpt-4.1-mini",
  );
  expect(
    JSON.parse(String(attributes["langfuse.observation.usage_details"])),
  ).toEqual({ input: 120, output: 30, total: 150 });
  expect(
    JSON.parse(String(attributes["langfuse.observation.cost_details"])),
  ).toEqual({ total: 0.0004 });

  // LANGFUSE_CAPTURE_IO is unset: sizes only, no prompt and no answer.
  expect(attributes["langfuse.observation.input"]).toBeUndefined();
  expect(attributes["langfuse.observation.output"]).toBeUndefined();
  expect(
    Number(attributes["langfuse.observation.metadata.inputChars"]),
  ).toBeGreaterThan(50);
  expect(attributes["langfuse.observation.metadata.outputChars"]).toBe("18");
  expect(JSON.stringify(attributes)).not.toContain("page text");
});

test("a failed model call is marked ERROR and rethrown", async () => {
  mockProvider({ error: "bad request" }, 400);
  await expect(
    generate(answer, "Name the company.", {}, AbortSignal.timeout(5000)),
  ).rejects.toThrow("Provider HTTP 400");
  await flushTracing();

  const [generation] = exporter.getFinishedSpans();
  expect(generation?.name).toBe("llm");
  expect(generation?.attributes["langfuse.observation.level"]).toBe("ERROR");
  expect(generation?.attributes["langfuse.observation.status_message"]).toBe(
    "Provider HTTP 400",
  );
});
