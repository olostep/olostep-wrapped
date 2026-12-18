import { setTimeout as delay } from "node:timers/promises";
import { traceTask, traceStep, flushTracing } from "../tracing";
import { env } from "../env";
import { roles, research } from "./research";
import { edit } from "./editor";
import {
  claim,
  finish,
  setup,
  type Lease,
  type State,
  type Work,
} from "./store";

type Specialist = keyof typeof roles;
const bySignal: Record<string, Specialist> = {
  product: "product",
  growth: "media",
  events: "events",
  hiring: "people",
  media: "media",
  partners: "media",
  website: "history",
};

function stop(job: State, reason: string, failed = false): Work[] {
  job.reason = reason;
  job.result = failed ? "failed" : "insufficient-evidence";
  job.stage = failed ? "failed" : "done";
  return [];
}

export function advance(
  job: State,
  task: Work,
  last: boolean,
  result?: Awaited<ReturnType<typeof research>>,
  onlyHistory = false,
): Work[] {
  job.remainingCredits--;
  if (result) job.reports[task.id] = result.report;
  if (task.agent === "discovery") {
    if (!result) return stop(job, "Discovery incomplete. Retry the job.", true);
    job.screening = result.screening;
    job.company = result.company;
    const { route, signals } = result.screening;
    if (route === "excluded" || route === "skip")
      return stop(job, result.exclusion || "Screening score below three");
    job.stage = "dispatch";
    const agents =
      route === "full"
        ? (Object.keys(roles) as Specialist[])
        : [...new Set(signals.map((s) => bySignal[s] ?? "media"))];
    return agents.map((agent) => ({
      id: agent,
      agent,
      question: roles[agent][1],
      parentTaskId: null,
    }));
  }
  if (!last && !onlyHistory) return [];
  if (job.stage === "dispatch") {
    const next: Work[] = [];
    const seen = new Set<string>();
    // Give specialist handoffs priority over discovery's initial guesses.
    const reports = Object.entries(job.reports).sort(
      ([a], [b]) => Number(a === "discovery") - Number(b === "discovery"),
    );
    for (const [parentTaskId, report] of reports) {
      for (const { agent, query } of report.leads) {
        if (
          seen.has(query.toLowerCase()) ||
          agent === "discovery" ||
          !Object.hasOwn(roles, agent)
        )
          continue;
        seen.add(query.toLowerCase());
        next.push({
          id: "follow-" + next.length,
          agent,
          question: query,
          parentTaskId,
        });
        if (next.length === 2) break;
      }
      if (next.length === 2) break;
    }
    if (next.length) {
      job.stage = "review-gaps";
      return next;
    }
  }
  if (!last) return [];
  job.stage = "verify";
  return [
    {
      agent: "editor",
      id: "editor",
      question: "Verify and write",
      parentTaskId: null,
    },
  ];
}

export async function execute(work: Lease) {
  const { job, task } = work;
  const signal = AbortSignal.timeout(120000);
  try {
    if (work.attempts > 3) throw new Error("Too many interrupted attempts");
    if (task.agent === "editor") {
      const output = await traceStep(job, "verify", () => edit(job, signal));
      await traceStep(job, "write", () =>
        finish(work, (state) => {
          state.remainingCredits--;
          state.reports = output.reports;
          state.reports.editor = {
            evidence: [],
            leads: [],
            sources: [],
            tokens: output.tokens,
          };
          if (
            output.cards.length < 3 &&
            state.failedTasks?.some((id) => id !== "history")
          )
            return stop(state, "Research incomplete. Retry the job.", true);
          if (output.cards.length < 3)
            return stop(
              state,
              "Fewer than three distinct verified achievements",
            );
          state.cards = output.cards;
          state.result = "complete";
          state.stage = "done";
          return [];
        }),
      );
    } else {
      const result = await traceTask(job, { ...task, agent: task.agent }, () =>
        research(job, task, signal),
      );
      await finish(work, (state, last, onlyHistory) =>
        advance(state, task, last, result, onlyHistory),
      );
    }
  } catch {
    await finish(
      work,
      (state, last, onlyHistory) =>
        task.agent === "editor"
          ? stop(state, "Verification failed", true)
          : advance(state, task, last, undefined, onlyHistory),
      true,
    );
  } finally {
    await flushTracing();
  }
}

export async function prepare() {
  if (!env.OPENROUTER_API_KEY || !env.DATABASE_URL)
    throw new Error("Set OPENROUTER_API_KEY and DATABASE_URL");
  await setup();
}

// One poller per process, batching work instead of opening a connection per job.
export async function runWorker(signal: AbortSignal, jobId?: string) {
  const active = new Set<Promise<void>>();
  while (!signal.aborted) {
    try {
      if (active.size < 48) {
        const batch = await claim(48 - active.size, jobId);
        for (const lease of batch) {
          const pending = execute(lease)
            .catch(() => console.error("Research task interrupted"))
            .finally(() => active.delete(pending));
          active.add(pending);
        }
      }
    } catch {
      console.error("Research queue unavailable");
      await delay(2000);
    }
    await delay(active.size ? 250 : 1000);
  }
  await Promise.all(active);
}

// Development hot reload can add routes after instrumentation has run.
export function ensureWorker() {
  const globals = globalThis as { wrappedWorkerReady?: Promise<void> };
  return (globals.wrappedWorkerReady ??= prepare()
    .then(() => {
      void runWorker(new AbortController().signal);
    })
    .catch((error: unknown) => {
      delete globals.wrappedWorkerReady;
      throw error;
    }));
}
