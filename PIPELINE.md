# Wrapped research pipeline

A founder enters a company domain. The orchestrator sends research agents out in parallel, follows promising leads and hands verified highlights to the Wrapped writer.

```text
                      Company domain
                            │
                     Discovery agent
                            │
                   Research orchestrator ◄───────────┐
                            │                        │
    ┌────────┬────────┬─────┴──┬────────┬──────┐     │
    ▼        ▼        ▼        ▼        ▼      ▼     │
 Product   People   Social   Events   Media  History │
    │        │        │        │        │      │     │
    └────────┴────────┴─────┬──┴────────┴──────┘     │
                            ▼                        │
                      Evidence store                 │
                            │                        │
                       Gap analysis ── Follow-ups ──┘
                            │
                       Fact checker
                            │
                      Wrapped writer
```

## Research agents

| Agent     | Where it looks                                                     |
| --------- | ------------------------------------------------------------------ |
| Discovery | Company website, aliases, founders and official accounts           |
| Product   | Changelogs, docs, GitHub releases, Product Hunt and blogs          |
| People    | Team pages, LinkedIn and hiring announcements                      |
| Social    | Founder and employee posts on X and LinkedIn                       |
| Events    | Google searches for conferences, meetups, hackathons and demo days |
| Media     | Google searches for news, interviews, podcasts and event recaps    |
| History   | Wayback Machine screenshots from the start and end of the year     |

## How agents follow leads

Suppose a founder posts “Great week in Berlin!” The orchestrator sends two agents to [search Google through Olostep](https://docs.olostep.com/examples/google-search-js.md).

- **Events** searches for `"Company" Berlin 2026 exhibitor` and `"Founder" Berlin 2026 speaker`, then checks organizer pages and agendas.
- **Media** searches for the event name alongside the company or founder to find recordings, interviews and post-event recaps.

An agenda shows a planned talk. A recording can confirm the founder spoke. Save the event name, date and precise role, then count the event once.

## What makes it into Wrapped

All agents use [Olostep](https://docs.olostep.com/get-started/choose-a-tool.md) to search, map sites, scrape pages and capture screenshots. They save each claim with its date, source URL, supporting quote or screenshot, and confidence.

Gap analysis sends unanswered questions back to the orchestrator while time and credits remain. The fact checker merges duplicates and drops unsupported claims. The writer turns verified highlights into a light roast with source links.

## Tracing

`lib/tracing.ts` sends each run to [Langfuse](https://langfuse.com) as one trace per Job. The trace ID is derived from the job ID, so every Inngest invocation of a run lands in the same trace. Tracing is off unless `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set. Inputs and outputs (prompts, page content) are recorded only with `LANGFUSE_CAPTURE_IO=1`.

Call the helpers inside `step.run`, never around it: Inngest re-runs the function body on every invocation. End every step with `flushTracing()`.

```ts
export const research = inngest.createFunction(
  { id: "research-task" },
  { event: "task/dispatched" },
  async ({ event, step }) => {
    const { job, task } = event.data;
    const evidence = await step.run("research", async () => {
      try {
        return await traceTask(job, task, () => runAgent(job, task));
      } finally {
        await flushTracing();
      }
    });
    await step.run("score", async () => {
      await scoreJob(job.id, { evidence_count: evidence.length });
      await flushTracing();
    });
  },
);
```

- `traceTask(job, task, fn)`: one agent observation per Task, named after its agent, with the task ID, parent task ID and question.
- `traceStep(job, name, fn)`: a span for an orchestrator stage: `resolve`, `dispatch`, `review-gaps`, `verify` or `write`.
- `traceTool(name, input, fn)`: a tool observation for the Olostep adapter. It nests under the task or step that called it. Pass the endpoint and target URL as `input` and report credits with `tool.update({ metadata: { credits } })`.
- `scoreJob(job.id, scores)`: attaches scores to the job's trace from any invocation.

LLM generations are not traced yet. Do not wrap them by hand. When `ai` 7.x is installed, add `@langfuse/vercel-ai-sdk` and register `LangfuseVercelAiSdkIntegration` in `initTracing()` (see the TODO in `lib/tracing.ts`).
