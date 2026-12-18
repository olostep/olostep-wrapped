// Langfuse tracing for the research pipeline. See "Tracing" in PIPELINE.md.
//
// One trace per Job. The trace ID is derived from the job ID, so observations
// written by separate Inngest invocations (each step is its own invocation,
// often on another machine) land in the same trace.
//
// Off unless LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set: the helpers
// then just run `fn`. Inputs and outputs are recorded only with
// LANGFUSE_CAPTURE_IO=1.
//
// Model calls are plain HTTP (lib/pipeline/model.ts), so they are traced by
// hand with traceGeneration. If the Vercel AI SDK (`ai` 7.x) is adopted, use
// @langfuse/vercel-ai-sdk's LangfuseVercelAiSdkIntegration instead.
import "server-only";
import { LangfuseClient } from "@langfuse/client";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import {
  createTraceId,
  propagateAttributes,
  startActiveObservation,
  type LangfuseSpanAttributes,
} from "@langfuse/tracing";
import { trace, type SpanContext } from "@opentelemetry/api";
import type { SpanExporter } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import type { Agent } from "./contracts";
import { env } from "./env";

/** `tags` label the job's trace in Langfuse; pass the same ones on every call. */
export type TracedJob = { id: string; tags?: string[] };

export type TracedTask = {
  id: string;
  agent: Agent;
  question: string;
  parentTaskId?: string | null;
};

export type OrchestratorStage =
  "resolve" | "dispatch" | "review-gaps" | "verify" | "write";

/** What `fn` receives: add metadata (credits, counts) or an explicit output. */
export type Observation = {
  update(attributes: LangfuseSpanAttributes): unknown;
};

type State = { provider: NodeTracerProvider; client: LangfuseClient | null };

// instrumentation.ts and the route handlers can be bundled as separate module
// instances, so the state lives on globalThis, not in a module variable.
const globals = globalThis as { __wrappedTracing?: State };

const captureIo = env.LANGFUSE_CAPTURE_IO === "1";

/**
 * Starts tracing. Called once from instrumentation.ts; does nothing without
 * the Langfuse keys. Tests pass an in-memory `exporter` instead of keys.
 */
export function initTracing(opts: { exporter?: SpanExporter } = {}): void {
  if (globals.__wrappedTracing) return;
  const hasKeys = Boolean(env.LANGFUSE_PUBLIC_KEY && env.LANGFUSE_SECRET_KEY);
  if (!hasKeys && !opts.exporter) return;

  const connection = {
    publicKey: env.LANGFUSE_PUBLIC_KEY,
    secretKey: env.LANGFUSE_SECRET_KEY,
    baseUrl: env.LANGFUSE_BASE_URL,
  };
  const provider = new NodeTracerProvider({
    spanProcessors: [
      new LangfuseSpanProcessor({
        ...connection,
        environment: env.NODE_ENV,
        ...(opts.exporter
          ? { exporter: opts.exporter, exportMode: "immediate" as const }
          : {}),
      }),
    ],
  });
  // Global, so nested helpers share context and the AI SDK integration can
  // find the provider later.
  provider.register();
  globals.__wrappedTracing = {
    provider,
    client: hasKeys ? new LangfuseClient(connection) : null,
  };
}

/** True when scores and spans are really sent to Langfuse. */
export function tracingEnabled(): boolean {
  return Boolean(globals.__wrappedTracing?.client);
}

/** The Langfuse trace ID of a job. Same job ID, same trace, on any machine. */
export function jobTraceId(jobId: string): Promise<string> {
  return createTraceId(jobId);
}

async function observe<T>(
  job: TracedJob | null,
  name: string,
  asType: "span" | "agent" | "tool",
  attributes: LangfuseSpanAttributes,
  fn: (observation: Observation) => Promise<T>,
): Promise<T> {
  const noop: Observation = { update: () => undefined };
  if (!globals.__wrappedTracing) return fn(noop);

  let parentSpanContext: SpanContext | undefined;
  const jobId = job?.id;
  if (jobId) {
    const traceId = await jobTraceId(jobId);
    // Already inside this job's trace in this invocation: nest under the
    // active observation. Otherwise attach to the job's trace root. No span
    // with the root's ID is ever exported; Langfuse shows its children at the
    // top level of the trace.
    if (trace.getActiveSpan()?.spanContext().traceId !== traceId) {
      parentSpanContext = {
        traceId,
        spanId: traceId.slice(0, 16),
        traceFlags: 1,
        isRemote: true,
      };
    }
  }

  const run = async (observation: Observation): Promise<T> => {
    observation.update(attributes);
    const result = await fn(observation);
    if (captureIo) observation.update({ output: result });
    return result;
  };
  const start = (): Promise<T> => {
    const opts = { parentSpanContext };
    if (asType === "agent") {
      return startActiveObservation(name, run, { ...opts, asType });
    }
    if (asType === "tool") {
      return startActiveObservation(name, run, { ...opts, asType });
    }
    return startActiveObservation(name, run, opts);
  };
  if (!jobId) return start();
  return propagateAttributes(
    {
      traceName: "wrapped-job",
      sessionId: jobId,
      metadata: { jobId },
      tags: job.tags,
    },
    start,
  );
}

/** One "agent" observation per Task, named after its agent. */
export function traceTask<T>(
  job: TracedJob,
  task: TracedTask,
  fn: (observation: Observation) => Promise<T>,
): Promise<T> {
  return observe(
    job,
    task.agent,
    "agent",
    {
      metadata: {
        taskId: task.id,
        parentTaskId: task.parentTaskId ?? null,
        question: task.question,
      },
    },
    fn,
  );
}

/** A span for an orchestrator stage. */
export function traceStep<T>(
  job: TracedJob,
  name: OrchestratorStage,
  fn: (observation: Observation) => Promise<T>,
): Promise<T> {
  return observe(job, name, "span", {}, fn);
}

/**
 * A "tool" observation, for the shared Olostep adapter. It takes no job: it
 * nests under the traceTask or traceStep it is called from. `input` is the
 * request description (endpoint, target URL), so it is always recorded. The
 * returned content is recorded only with LANGFUSE_CAPTURE_IO=1; report
 * credits with `tool.update({ metadata: { credits } })`.
 */
export function traceTool<T>(
  name: string,
  input: Record<string, unknown>,
  fn: (observation: Observation) => Promise<T>,
): Promise<T> {
  return observe(null, name, "tool", { input }, fn);
}

export type GenerationUsage = {
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  /** What the provider says the call cost, in USD. */
  cost?: number | null;
};

/** What `fn` hands back to traceGeneration: its result, plus what to record. */
export type GenerationResult<T> = {
  result: T;
  /** The model's raw answer. */
  output?: unknown;
  /** As reported in the provider's response. */
  usage?: GenerationUsage;
};

const sizeOf = (value: unknown): number =>
  typeof value === "string"
    ? value.length
    : (JSON.stringify(value ?? null)?.length ?? 0);

/**
 * A "generation" observation for one model call, nested under the task or
 * step it is called from. Records the model, token usage and cost. The prompt
 * and the answer are sent only with LANGFUSE_CAPTURE_IO=1; otherwise only
 * their sizes in characters. A failed call is marked ERROR and rethrown.
 */
export async function traceGeneration<T>(
  name: string,
  call: { model: string; input: unknown },
  fn: () => Promise<GenerationResult<T>>,
): Promise<T> {
  if (!globals.__wrappedTracing) return (await fn()).result;
  const inputChars = sizeOf(call.input);
  return startActiveObservation(
    name,
    async (generation) => {
      generation.update({
        model: call.model,
        metadata: { inputChars },
        ...(captureIo ? { input: call.input } : {}),
      });
      try {
        const { result, output, usage } = await fn();
        const tokens = Object.entries({
          input: usage?.promptTokens,
          output: usage?.completionTokens,
          total: usage?.totalTokens,
        }).flatMap(([key, n]) => (typeof n === "number" ? [[key, n]] : []));
        generation.update({
          metadata: { outputChars: sizeOf(output) },
          usageDetails: Object.fromEntries(tokens) as Record<string, number>,
          ...(typeof usage?.cost === "number"
            ? { costDetails: { total: usage.cost } }
            : {}),
          ...(captureIo ? { output } : {}),
        });
        return result;
      } catch (error) {
        generation.update({
          level: "ERROR",
          statusMessage: error instanceof Error ? error.message : "Failed",
        });
        throw error;
      }
    },
    { asType: "generation" },
  );
}

/** Attaches scores to a job's trace, from any invocation. */
export async function scoreJob(
  jobId: string,
  scores: Record<string, number | string | boolean>,
): Promise<void> {
  const client = globals.__wrappedTracing?.client;
  if (!client) return;
  const traceId = await jobTraceId(jobId);
  for (const [name, value] of Object.entries(scores)) {
    // A stable ID makes a retried Inngest step overwrite its score.
    const score = { id: `${traceId}-${name}`, traceId, name };
    if (typeof value === "boolean") {
      client.score.create({
        ...score,
        value: value ? 1 : 0,
        dataType: "BOOLEAN",
      });
    } else {
      client.score.create({ ...score, value });
    }
  }
}

/**
 * Sends everything buffered. Call at the end of every Inngest step: the
 * invocation can be frozen as soon as it returns. Never throws.
 */
export async function flushTracing(): Promise<void> {
  const state = globals.__wrappedTracing;
  if (!state) return;
  const flushScores = async (): Promise<void> => {
    // While a batch is in flight, flush() only waits for that batch: scores
    // queued after it started stay queued. The second call sends those.
    await state.client?.flush();
    await state.client?.flush();
  };
  await Promise.allSettled([state.provider.forceFlush(), flushScores()]);
}
