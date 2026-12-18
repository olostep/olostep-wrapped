"use client";

// Live crew overlay for the story: what each research agent is doing right now
// (pushed over SSE by useResearchRun), follow-ups shown as leads of the agent
// that spawned them, and the newest finding as a ticker line.
import { useId, useState } from "react";

import type { Run } from "./research";

type Task = Run["tasks"][number];

// Agents added in lib/pipeline/agents.ts sort between these and the editor.
const ORDER = [
  "scout",
  "discovery",
  "product",
  "people",
  "events",
  "media",
  "history",
];
const STAGE: Record<string, string> = {
  resolve: "finding the company",
  scout: "finding the company",
  dispatch: "researching",
  "review-gaps": "following leads",
  verify: "checking facts",
  write: "writing the tracks",
  done: "done",
  failed: "stopped",
};

function rank(task: Task) {
  const i = ORDER.indexOf(task.id);
  return task.id === "editor" ? 99 : i < 0 ? 50 : i;
}

export default function AgentCrew({ run }: { run: Run | null }) {
  const id = useId();
  const finished = !!run?.result;
  // Open by default only where the story's text leaves room; folds away once the record is out.
  const [wide] = useState(
    () =>
      typeof window !== "undefined" &&
      matchMedia("(min-width: 1024px)").matches,
  );
  const [choice, setChoice] = useState<{ finished: boolean; open: boolean }>();
  const open = choice?.finished === finished ? choice.open : wide && !finished;
  // Nothing to credit on a finished run without agents (the sample record).
  if (!run || (finished && !run.tasks.length)) return null;

  const agents = run.agents ?? [];
  const stateOf = (taskId: string) =>
    agents.find((a) => a.taskId === taskId && a.status === "running") ??
    agents.find((a) => a.taskId === taskId);
  // An agent pushed before the task list caught up (a follow-up that just started).
  const tasks: Task[] = [...run.tasks];
  for (const a of agents)
    if (a.taskId && !tasks.some((t) => t.id === a.taskId))
      tasks.push({
        id: a.taskId,
        agent: a.agent,
        status: a.status,
        parentTaskId: null,
        question: null,
        findings: 0,
        sources: 0,
      });
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rootOf = (task: Task) => {
    let t = task;
    for (let hops = 0; t.parentTaskId && hops < 20; hops++)
      t = byId.get(t.parentTaskId) ?? t;
    return t;
  };
  const statusOf = (t: Task) => stateOf(t.id)?.status ?? t.status;
  const crew = tasks
    .filter((t) => rootOf(t) === t)
    .sort((a, b) => rank(a) - rank(b))
    .map((t) => ({
      ...t,
      status: statusOf(t),
      activity: stateOf(t.id)?.activity ?? null,
      leads: tasks
        .filter((l) => l !== t && rootOf(l) === t)
        .map((l) => ({ ...l, status: statusOf(l) })),
    }));
  const atWork = tasks.filter((t) => statusOf(t) === "running").length;
  const found = tasks.reduce((sum, t) => sum + t.findings, 0);
  const latest = finished
    ? undefined
    : run.findings?.find((f) => f.status !== "rejected");
  const summary = finished
    ? `${tasks.length} agents · ${found} found`
    : atWork
      ? `${atWork} at work`
      : "warming up";

  return (
    <aside
      aria-label="Research agents"
      onClick={(event) => event.stopPropagation()}
      className={`absolute top-[1.85rem] right-4 z-20 overflow-hidden rounded-2xl border border-cream/15 bg-wax/80 text-cream shadow-[0_20px_50px_-24px_rgba(0,0,0,0.7)] backdrop-blur-md transition-[width] sm:top-[2.4rem] sm:right-8 ${open ? "w-[min(21rem,calc(100vw-2rem))]" : "w-max"}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setChoice({ finished, open: !open })}
        className="flex w-full cursor-pointer items-center gap-2.5 py-2.5 pr-3 pl-3.5 text-left hover:bg-cream/5"
      >
        <span
          aria-hidden
          className={`size-2 shrink-0 rounded-full ${finished ? "bg-blue-300" : "gh-blink bg-cream"}`}
        />
        <span className="font-display text-[15px] leading-none font-bold tracking-tight">
          Session crew
        </span>
        <span
          aria-live="polite"
          className="flex-1 font-tape text-[10px] tracking-[0.12em] whitespace-nowrap text-cream/60 uppercase"
        >
          {summary}
        </span>
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id={id} className="gh-fade border-t border-cream/10">
          <ul className="max-h-[calc(100dvh-14rem)] overflow-y-auto px-3.5 py-1.5">
            {crew.length === 0 && (
              <li className="py-2 font-tape text-[11px] text-cream/55">
                Calling the crew in…
              </li>
            )}
            {crew.map((t) => {
              const done = t.status === "done";
              const running = t.status === "running";
              const followed = t.leads.filter((l) => l.status === "done");
              return (
                <li
                  key={t.id}
                  className={`grid grid-cols-[0.875rem_1fr_auto] items-baseline gap-x-2.5 py-1.5 ${t.status === "failed" ? "opacity-45" : ""}`}
                >
                  <span className="flex h-3 items-end justify-center self-center">
                    {running ? (
                      <Eq />
                    ) : (
                      <span
                        className={`size-1.5 rounded-full ${done ? "bg-blue-300" : t.status === "failed" ? "bg-red-400" : "ring-1 ring-cream/35"}`}
                      />
                    )}
                  </span>
                  <span
                    className={`truncate text-[13px] font-medium capitalize ${running ? "" : "text-cream/75"}`}
                  >
                    {t.agent}
                  </span>
                  <span
                    key={t.status}
                    className="gh-fade font-tape text-[10px] tracking-[0.08em] text-cream/55 uppercase"
                  >
                    {done
                      ? t.findings
                        ? `${t.findings} found`
                        : "done"
                      : t.status === "failed"
                        ? "stopped"
                        : running
                          ? ""
                          : "waiting"}
                  </span>
                  {running && t.activity && (
                    <span className="col-start-2 col-end-4 truncate font-tape text-[11px] text-blue-200">
                      {t.activity}
                    </span>
                  )}
                  {t.leads
                    .filter((l) => l.status === "running")
                    .map((l) => (
                      <span
                        key={l.id}
                        title={l.question ?? undefined}
                        className="col-start-2 col-end-4 truncate font-tape text-[11px] text-cream/70"
                      >
                        ↳ {l.agent} lead
                        {l.question ? `: ${l.question}` : ""}
                      </span>
                    ))}
                  {followed.length > 0 && (
                    <span className="col-start-2 col-end-4 font-tape text-[10px] text-cream/45">
                      {followed.length} lead{followed.length > 1 ? "s" : ""}{" "}
                      followed ·{" "}
                      {followed.reduce((sum, l) => sum + l.findings, 0)} found
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {latest && (
            <a
              key={latest.id}
              href={latest.sources[0]?.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`gh-fade block border-t border-cream/10 px-3.5 py-2.5 hover:bg-cream/5 ${latest.urgent ? "bg-red-500/20" : ""}`}
            >
              <span className="flex items-center gap-2 font-tape text-[10px] tracking-[0.14em] text-cream/60 uppercase">
                {latest.urgent ? (
                  <span
                    title="Flagged urgent: passed to every agent on this company"
                    className="rounded-full bg-red-500 px-1.5 py-px text-white"
                  >
                    Urgent
                  </span>
                ) : (
                  <span className="text-blue-200">Just found</span>
                )}
                {latest.agent}
              </span>
              <span className="mt-1 line-clamp-2 text-[12.5px] leading-snug">
                {latest.topic === "turning-point" &&
                latest.status !== "verified"
                  ? "Checking the source for a possible turning point…"
                  : latest.headline}
              </span>
            </a>
          )}
          <p className="border-t border-cream/10 px-3.5 py-2 font-tape text-[10px] tracking-[0.1em] text-cream/50 uppercase">
            {run.pages} pages · {run.sites} sites ·{" "}
            {STAGE[run.stage] ?? run.stage}
          </p>
        </div>
      )}
    </aside>
  );
}

function Eq() {
  return (
    <span aria-hidden className="flex h-3 w-3.5 items-end gap-[2px]">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="gh-eq w-[3px] rounded-full bg-blue-200"
          style={{ animationDelay: `${i * -0.27}s` }}
        />
      ))}
    </span>
  );
}
