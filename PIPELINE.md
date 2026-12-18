# Wrapped research pipeline

A founder enters a company domain. The Postgres worker sends research agents out in parallel, follows promising leads and hands verified highlights to the Wrapped writer.

```text
                      Company domain
                            │
                     Discovery agent
                            │
                     Eligibility screen ── Exclude or skip
                            │
                   Targeted or full research
                            │
                   Research orchestrator ◄───────────┐
                            │                        │
    ┌───────────┬───────────┼───────────┬──────────┐ │
    ▼           ▼           ▼           ▼          ▼ │
 Product      People      Events      Media    History
    │           │           │           │          │ │
    └───────────┴───────────┼───────────┴──────────┘ │
                            ▼                        │
                      Evidence store                 │
                            │                        │
                       Gap analysis ── Follow-ups ──┘
                            │
                       Fact checker ── Fewer than 3 achievements? Stop
                            │
                      Wrapped writer
```

## Company eligibility

The CLI and authenticated API apply this screen. Start with startups, software, hardware, robotics, biotech and consumer brands when testing. Give manufacturers, farms, agencies and local businesses the same scoring rules. Industry, size and name recognition earn no points.

During `resolve`, confirm the domain belongs to the intended business. Mark personal portfolios, directories, government sites and confirmed dormant, shell or holding companies as `excluded`. Record the reason. A quiet website alone cannot establish dormancy. A maker selling their own products can qualify.

Before dispatching the full set of agents, check the company site and search for dated announcements and third-party mentions using the company name, aliases and recap year. Include organizer pages even if the company has no blog. Use the date of the activity in `job.year`. Keep the source, date and supporting excerpt with the job evidence.

| Signal     | Public evidence                                  | Points |
| ---------- | ------------------------------------------------ | -----: |
| `product`  | Product launch or major update                   |      3 |
| `growth`   | Funding, acquisition or expansion                |      3 |
| `events`   | Confirmed conference or exhibition participation |      2 |
| `partners` | Partnership or customer announcement             |      2 |
| `hiring`   | Hiring or team growth                            |      2 |
| `media`    | Award or independent media coverage              |      2 |
| `website`  | Significant website change                       |      1 |

Score each signal once, up to 15 points. Five reposts of one launch earn three product points. An exhibitor list is a lead until participation is confirmed.

| Score | Screening  | Next step                                                        |
| ----- | ---------- | ---------------------------------------------------------------- |
| 0–2   | `skip`     | Stop after a completed search.                                   |
| 3–5   | `targeted` | Run all specialists, focusing searches on the strongest signals. |
| 6–15  | `full`     | Dispatch the full research team, then verify.                    |

Both research paths require **three distinct verified achievements** before `write`. Count separate events individually even though the events signal scores once. A launch covered by three sources is still one achievement. An active account alone is not an achievement. If the company is excluded, scores too low or falls short at verification, return `insufficient-evidence` and explain why. Retry failed lookups and keep incomplete screens pending. Do not treat a failed search as zero activity.

## Testing the screen

Use [companies.csv](datasets/companies.csv) for the real cohort and [eligibility-cases.csv](datasets/eligibility-cases.csv) for synthetic examples with expected outcomes.

1. Run discovery with only `domain` and `year`. Use `company_name` and optional `lead_url` afterward to check identity and missed sources. Verify the year on every linked page.
2. Record matching `signals` separated by `|`, their summed `score` and the initial `screening` route. Leave the score blank for `unreviewed` or `excluded` rows. Zero means a completed screen found no signals.
3. Keep the initial score for comparison. Fill `verified_achievements` only after verification. Change `decision` from `pending` to `generate` or `skip` and summarize the evidence or exclusion in `reason`.
4. Compare generation rates by category. Manually review a sample of skips, especially companies with several events but only one signal type. Track missed stories and full searches that found too little before adjusting thresholds.

## Research agents

| Agent     | Where it looks                                                      |
| --------- | ------------------------------------------------------------------- |
| Discovery | Company website, aliases, founders and official accounts            |
| Product   | Changelogs, docs, GitHub releases, Product Hunt and blogs           |
| People    | Team pages, LinkedIn and hiring announcements                       |
| Events    | Olostep searches for conferences, meetups, hackathons and demo days |
| Media     | Olostep searches for news, interviews, podcasts and event recaps    |
| History   | Wayback Machine screenshots from the start and end of the year      |

## How agents follow leads

Discovery also searches X and LinkedIn for evidence of milestones. Each researcher receives claims, dates and links from completed reports in the same job. Parallel tasks do not wait for peers. Discovery runs five searches and checks the homepage. Each search requests ten pages. Product, People, Events and Media each run six to eight searches, reduced to five for topics outside a targeted screen’s signals. People can search two named founders individually. Discovery and Product also follow up to four company article links each. History checks two archive dates.

Each search-based first-round task analyzes up to 46 pages. Specialists read batches of up to ten pages. Shared progress counts distinct URLs without tracking parameters or fragments and distinct hostnames without www. Parallel agents can read the same page. Only pages from successful extraction batches count.

Below 150 distinct pages after the initial searches, Product, People, Events and Media each run one additional pass with two searches per quarter. Previously analyzed URLs are filtered out.

Up to three rounds of two follow-ups prioritize distinct specialist leads and can start once only History remains. Each follow-up searches one lead. The editor waits for History and follow-ups. Each task must ground its own claims in retrieved sources.

Suppose a founder posts “Great week in Berlin!” The orchestrator sends two agents to [search through Olostep](https://docs.olostep.com/features/search.md).

- **Events** searches for `"Company" Berlin 2026 exhibitor` and `"Founder" Berlin 2026 speaker`, then checks organizer pages and agendas.
- **Media** searches for the event name alongside the company or founder to find recordings, interviews and post-event recaps.

An agenda shows a planned talk. A recording can confirm the founder spoke. Save the event name, date and precise role, then count the event once.

## What makes it into Wrapped

All agents use [Olostep](https://docs.olostep.com/get-started/choose-a-tool.md) to search, scrape pages and capture screenshots. They save each claim with its date, source URL, supporting quote or screenshot, and confidence.

Gap analysis sends unanswered questions back to the orchestrator while time and credits remain. The fact checker merges duplicates and drops unsupported claims. The writer turns verified highlights into a light roast with source links.

## Findings store (planned)

Agreed, not built yet. The way agents run in parallel is still in development; this section fixes only where their results go. Today each task's evidence sits inside `wrapped_jobs.state` (`reports[taskId].evidence`) with a single `eventDate`. That moves to two tables that every agent can write to:

```sql
-- One row per run of one agent for one company.
create table wrapped_agent_runs (
  id          uuid primary key default gen_random_uuid(),
  agent       text not null,                -- 'product', 'events', 'ads', ...
  domain      text not null,                -- company, normalized like normalizeDomain()
  job_id      uuid references wrapped_jobs(id) on delete set null,
  task_id     text,
  status      text not null default 'running'
              check (status in ('queued','running','done','failed')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  input       jsonb not null default '{}',  -- question, queries
  stats       jsonb not null default '{}',  -- searches, pages, credits, tokens
  error       text,
  trace_id    text                          -- Langfuse trace
);

-- One row per finding, from any agent.
create table wrapped_findings (
  id            uuid primary key default gen_random_uuid(),
  domain        text not null,
  topic         text not null check (topic in ('people','product-launch',
                'product-change','partnership','event','progress')),
  agent         text not null,              -- copied from the run, for easy queries
  run_id        uuid not null references wrapped_agent_runs(id) on delete cascade,
  created_at    timestamptz not null default now(),  -- when we found it
  happened_from date not null,              -- when it happened in the real world,
  happened_to   date not null,              -- inclusive; see the date rules below
  headline      text not null,              -- format still open
  description   text,                       -- format still open
  sources       jsonb not null,             -- [{url, quote, screenshotRef, retrievedAt}]
  confidence    real check (confidence between 0 and 1),
  status        text not null default 'unverified'
                check (status in ('unverified','verified','rejected')),
  fingerprint   text not null,              -- stable per finding, e.g. topic + main source URL
  check (happened_to >= happened_from),
  unique (run_id, fingerprint)
);
create index on wrapped_findings (domain, topic);
create index on wrapped_findings (domain, happened_from, happened_to);
```

Topics are the ones in [TOPICS-OF-INTEREST.md](TOPICS-OF-INTEREST.md): people, product launches, feature launches and product changes, partnerships, events, and other progress (funding, press, awards).

**Dates.** `created_at` is when we found it. `happened_from` to `happened_to` is when it happened, and it is a range because sources rarely pin a day. Store the tightest range the source supports and never collapse it to one day; a card or timeline may show one date, the table keeps the range. The publication or crawl date is not the event date: a January post about a December launch is December.

| Source says                    | `happened_from` | `happened_to`   |
| ------------------------------ | --------------- | --------------- |
| "Launched March 14, 2026"      | 2026-03-14      | 2026-03-14      |
| "In March" (2026)              | 2026-03-01      | 2026-03-31      |
| "Q2 2026"                      | 2026-04-01      | 2026-06-30      |
| "This year", in a 2026-09 post | 2026-01-01      | the post's date |

A finding counts for recap year Y when its range overlaps Y.

**Writing.** Insert each finding as soon as it is grounded, not at the end of the run, so a crash keeps what was found. Use `on conflict (run_id, fingerprint) do nothing` so a resumed run never inserts twice. Agents only insert; the fact checker sets `status` and marks duplicates `rejected`.

**Still open:** whether `wrapped_agent_runs` replaces `wrapped_tasks` once the parallel method lands; the format of headline and description; whether `topic` stays a fixed list.

## Tracing

`lib/tracing.ts` sends each run to [Langfuse](https://langfuse.com) as one trace per Job. The job ID gives every worker the same trace ID. Tracing is off unless `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set. Enable `LANGFUSE_CAPTURE_IO=1` to capture tool output. Workers flush tracing after each task.

- `traceTask(job, task, fn)`: one agent observation per Task, named after its agent, with the task ID, parent task ID and question.
- `traceStep(job, name, fn)`: a span for an orchestrator stage: `resolve`, `dispatch`, `review-gaps`, `verify` or `write`.
- `traceTool(name, input, fn)`: a tool observation for the Olostep adapter. It nests under the task or step that called it. Pass the endpoint and target URL as `input` and report credits with `tool.update({ metadata: { credits } })`.
- `scoreJob(job.id, scores)`: attaches scores to the job's trace from any invocation.
- `traceGeneration(name, { model, input }, fn)`: a generation observation for one model call, with token usage and cost. `generate()` in `lib/pipeline/model.ts` already uses it, so do not wrap model calls again.
