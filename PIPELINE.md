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
                       Fact checker ── Fewer than 3 events? Stop
                            │
                      Wrapped writer
```

## Company eligibility

The CLI and authenticated API apply this screen. Start with startups, software, hardware, robotics, biotech and consumer brands when testing. Give manufacturers, farms, agencies and local businesses the same scoring rules. Industry, size and name recognition earn no points.

During `resolve`, confirm the domain belongs to the intended business. Mark personal portfolios, directories, government sites and confirmed dormant, shell or holding companies as `excluded`. Record the reason. A quiet website alone cannot establish dormancy. A maker selling their own products can qualify.

Before dispatching the full set of agents, check the company site and search for dated announcements and third-party mentions using the company name, aliases and recap year. Include organizer pages even if the company has no blog. Use the date of the activity in `job.year`. Keep the source, date and supporting excerpt with the job evidence.

| Signal         | Public evidence                                               | Points |
| -------------- | ------------------------------------------------------------- | -----: |
| `product`      | Product launch or major update                                |      3 |
| `turningPoint` | Consequential reversal, crisis, leadership change or recovery |      3 |
| `growth`       | Funding, acquisition or expansion                             |      3 |
| `events`       | Confirmed conference or exhibition participation              |      2 |
| `partners`     | Partnership or customer announcement                          |      2 |
| `hiring`       | Hiring or team growth                                         |      2 |
| `media`        | Award or independent media coverage                           |      2 |
| `website`      | Significant website change                                    |      1 |

Score each signal once, up to 18 points. Five reposts of one launch earn three product points. An exhibitor list is a lead until participation is confirmed.

| Score | Screening  | Next step                                                        |
| ----- | ---------- | ---------------------------------------------------------------- |
| 0–2   | `skip`     | Stop after a completed search.                                   |
| 3–5   | `targeted` | Run all specialists, focusing searches on the strongest signals. |
| 6–18  | `full`     | Dispatch the full research team, then verify.                    |

Both research paths require **three distinct verified events** before `write`. Count separate events individually even though the events signal scores once. A launch covered by three sources is still one event. An active account alone is not an event. If the company is excluded, scores too low or falls short at verification, return `insufficient-evidence` and explain why. Retry failed lookups and keep incomplete screens pending. Do not treat a failed search as zero activity.

## Testing the screen

Use [companies.csv](datasets/companies.csv) for the real cohort and [eligibility-cases.csv](datasets/eligibility-cases.csv) for synthetic examples with expected outcomes.

1. Run discovery with only `domain` and `year`. Use `company_name` and optional `lead_url` afterward to check identity and missed sources. Verify the year on every linked page.
2. Record matching `signals` separated by `|`, their summed `score` and the initial `screening` route. Leave the score blank for `unreviewed` or `excluded` rows. Zero means a completed screen found no signals.
3. Keep the initial score for comparison. Use the existing `verified_achievements` column to count verified events of any kind after verification. Change `decision` from `pending` to `generate` or `skip` and summarize the evidence or exclusion in `reason`.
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

Gap analysis sends unanswered questions back to the orchestrator while time and credits remain. The fact checker merges duplicates and drops unsupported claims. The editor prioritizes consequential events regardless of sentiment, not just achievements. It reserves room for up to 12 turning points within 64 review candidates. Every track needs dated sources; identify the documented action and its actor, preserve attribution, and never treat allegations as findings of wrongdoing.

## Shared board

Every agent working on a company shares one board: the Postgres tables `wrapped_findings` (one row per finding, from any agent) and `wrapped_agent_runs` (one row per agent run, with what it is doing now). Schema and API: [`lib/pipeline/board.ts`](lib/pipeline/board.ts). Agents on one company run at the same time, and so do many companies; the board is keyed by domain and year, so all agents on a company see the same board whichever job or process started them.

```ts
const run = await openRun({ agent, domain, year, jobId, taskId }); // a retried task gets the same run back
await run.say("Reading 12 pages"); // live status on the page
await run.add(findings); // publish now, while the run continues; set urgent: true to interrupt the others
run.urgent(); // urgent findings from other agents since the last call: put them in your next model call
await run.board(); // everything other agents found on this company so far
await run.news(); // only what this run has not seen yet; call it when useful, or never
await run.finish("done", { stats });
```

**Urgent or just there.** The writing agent decides. A plain finding sits on the board for anyone who looks. An `urgent` one (the company was renamed or acquired, the domain is another business, a launch that changes what to search for) is pushed to every other running agent on the company, and lands in its `urgent()` inbox; the researchers put that inbox into each model call as `urgentFromOtherAgents`. The extraction model sets `urgent` per finding; a coded agent sets it itself.

**Adding an agent.** Add an entry to `boardAgents` in [`lib/pipeline/agents.ts`](lib/pipeline/agents.ts): a question for the page and a `run({ job, run, signal })` function. Every job then starts it right after discovery, beside the researchers, with a 4-minute limit; its findings reach the editor like a researcher's. `ads` (Google Search ads from the Ads Transparency Center, no LLM) is the example.

**Adding a topic.** Add a line to [`lib/topics.ts`](lib/topics.ts) and to [TOPICS-OF-INTEREST.md](TOPICS-OF-INTEREST.md). The extraction model picks topics from that list and the page labels them; the database takes any topic id, so no migration.

**Live to the page.** A trigger on `wrapped_findings`, `wrapped_agent_runs` and `wrapped_jobs` sends `pg_notify('wrapped_board', {kind, id, domain, year, agent, run, status, urgent})` on every insert and update. Each server process holds one `LISTEN` connection, reads the changed row once, and fans it out in memory (`subscribe(domain, year, fn)`) to agents and to `GET /api/wrap/events?id=<job>`, which streams it to the browser as Server-Sent Events. A `resync` event follows every (re)connect, because events sent while disconnected are lost: on `resync`, reread. `useResearchRun` in `app/research.tsx` applies pushed findings and agent rows directly, refetches `GET /api/wrap` (`findings`, `agents`, tasks) when a job or agent changes state, and polls every 15 seconds as a fallback (2.5 seconds while the stream is down).

**Dates.** `created_at` is when we found it. `happened_from` to `happened_to` is when it happened, and it is a range because sources rarely pin a day. Store the tightest range the source supports and never collapse it to one day; a card or timeline may show one date, the table keeps the range. The publication or crawl date is not the event date: a January post about a December launch is December.

| Source says                    | `happened_from` | `happened_to`   |
| ------------------------------ | --------------- | --------------- |
| "Launched March 14, 2026"      | 2026-03-14      | 2026-03-14      |
| "In March" (2026)              | 2026-03-01      | 2026-03-31      |
| "Q2 2026"                      | 2026-04-01      | 2026-06-30      |
| "This year", in a 2026-09 post | 2026-01-01      | the post's date |

A finding counts for recap year Y when its range overlaps Y.

Today's extraction still returns one day, so the researchers store `from = to`; asking the model for a range is the next step.

**Writing.** Insert each finding as soon as it is grounded. `on conflict (run_id, fingerprint) do nothing` keeps a resumed run from inserting twice. Agents only insert. Setting `status` (verified, or rejected for duplicates) belongs to the fact checker, which does not write to the board yet.

**Still open:** whether `wrapped_agent_runs` replaces `wrapped_tasks`; the editor still reads findings from job state (`reports`), not from the board; the format of headline and description.

## Tracing

`lib/tracing.ts` sends each run to [Langfuse](https://langfuse.com) as one trace per Job. The job ID gives every worker the same trace ID. Tracing is off unless `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set. Enable `LANGFUSE_CAPTURE_IO=1` to capture tool output. Workers flush tracing after each task.

- `traceTask(job, task, fn)`: one agent observation per Task, named after its agent, with the task ID, parent task ID and question.
- `traceStep(job, name, fn)`: a span for an orchestrator stage: `resolve`, `dispatch`, `review-gaps`, `verify` or `write`.
- `traceTool(name, input, fn)`: a tool observation for the Olostep adapter. It nests under the task or step that called it. Pass the endpoint and target URL as `input` and report credits with `tool.update({ metadata: { credits } })`.
- `scoreJob(job.id, scores)`: attaches scores to the job's trace from any invocation.
- `traceGeneration(name, { model, input }, fn)`: a generation observation for one model call, with token usage and cost. `generate()` in `lib/pipeline/model.ts` already uses it, so do not wrap model calls again.
