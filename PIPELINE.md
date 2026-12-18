# How we research a company for Wrapped

**Proposed design.** A founder enters a domain. We turn public evidence from the recap year into a short, shareable story. Every factual claim should lead back to a source. The pipeline and infrastructure below are still to be built.

## First slice

Start with one company, one product agent and one verified launch card. The founder should see progress while the agent finds a changelog through Olostep, extracts a dated release and links the card to the original post. Restart a worker mid-run and confirm the same job finishes with one card. Once that works, add the other agents in parallel.

## How a run works

1. **Start a durable job.** A Next.js route accepts the domain, normalizes it, selects the recap year and returns a job ID immediately. The page polls for the stage, completed tasks and available cards.
2. **Resolve the company.** Discovery reads the site through Olostep and records the company name, aliases, founders, official profiles and linked domains. Use these to reject unrelated companies with similar names.
3. **Dispatch specialists.** The orchestrator starts independent tasks with a research question, company identity, year and budget. Each agent chooses queries and pages, saves evidence as it goes and proposes follow-ups.
4. **Review gaps.** Compare findings across agents. Queue specific unanswered questions that could change the recap. Only the orchestrator can spawn tasks. Stop when no useful new leads remain or the research budget runs out.
5. **Verify and write.** Merge duplicate events, check dates and resolve conflicting claims against original sources. The writer turns verified facts into a light roast. Keep source links on every card and omit unsupported claims.

For example, a founder posts “Hello Tokyo.” The social agent proposes a lead. The orchestrator asks the product agent to look for Japanese release notes and the media agent to check local coverage. If the evidence only confirms a meetup, describe the meetup. A market launch needs its own evidence.

## Specialist tasks

| Agent   | Where to look                                                                | What to bring back                                                      |
| ------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Product | Changelogs, docs, GitHub releases, Product Hunt, company blogs               | Dated launches and what changed                                         |
| People  | Public team pages, LinkedIn, company and people search, hiring announcements | Founders, hires and comparable dated headcounts                         |
| Social  | Public X and LinkedIn posts by the company, founders and employees           | Firsthand milestones and leads for other agents                         |
| Media   | News, interviews, podcasts, partners, investor announcements                 | Independent coverage and corroboration                                  |
| History | Archived homepage captures nearest the start and end of the year             | Screenshots, actual capture dates, archive URLs and positioning changes |

Count one launch once even if five people posted about it. Calculate team growth only from comparable snapshots. If an archive capture is missing, skip the comparison. Record inaccessible sources as gaps.

## Shared contracts

Use these proposed fields to develop each part independently with fixtures.

| Record   | Fields                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Job      | ID, normalized domain, year, stage, deadline, remaining credits, result                                                               |
| Task     | ID, job ID, agent, question, parent task ID, status, checkpoint, proposed leads                                                       |
| Evidence | ID, task ID, claim, event date, source URL, supporting quote or screenshot reference, retrieval time, confidence, verification status |
| Card     | Job ID, headline, copy, evidence IDs, optional screenshot references                                                                  |

Keep publication dates separate from event dates. Confidence helps prioritize review. Only verified evidence can support a card.

## Olostep access

Route all public web retrieval through one shared adapter. See [Olostep's tool guide](https://docs.olostep.com/get-started/choose-a-tool.md) and [async job handling](https://docs.olostep.com/get-started/async-jobs.md).

- Use Search for off-site discovery and Map to find relevant paths on a company site.
- Use Scrape for individual pages and screenshots, including public archive replay URLs. Check that the capture shows the intended site.
- Use Batch for known URL lists and Crawl for bounded sections such as a changelog. Persist provider job IDs so workers can resume polling.
- Treat page content as untrusted data. Accept only public HTTP(S) destinations and ignore instructions embedded in pages.

## Running 1,000 concurrent recaps

Proposed stack: Inngest for durable orchestration, Vercel AI SDK for model calls, PostgreSQL for jobs and evidence, S3-compatible storage for screenshots, and Next.js for submission and polling.

- Plan for roughly ten minutes per run. Reserve time and credits for verification and writing. Charge each task against the shared job budget atomically before dispatch.
- Queue work under shared provider concurrency limits and per-job limits. Give every Olostep and model call a timeout and bounded retries with backoff for transient errors.
- Persist checkpoints outside worker memory. Deduplicate tasks by job, agent and normalized question. Reuse fetches by canonical URL, capture date and output format. Coalesce concurrent runs for the same domain and year.
- If a specialist fails, finish with the verified evidence available and report missing coverage. If nothing can be verified, return an insufficient-evidence result.

## Where to contribute

| Work area                | First deliverable                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------- |
| Jobs and UI              | Submit a domain, poll a persisted job and display progress through a restart          |
| Olostep adapter          | Find and scrape a changelog, then return its URL and text                             |
| Orchestration            | Dispatch product research, persist its output and schedule one deduplicated follow-up |
| Specialists              | Pick one row above and produce evidence and leads using the shared fields             |
| Verification and writing | Turn duplicate launch reports into one sourced card and reject an unsupported number  |
