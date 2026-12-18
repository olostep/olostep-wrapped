"use client";
import { useEffect, useState } from "react";
import type { Card } from "../lib/contracts";
import type { AgentState, BoardEvent, Finding } from "../lib/pipeline/board";
import { TOPICS } from "../lib/topics";

const upsert = <T extends { id: string }>(list: T[] = [], row: T) => [
  row,
  ...list.filter((x) => x.id !== row.id),
];

export type Run = {
  pages: number;
  sites: number;
  domain: string;
  company: string;
  stage: string;
  result: string | null;
  reason?: string;
  scout: {
    company: string;
    summary: string;
    competitors: { name: string; domain: string; reason: string }[];
  } | null;
  tasks: {
    id: string;
    agent: string;
    status: string;
    parentTaskId: string | null;
    question: string | null;
    findings: number;
    sources: number;
  }[];
  /** The shared board, newest first; pushed rows are applied as they land. */
  findings?: Finding[];
  /** Each agent run with what it is doing now. */
  agents?: AgentState[];
  albumTitle?: string;
  cards: (Pick<Card, "headline" | "copy" | "beat" | "contrast"> & {
    eventDate?: string;
    sources: string[];
  })[];
};
const labels: Record<string, string> = {
  resolve: "Discovering your company",
  dispatch: "Researching milestones",
  "review-gaps": "Following leads",
  verify: "Checking the evidence",
  write: "Writing your recap",
  done: "Research complete",
  failed: "Research interrupted",
};
const order = [
  "scout",
  "discovery",
  "product",
  "people",
  "events",
  "media",
  "history",
  "extra",
  "follow",
  "editor",
];

function taskOrder(task: Run["tasks"][number]) {
  const i = order.indexOf(task.id.split("-")[0]!);
  // Agents added in lib/pipeline/agents.ts run beside the researchers.
  return i < 0 ? order.indexOf("extra") - 0.5 : i;
}

// Starts a job (or resumes `resume`) and polls it. Shared by every experiment's UI.
// `query` adds parameters to the URL written for the job, e.g. which experiment shows it.
export function useResearchRun(
  domain: string,
  resume: string,
  query: Record<string, string> = {},
) {
  const extra = new URLSearchParams(query).toString();
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    // The database pushes every change (GET /api/wrap/events); polling stays as a slow fallback.
    let events: EventSource | undefined;
    let soon = false;
    function listen() {
      if (events || !id) return;
      events = new EventSource("/api/wrap/events?id=" + encodeURIComponent(id));
      events.onmessage = (message: MessageEvent<string>) => {
        const event = JSON.parse(message.data) as BoardEvent;
        const row = event.data;
        if (row) {
          setRun((run) =>
            !run
              ? run
              : event.kind === "wrapped_findings"
                ? { ...run, findings: upsert(run.findings, row as Finding) }
                : { ...run, agents: upsert(run.agents, row as AgentState) },
          );
          // Pushed rows are complete; only a finished agent changes the task list.
          if (event.kind === "wrapped_findings" || event.status === "running")
            return;
        }
        if (soon) return;
        soon = true;
        clearTimeout(timer);
        timer = setTimeout(() => {
          soon = false;
          void update();
        }, 400);
      };
    }
    let id = resume || new URLSearchParams(location.search).get("job");
    async function update() {
      try {
        if (!id) {
          const r = await fetch("/api/wrap", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ domain }),
            signal: controller.signal,
          });
          if (!r.ok) {
            if (!controller.signal.aborted)
              setError(
                r.status === 400
                  ? "Enter a public company domain."
                  : "Could not start research. Try again.",
              );
            return;
          }
          id = ((await r.json()) as { id: string }).id;
          if (controller.signal.aborted) return;
          history.replaceState(
            null,
            "",
            "/?" +
              new URLSearchParams({ domain, job: String(id) }).toString() +
              (extra ? "&" + extra : ""),
          );
        }
        const r = await fetch(
          "/api/wrap?id=" + encodeURIComponent(String(id)),
          { signal: controller.signal, cache: "no-store" },
        );
        if (!r.ok) throw Error();
        const data = (await r.json()) as Run;
        if (controller.signal.aborted) return;
        setRun(data);
        failures = 0;
        if (data.result) events?.close();
        else {
          listen();
          clearTimeout(timer);
          timer = setTimeout(
            () => void update(),
            events?.readyState === EventSource.OPEN ? 15000 : 2500,
          );
        }
      } catch {
        if (controller.signal.aborted) return;
        if (id && ++failures < 4) timer = setTimeout(() => void update(), 3000);
        else setError("Could not load progress. Try again.");
      }
    }
    timer = setTimeout(() => void update(), 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
      events?.close();
    };
  }, [domain, resume, retry, extra]);
  return {
    run,
    error,
    retry: () => {
      setError("");
      setRetry((n) => n + 1);
    },
  };
}

export function Research({
  domain,
  resume,
}: {
  domain: string;
  resume: string;
}) {
  const { run, error, retry } = useResearchRun(domain, resume, {
    exp: "wrapped",
  });
  const tasks = [...(run?.tasks ?? [])].sort(
    (a, b) => taskOrder(a) - taskOrder(b),
  );
  const finished = tasks.filter((t) =>
    ["done", "failed"].includes(t.status),
  ).length;
  const count = tasks.reduce((sum, t) => sum + t.findings, 0);
  const complete = run?.result === "complete";
  return (
    <section
      aria-label="Company research"
      className="w-full min-w-0 rounded-2xl border border-gray-200 bg-beige p-6 text-gray-900 shadow-sm"
    >
      <p className="break-all font-mono text-xs uppercase tracking-widest text-brand">
        {run?.domain ?? domain}
      </p>
      <h2
        className="mt-2 break-words font-display text-3xl font-bold"
        aria-live="polite"
      >
        {error ||
          (complete
            ? run.company + " Wrapped"
            : run?.result === "insufficient-evidence"
              ? "Not enough evidence"
              : (labels[run?.stage ?? ""] ?? "Starting research…"))}
      </h2>
      {error && (
        <button className="mt-4 text-brand underline" onClick={retry}>
          Retry
        </button>
      )}
      {run?.reason && (
        <p className="mt-3 text-sm text-secondary">{run.reason}</p>
      )}
      {run?.scout && (
        <div className="mt-4 border-t border-gray-200 pt-4">
          <p className="text-sm">{run.scout.summary}</p>
          {run.scout.competitors.length > 0 && (
            <>
              <h3 className="mt-3 text-xs font-semibold uppercase tracking-widest text-secondary">
                Up against
              </h3>
              <ul className="mt-1 text-sm">
                {run.scout.competitors.map((c) => (
                  <li key={c.name}>
                    <strong>{c.name}</strong>
                    {c.domain && (
                      <span className="text-secondary"> · {c.domain}</span>
                    )}
                    <span className="block text-xs text-secondary">
                      {c.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {run?.cards.map((card, i) => (
        <article key={i} className="mt-5 border-t border-gray-200 pt-4">
          <h3 className="font-display text-xl leading-tight text-brand">
            {card.headline}
          </h3>
          <p className="my-2 text-sm">{card.copy}</p>
          {card.sources.map((url, k) => (
            <a
              key={k}
              className="mr-3 break-all text-xs text-brand underline"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {new URL(url).hostname} ↗
            </a>
          ))}
        </article>
      ))}
      {run && (
        <details open={!complete} className="mt-5">
          <summary className="cursor-pointer text-sm">
            {finished}/{tasks.length} tasks finished · {count} findings
            <span className="block text-xs text-secondary">
              {run.pages} distinct pages across {run.sites} sites
            </span>
          </summary>
          <ul className="mt-3 divide-y divide-black/10">
            {tasks.map((t) => (
              <li key={t.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="capitalize">
                    {t.id.startsWith("extra-")
                      ? "Quarterly · "
                      : t.parentTaskId
                        ? (tasks.find((parent) => parent.id === t.parentTaskId)
                            ?.agent ?? t.parentTaskId) + " → "
                        : ""}
                    {t.agent}
                  </strong>
                  <span
                    className={`text-xs ${t.status === "failed" ? "text-red-700" : t.status === "running" ? "motion-safe:animate-pulse text-brand" : "text-secondary"}`}
                  >
                    {t.status}
                  </span>
                </div>
                {t.question && (
                  <p className="break-words text-xs text-secondary">
                    {t.question}
                  </p>
                )}
                {run.agents?.find(
                  (a) => a.taskId === t.id && a.status === "running",
                )?.activity && (
                  <p className="text-xs text-brand">
                    {
                      run.agents.find(
                        (a) => a.taskId === t.id && a.status === "running",
                      )?.activity
                    }
                  </p>
                )}
                {t.status === "done" &&
                  t.agent !== "editor" &&
                  t.agent !== "scout" && (
                    <p className="text-xs text-secondary">
                      {t.sources} pages · {t.findings} findings
                    </p>
                  )}
                {t.agent === "scout" && t.status === "running" && (
                  <p className="text-xs text-secondary">
                    Homepage · Google · Alternatives
                  </p>
                )}
                {t.agent === "discovery" && t.status === "running" && (
                  <p className="text-xs text-secondary">
                    Google search · Website scrape · Web research
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!run?.findings?.length && (
        <details open={!complete} className="mt-5">
          <summary className="cursor-pointer text-sm">
            Live board · newest {run.findings.length} findings
          </summary>
          <ul className="mt-3 divide-y divide-black/10">
            {run.findings.map((f) => (
              <li key={f.id} className="py-2.5 text-sm">
                <p className="text-xs text-secondary">
                  {f.urgent && (
                    <strong className="mr-1 text-red-700">Urgent ·</strong>
                  )}
                  <span title={TOPICS[f.topic]}>{f.topic}</span> · {f.agent} ·{" "}
                  {f.happenedFrom === f.happenedTo
                    ? f.happenedFrom
                    : f.happenedFrom + " to " + f.happenedTo}
                </p>
                {f.sources[0] ? (
                  <a
                    className="break-words underline decoration-black/20"
                    href={f.sources[0].url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {f.headline}
                  </a>
                ) : (
                  f.headline
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
