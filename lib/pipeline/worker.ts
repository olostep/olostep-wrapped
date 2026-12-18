import { setTimeout as delay } from "node:timers/promises";
import { traceTask, traceStep, flushTracing } from "../tracing";
import { env } from "../env";
import { roles, research, distinctPages } from "./research";
import { edit } from "./editor";
import { scout } from "./scout";
import { openRun } from "./board";
import { boardAgents, isBoardAgent, toReport } from "./agents";
import {
  claim,
  finish,
  setup,
  type Lease,
  type State,
  type Work,
} from "./store";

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
  // Scout runs beside discovery and spends no research slot.
  if (task.agent !== "scout" && !isBoardAgent(task.agent))
    job.remainingCredits--;
  if (result) job.reports[task.id] = result.report;
  if (task.agent === "discovery") {
    if (!result) return stop(job, "Discovery incomplete. Retry the job.", true);
    job.screening = result.screening;
    job.company = result.company;
    job.founders = result.founders;
    const { route } = result.screening;
    if (route === "excluded" || route === "skip")
      return stop(job, result.exclusion || "Screening score below three");
    job.stage = "dispatch";
    const agents = Object.keys(roles) as (keyof typeof roles)[];
    return [
      ...agents.map((agent) => ({
        id: agent,
        agent,
        question: roles[agent][1],
        parentTaskId: null,
      })),
      // Every agent in agents.ts starts beside the researchers.
      ...(Object.keys(boardAgents) as (keyof typeof boardAgents)[]).map(
        (agent) => ({
          id: agent,
          agent,
          question: boardAgents[agent].question,
          parentTaskId: null,
        }),
      ),
    ];
  }
  if (!last && !onlyHistory) return [];
  if (job.checkCoverage && job.stage === "dispatch") {
    job.checkCoverage = false;
    const count = distinctPages(job.reports).size;
    if (count < 150) {
      // Leave space for six ten-page leads and both archive captures.
      const extraPages = Math.min(46, Math.floor((300 - 60 - 2 - count) / 4));
      return (["product", "people", "events", "media"] as const).map(
        (agent) => ({
          agent,
          id: "extra-" + agent,
          parentTaskId: agent,
          extraPages,
          question: "Search each quarter for additional " + agent + " evidence",
        }),
      );
    }
  }
  if ((job.stage === "dispatch" || job.followUps) && (job.rounds ?? 0) < 3) {
    const used = (job.followUps ??= []);
    const next: Work[] = [];
    const priority = (id: string) =>
      id.startsWith("follow-") ? 0 : id === "discovery" ? 2 : 1;
    const leads = Object.entries(job.reports)
      .sort(([a], [b]) => priority(a) - priority(b))
      .flatMap(([parentTaskId, report]) =>
        report.leads.map((lead) => ({ ...lead, parentTaskId })),
      );
    // Give different specialists first pick before filling spare slots.
    for (const diverse of [true, false]) {
      for (const { agent, query, parentTaskId } of leads) {
        if (next.length >= 2 || next.length + 1 >= job.remainingCredits) break;
        const key = query.trim().toLowerCase().replace(/\s+/g, " ");
        if (
          !Object.hasOwn(roles, agent) ||
          used.includes(key) ||
          (diverse && next.some((t) => t.agent === agent))
        )
          continue;
        next.push({
          id: "follow-" + used.length,
          agent,
          question: query,
          parentTaskId,
        });
        used.push(key);
      }
    }
    if (next.length) {
      job.rounds = (job.rounds ?? 0) + 1;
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
  const signal = AbortSignal.timeout(240000);
  try {
    if (work.attempts > 3) throw new Error("Too many interrupted attempts");
    if (task.agent === "scout") {
      const found = await scout(
        job,
        AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      );
      // If scout finishes last, it still has to move the job on.
      await finish(work, (state, last, onlyHistory) => {
        state.scout = found;
        return state.stage === "resolve"
          ? []
          : advance(state, task, last, undefined, onlyHistory);
      });
    } else if (task.agent === "editor") {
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
            state.failedTasks?.some(
              (id) => id !== "history" && !isBoardAgent(id),
            )
          )
            return stop(state, "Research incomplete. Retry the job.", true);
          if (output.cards.length < 3)
            return stop(
              state,
              "Fewer than three distinct verified achievements",
            );
          state.cards = output.cards;
          state.albumTitle = output.albumTitle;
          state.result = "complete";
          state.stage = "done";
          return [];
        }),
      );
    } else if (isBoardAgent(task.agent)) {
      const run = await openRun({
        agent: task.agent,
        domain: job.domain,
        year: job.year,
        jobId: job.id,
        taskId: task.id,
      });
      try {
        await boardAgents[task.agent].run({ job, run, signal });
      } catch (error) {
        await run
          .finish("failed", {
            error: error instanceof Error ? error.message.slice(0, 300) : "",
          })
          .catch(() => {});
        throw error;
      }
      const report = toReport(task.id, await run.mine());
      await run
        .finish("done", { stats: { findings: report.evidence.length } })
        .catch(() => {});
      await finish(work, (state, last, onlyHistory) => {
        state.reports[task.id] = report;
        return advance(state, task, last, undefined, onlyHistory);
      });
    } else {
      // Without the board (database hiccup) the agent still works from job state.
      const run = await openRun({
        agent: task.agent,
        domain: job.domain,
        year: job.year,
        jobId: job.id,
        taskId: task.id,
        input: { question: task.question, parentTaskId: task.parentTaskId },
      }).catch(() => undefined);
      let result: Awaited<ReturnType<typeof research>>;
      try {
        result = await traceTask(job, { ...task, agent: task.agent }, () =>
          research(job, task, signal, run),
        );
      } catch (error) {
        await run
          ?.finish("failed", {
            error: error instanceof Error ? error.message.slice(0, 300) : "",
          })
          .catch(() => {});
        throw error;
      }
      await run
        ?.finish("done", {
          stats: {
            pages: result.report.sources.length,
            findings: result.report.evidence.length,
            tokens: result.report.tokens,
          },
        })
        .catch(() => {});
      // The job's stage when this task was leased: saving the result and
      // queueing the next round belongs to that stage.
      const stage =
        job.stage === "resolve" || job.stage === "review-gaps"
          ? job.stage
          : "dispatch";
      await traceStep(job, stage, () =>
        finish(work, (state, last, onlyHistory) =>
          advance(state, task, last, result, onlyHistory),
        ),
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

// Leave capacity for up to eight parallel retrieval calls per task. One poller per process, batching work instead of opening a connection per job.
export async function runWorker(signal: AbortSignal, jobId?: string) {
  const active = new Set<Promise<void>>();
  while (!signal.aborted) {
    try {
      if (active.size < 6) {
        const batch = await claim(6 - active.size, jobId);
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
