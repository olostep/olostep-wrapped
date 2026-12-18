// The shared board: every agent on a company writes its findings here the moment
// they are grounded, and sees what the others found:
// - board() / news(): pull, whenever the agent wants;
// - urgent(): findings another agent flagged `urgent` (its own call), pushed
//   into this run as they land; put them in the next model call's context.
// Postgres NOTIFY announces every change on channel `wrapped_board`; one LISTEN
// per process feeds the agents and the page (GET /api/wrap/events) with the row.
import "server-only";
import type postgres from "postgres";
import type { Topic } from "../topics";
import { db } from "./store";

export type { Topic } from "../topics";
export type Source = {
  url: string;
  quote?: string | null;
  screenshotRef?: string | null;
  retrievedAt?: string;
};
export type NewFinding = {
  topic: Topic;
  headline: string;
  description?: string | null;
  /** Real-world period, inclusive YYYY-MM-DD. One day only when the source names the day. */
  happenedFrom: string;
  happenedTo: string;
  sources: Source[];
  confidence?: number | null;
  /** The writer's call: important enough to interrupt the other agents on this company. */
  urgent?: boolean;
  /** Stable for the same finding, so a resumed run never inserts it twice. */
  fingerprint: string;
};
export type Finding = Omit<NewFinding, "fingerprint"> & {
  id: string;
  agent: string;
  runId: string;
  createdAt: string;
  urgent: boolean;
  status: "unverified" | "verified" | "rejected";
};
/** An agent's live state, for the page. */
export type AgentState = {
  id: string;
  agent: string;
  taskId: string | null;
  status: "queued" | "running" | "done" | "failed";
  /** What it is doing right now, in a few words. */
  activity: string | null;
  startedAt: string;
  finishedAt: string | null;
  stats: Record<string, unknown>;
};
/** `resync`: the listener (re)connected and may have missed events, so reread. */
export type BoardEvent = {
  kind: "wrapped_findings" | "wrapped_agent_runs" | "wrapped_jobs" | "resync";
  id: string;
  domain: string;
  year: number;
  agent?: string;
  run?: string;
  status?: string;
  urgent?: boolean;
  /** The changed row, read once per process. */
  data?: Finding | AgentState;
};

const CHANNEL = "wrapped_board";

/** Tables and the notify trigger; called from setup() under its lock. */
export async function setupBoard(tx: postgres.TransactionSql) {
  await tx`create table if not exists wrapped_agent_runs (
    id uuid primary key default gen_random_uuid(),
    agent text not null,
    domain text not null,
    year integer not null,
    job_id uuid references wrapped_jobs(id) on delete cascade,
    task_id text,
    status text not null default 'running' check (status in ('queued','running','done','failed')),
    attempts integer not null default 1,
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    input jsonb not null default '{}',
    stats jsonb not null default '{}',
    error text,
    trace_id text,
    unique (job_id, task_id))`;
  await tx`alter table wrapped_agent_runs add column if not exists activity text`;
  await tx`create table if not exists wrapped_findings (
    id uuid primary key default gen_random_uuid(),
    domain text not null,
    year integer not null,
    topic text not null,
    agent text not null,
    run_id uuid not null references wrapped_agent_runs(id) on delete cascade,
    created_at timestamptz not null default now(),
    happened_from date not null,
    happened_to date not null,
    headline text not null,
    description text,
    sources jsonb not null,
    confidence real check (confidence between 0 and 1),
    status text not null default 'unverified' check (status in ('unverified','verified','rejected')),
    fingerprint text not null,
    check (happened_to >= happened_from),
    unique (run_id, fingerprint))`;
  // Topics live in lib/topics.ts, so adding one needs no migration.
  await tx`alter table wrapped_findings drop constraint if exists wrapped_findings_topic_check`;
  await tx`alter table wrapped_findings add column if not exists urgent boolean not null default false`;
  await tx`create index if not exists wrapped_findings_company on wrapped_findings (domain, year, created_at)`;
  await tx`create or replace function wrapped_board_notify() returns trigger language plpgsql as $$
    declare r jsonb := to_jsonb(new);
    begin
      perform pg_notify('wrapped_board', jsonb_build_object(
        'kind', tg_table_name, 'id', r->>'id',
        'domain', coalesce(r->>'domain', r->'state'->>'domain'),
        'year', coalesce(r->'year', r->'state'->'year'),
        'agent', r->>'agent', 'run', r->>'run_id', 'status', r->>'status',
        'urgent', coalesce((r->>'urgent')::boolean, false))::text);
      return null;
    end $$`;
  for (const table of [
    "wrapped_findings",
    "wrapped_agent_runs",
    "wrapped_jobs",
  ])
    await tx.unsafe(
      `create or replace trigger ${table}_notify after insert or update on ${table} for each row execute function wrapped_board_notify()`,
    );
}

type FindingRow = {
  id: string;
  agent: string;
  run_id: string;
  created_at: Date;
  status: Finding["status"];
  topic: Topic;
  headline: string;
  description: string | null;
  happened_from: string;
  happened_to: string;
  sources: Source[];
  confidence: number | null;
  urgent: boolean;
};
const toFinding = (r: FindingRow): Finding => ({
  id: r.id,
  agent: r.agent,
  runId: r.run_id,
  createdAt: r.created_at.toISOString(),
  status: r.status,
  topic: r.topic,
  headline: r.headline,
  description: r.description,
  happenedFrom: r.happened_from,
  happenedTo: r.happened_to,
  sources: r.sources,
  confidence: r.confidence,
  urgent: r.urgent,
});
const findingColumns = (sql: postgres.Sql) =>
  sql`id, agent, run_id, created_at, status, topic, headline, description,
    happened_from::text, happened_to::text, sources, confidence, urgent`;

type AgentRow = {
  id: string;
  agent: string;
  task_id: string | null;
  status: AgentState["status"];
  activity: string | null;
  started_at: Date;
  finished_at: Date | null;
  stats: Record<string, unknown>;
};
const toAgent = (r: AgentRow): AgentState => ({
  id: r.id,
  agent: r.agent,
  taskId: r.task_id,
  status: r.status,
  activity: r.activity,
  startedAt: r.started_at.toISOString(),
  finishedAt: r.finished_at?.toISOString() ?? null,
  stats: r.stats,
});
const agentColumns = (sql: postgres.Sql) =>
  sql`id, agent, task_id, status, activity, started_at, finished_at, stats`;

async function readRow(event: BoardEvent) {
  const sql = db();
  if (event.kind === "wrapped_findings") {
    const [row] = await sql<
      FindingRow[]
    >`select ${findingColumns(sql)} from wrapped_findings where id=${event.id}`;
    return row && toFinding(row);
  }
  if (event.kind === "wrapped_agent_runs") {
    const [row] = await sql<
      AgentRow[]
    >`select ${agentColumns(sql)} from wrapped_agent_runs where id=${event.id}`;
    return row && toAgent(row);
  }
  return undefined;
}

// One LISTEN connection per process, fanned out to every subscriber in memory.
type Listener = (event: BoardEvent) => void;
const globals = globalThis as {
  wrappedBoard?: {
    listeners: Map<string, Set<Listener>>;
    ready: Promise<unknown>;
  };
};
const key = (domain: string, year: number) => domain + " " + year;

function hub() {
  return (globals.wrappedBoard ??= (() => {
    const listeners = new Map<string, Set<Listener>>();
    const fanOut = (event: BoardEvent) => {
      for (const fn of listeners.get(key(event.domain, event.year)) ?? [])
        fn(event);
    };
    const ready = db()
      .listen(
        CHANNEL,
        (payload) => {
          let event: BoardEvent;
          try {
            event = JSON.parse(payload) as BoardEvent;
            event.year = Number(event.year);
          } catch {
            return;
          }
          if (!listeners.has(key(event.domain, event.year))) return;
          // Read the changed row once here, not once per subscriber.
          void readRow(event)
            .then((data) => fanOut(data ? { ...event, data } : event))
            .catch(() => fanOut(event));
        },
        () => {
          // Fires on connect and every reconnect: tell everyone to catch up.
          for (const [company, set] of listeners) {
            const [domain = "", year = "0"] = company.split(" ");
            for (const fn of set)
              fn({ kind: "resync", id: "", domain, year: Number(year) });
          }
        },
      )
      .catch(() => {
        delete globals.wrappedBoard; // next subscribe tries again
      });
    return { listeners, ready };
  })());
}

/** Calls `fn` for every change to this company's board, from any process. Returns unsubscribe. */
export function subscribe(domain: string, year: number, fn: Listener) {
  const { listeners } = hub();
  const set = listeners.get(key(domain, year)) ?? new Set();
  listeners.set(key(domain, year), set.add(fn));
  return () => {
    set.delete(fn);
    if (!set.size) listeners.delete(key(domain, year));
  };
}

/** Every finding on a company so far, newest first. */
export async function readBoard(domain: string, year: number, limit = 500) {
  const sql = db();
  const rows = await sql<
    FindingRow[]
  >`select ${findingColumns(sql)} from wrapped_findings
    where domain=${domain} and year=${year} and status<>'rejected' order by created_at desc limit ${limit}`;
  return rows.map(toFinding);
}

/** Live state of every agent run in a job. */
export async function readAgents(jobId: string) {
  const sql = db();
  const rows = await sql<
    AgentRow[]
  >`select ${agentColumns(sql)} from wrapped_agent_runs
    where job_id=${jobId} order by started_at`;
  return rows.map(toAgent);
}

/** Live finding counts per task of a job, for progress while tasks still run. */
export async function findingCounts(jobId: string) {
  const rows = await db()<{ task_id: string; n: number }[]>`
    select r.task_id, count(f.id)::int n from wrapped_agent_runs r
    left join wrapped_findings f on f.run_id=r.id where r.job_id=${jobId} group by r.task_id`;
  return Object.fromEntries(rows.map((r) => [r.task_id, r.n]));
}

export type Run = Awaited<ReturnType<typeof openRun>>;

/**
 * Starts an agent's run on a company, once: a retried task gets the same run
 * back, so its findings are not written twice. Call finish() at the end.
 */
export async function openRun(o: {
  agent: string;
  domain: string;
  year: number;
  jobId: string;
  taskId: string;
  input?: unknown;
}) {
  const sql = db();
  const [row] = await sql<{ id: string }[]>`insert into wrapped_agent_runs
      (agent, domain, year, job_id, task_id, input)
    values (${o.agent}, ${o.domain}, ${o.year}, ${o.jobId}, ${o.taskId}, ${sql.json(o.input ?? {})})
    on conflict (job_id, task_id) do update set status='running', attempts=wrapped_agent_runs.attempts+1, finished_at=null, error=null
    returning id`;
  const id = row!.id;
  const seen = new Set<string>();
  const inbox: Finding[] = [];
  const fromOthers = (all: Finding[]) => all.filter((f) => f.runId !== id);
  const takeUrgent = (all: Finding[]) => {
    for (const f of all)
      if (f.urgent && !seen.has(f.id) && f.runId !== id) {
        seen.add(f.id);
        inbox.push(f);
      }
  };
  // Urgent findings from other agents land in the inbox as they are written.
  const unsubscribe = subscribe(o.domain, o.year, (event) => {
    if (event.kind === "resync")
      void readBoard(o.domain, o.year)
        .then(takeUrgent)
        .catch(() => {});
    else if (event.kind === "wrapped_findings" && event.data)
      takeUrgent([event.data as Finding]);
  });

  return {
    id,
    /** Saves findings now, so other agents and the page see them while this run continues. */
    async add(findings: NewFinding[]) {
      if (!findings.length) return;
      await sql`insert into wrapped_findings ${sql(
        findings.map((f) => ({
          domain: o.domain,
          year: o.year,
          agent: o.agent,
          run_id: id,
          topic: f.topic,
          headline: f.headline,
          description: f.description ?? null,
          happened_from: f.happenedFrom,
          happened_to: f.happenedTo,
          sources: sql.json(f.sources),
          confidence: f.confidence ?? null,
          urgent: f.urgent ?? false,
          fingerprint: f.fingerprint,
        })),
      )} on conflict (run_id, fingerprint) do nothing`;
    },
    /** Tells the page what this agent is doing now, in a few words. */
    async say(activity: string) {
      await sql`update wrapped_agent_runs set activity=${activity.slice(0, 200)} where id=${id}`.catch(
        () => {},
      );
    },
    /** Urgent findings from other agents since the last call. Put them in the next model call. */
    urgent() {
      return inbox.splice(0);
    },
    /** Everything other agents found on this company so far, newest first. */
    async board() {
      return fromOthers(await readBoard(o.domain, o.year));
    },
    /** Other agents' findings this run has not seen yet. Call it whenever it suits the agent, or never. */
    async news() {
      const fresh = fromOthers(await readBoard(o.domain, o.year)).filter(
        (f) => !seen.has(f.id),
      );
      for (const f of fresh) seen.add(f.id);
      return fresh;
    },
    /** This run's own findings. */
    async mine() {
      const rows = await sql<
        FindingRow[]
      >`select ${findingColumns(sql)} from wrapped_findings
        where run_id=${id} order by created_at`;
      return rows.map(toFinding);
    },
    async finish(
      status: "done" | "failed",
      end: { stats?: object; error?: string } = {},
    ) {
      unsubscribe();
      await sql`update wrapped_agent_runs set status=${status}, finished_at=now(), activity=null,
        stats=${sql.json(end.stats ?? {})}, error=${end.error ?? null} where id=${id}`;
    },
  };
}
