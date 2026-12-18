import "server-only";
import postgres from "postgres";
import { z } from "zod";
import type { Agent, Card, Evidence, Job } from "../contracts";
import { isDomain, normalizeDomain } from "../domain";
import { env } from "../env";
import type { Scout } from "./scout";
import { setupBoard } from "./board";
import type { BoardAgentId } from "./agents";

export const input = z.object({
  domain: z
    .string()
    .max(512)
    .transform(normalizeDomain)
    .refine(
      (host) =>
        host.length <= 253 &&
        isDomain(host) &&
        /\.[a-z]{2,}$/.test(host) &&
        !/\.(local|internal|localhost|test|invalid)$/.test(host),
    ),
  year: z
    .number()
    .int()
    .min(2000)
    .max(new Date().getUTCFullYear())
    .default(() => new Date().getUTCFullYear()),
});

export type Work = {
  id: string;
  agent: Agent | "editor" | "scout" | BoardAgentId;
  question: string;
  parentTaskId: string | null;
  extraPages?: number;
};
export type Report = {
  evidence: Evidence[];
  leads: { agent: Agent; query: string }[];
  sources: { url: string; screenshotRef: string | null }[];
  tokens: number;
};
export type State = Job & {
  company: string;
  founders?: string[];
  followUps?: string[];
  rounds?: number;
  checkCoverage?: boolean;
  screening?: {
    score: number | null;
    signals: string[];
    route: "excluded" | "skip" | "targeted" | "full";
  };
  reason?: string;
  scout?: Scout;
  failedTasks?: string[];
  reports: Record<string, Report>;
  albumTitle?: string;
  cards: Card[];
};
export type Lease = { job: State; task: Work; lease: string; attempts: number };

function connect() {
  if (!env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  return postgres(env.DATABASE_URL, {
    max: 5,
    connect_timeout: 5,
    idle_timeout: 20,
    onnotice: () => {},
  });
}
const globals = globalThis as { wrappedSql?: ReturnType<typeof connect> };
export function db() {
  return (globals.wrappedSql ??= connect());
}

export async function setup() {
  const sql = db();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(71622026)`;
    await tx`create table if not exists wrapped_jobs (
      id uuid primary key, state jsonb not null, deadline timestamptz, finished boolean not null default false)`;
    await tx`create index if not exists wrapped_active_domain on wrapped_jobs ((state->>'domain'),(state->>'year')) where not finished`;
    // Older installations required a job deadline. Keep historical values intact.
    await tx`alter table wrapped_jobs alter column deadline drop not null`;
    await tx`create table if not exists wrapped_tasks (
      job_id uuid references wrapped_jobs(id) on delete cascade, id text, task jsonb not null,
      available timestamptz not null default now(), lease uuid, attempts integer not null default 0,
      status text not null default 'queued', primary key(job_id,id))`;
    await tx`create index if not exists wrapped_ready on wrapped_tasks(available) where status in ('queued','running')`;
    await setupBoard(tx);
  });
}

async function enqueue(tx: postgres.TransactionSql, id: string, tasks: Work[]) {
  if (tasks.length)
    await tx`insert into wrapped_tasks ${tx(tasks.map((task) => ({ job_id: id, id: task.id, task: tx.json(task) })))}`;
}

export async function startJob(raw: unknown, reuseActive = false) {
  const { domain, year } = input.parse(raw);
  const job: State = {
    id: crypto.randomUUID(),
    domain,
    year,
    stage: "resolve",
    remainingCredits: 17,
    checkCoverage: true,
    result: null,
    company: domain,
    reports: {},
    cards: [],
  };
  const sql = db();
  return sql.begin(async (tx) => {
    if (reuseActive) {
      await tx`select pg_advisory_xact_lock(hashtext(${domain}), ${year})`;
      const [existing] = await tx<
        { id: string }[]
      >`select id from wrapped_jobs where not finished and state->>'domain'=${domain} and state->>'year'=${String(year)} limit 1`;
      if (existing) return existing.id;
    }
    await tx`insert into wrapped_jobs(id,state) values(${job.id},${tx.json(job)})`;
    await enqueue(tx, job.id, [
      {
        id: "scout",
        agent: "scout",
        question: "Homepage, Google and alternatives: find competitors",
        parentTaskId: null,
      },
      {
        id: "discovery",
        agent: "discovery",
        question: "Identify company and screen public activity",
        parentTaskId: null,
      },
    ]);
    return job.id;
  });
}

export async function readJob(id: string) {
  const sql = db();
  const [row] = await sql<
    { state: State }[]
  >`select state from wrapped_jobs where id=${id}`;
  if (!row) return null;
  const tasks = await sql<
    { task: Work; status: string; attempts: number }[]
  >`select task,status,attempts from wrapped_tasks where job_id=${id} order by id`;
  return {
    ...row.state,
    tasks: tasks.map((t) => ({
      ...t.task,
      status: t.status,
      attempts: t.attempts,
    })),
  };
}

// No connection or transaction stays open while a provider is responding.
export async function claim(limit: number, jobId?: string) {
  const sql = db();
  return sql<Lease[]>`with ready as (
    select t.job_id,t.id from wrapped_tasks t join wrapped_jobs j on j.id=t.job_id
    where ${jobId ? sql`t.job_id=${jobId}` : sql`true`} and t.status in ('queued','running') and t.available<=now() and not j.finished
    order by t.available limit ${limit} for update of t skip locked
  ) update wrapped_tasks t set status='running',lease=gen_random_uuid(),
      available=now()+interval '270 seconds',attempts=t.attempts+1
    from ready r,wrapped_jobs j where t.job_id=r.job_id and t.id=r.id and j.id=t.job_id
    returning j.state as job,t.task,t.lease,t.attempts`;
}

// Serialize sibling completions, fence stale workers and enqueue the next round atomically.
export async function finish(
  work: Lease,
  advance: (state: State, last: boolean, onlyHistory: boolean) => Work[],
  failed = false,
) {
  const sql = db();
  await sql.begin(async (tx) => {
    const [row] = await tx<
      { state: State }[]
    >`select state from wrapped_jobs where id=${work.job.id} and not finished for update`;
    if (!row) return;
    // A provider outage can exhaust every call in a batch. Requeue once
    // without advancing the stage or consuming another research slot.
    if (failed && work.attempts === 1 && work.task.agent !== "editor") {
      await tx`update wrapped_tasks set status='queued',lease=null,available=now()+interval '10 seconds'
        where job_id=${work.job.id} and id=${work.task.id} and lease=${work.lease}`;
      return;
    }
    const updated =
      await tx`update wrapped_tasks set status=${failed ? "failed" : "done"},lease=null
      where job_id=${work.job.id} and id=${work.task.id} and lease=${work.lease} returning id`;
    if (!updated.length) return;
    const pending =
      await tx`select id from wrapped_tasks where job_id=${work.job.id} and status in ('queued','running')`;
    const state = row.state;
    if (failed) (state.failedTasks ??= []).push(work.task.id);
    const next = advance(
      state,
      !pending.length,
      pending.length === 1 && pending[0]?.id === "history",
    );
    await enqueue(tx, state.id, next);
    await tx`update wrapped_jobs set state=${tx.json(state)},finished=${state.result !== null} where id=${state.id}`;
  });
}

export async function closeStore() {
  await globals.wrappedSql?.end();
  delete globals.wrappedSql;
}
