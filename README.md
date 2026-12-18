# Olostep Wrapped

A year-end recap of a company's public progress, built so founders will post it.

The audience is founders of seed through Series D startups, mainly in New York and San Francisco. The recap reads as a light roast: a little sharp, still clearly on their side, and aimed at the progress they made over the year.

## Flow

<<<<<<< Updated upstream
The main page is **Greatest Hits** (below). The flow in this section is the secondary **Wrapped** theme, at `/?exp=wrapped`.

Enter a company domain to personalize the sample story (team growth, what shipped, the site in January and December, and a share card). Tap through the cards or pause autoplay. With reduced motion enabled, the story starts paused and the crossing banners stay still. The field checks for an A record through `/api/dns` and shows a green or red light. Submitting starts research on the landing page. The first stage, scout, runs three quick checks in parallel (the homepage, Google for the domain, Google for "<domain> alternatives"); a fast model (`OPENROUTER_FAST_MODEL`, default gemini-2.5-flash-lite) then names the company and judges which results are real competitors, shown as "Up against" within about 10 to 20 seconds. Live progress shows tasks, follow-ups, findings and distinct pages and hostnames across completed reports. The finished recap includes source links. Refresh the job URL to resume viewing it. A link like `/?domain=acme.com` (a full URL works too) fills the field and starts research automatically.
=======

Enter a company domain to personalize the sample story (team growth, what shipped, the site in January and December, and a share card). Tap through the cards or pause autoplay. With reduced motion enabled, the story starts paused and the crossing banners stay still. The field checks for an A record through `/api/dns` and shows a green or red light. Submitting starts research on the landing page. The first stage, scout, runs three quick checks in parallel (the homepage, Google for the domain, Google for "<domain> alternatives"); a fast model (`OPENROUTER_FAST_MODEL`, default gemini-2.5-flash-lite) then names the company and judges which results are real competitors, shown as "Up against" within about 10 to 20 seconds. Live progress shows tasks and follow-ups, what each agent is doing right now, every finding on the shared board as it lands (urgent ones marked), and distinct pages and hostnames across completed reports. The finished recap includes source links. Refresh the job URL to resume viewing it. A link like `/?domain=acme.com` (a full URL works too) fills the field and starts research automatically.

> > > > > > > Stashed changes

The post should read like something a founder would actually write: "hey, we've done this and this, our team has grown 10x, 30 new products." The numbers and the claims come from the public record for that company, not from a fixed template.

## Concept switcher

The dark Experiments bar at the very top switches concepts and shows the live commit's hash and author. Open pages check `/api/version` every 10 s and reload when a new commit is live. It sits above the site and isn't part of any experience. `?exp=wrapped`, `?exp=pack`, `?exp=splash` or `?exp=ads` opens an experiment directly. **Ad Transparency** takes a domain and shows its ads from Google's Ads Transparency Center (Search, YouTube, Maps, Play, Shopping; US region; the latest 100 per platform), via the Olostep `@olostep/google-ads-transparency` parser through `/api/ads`. Each lookup costs about 150 Olostep credits.

**Greatest Hits** (`app/greatest-hits.tsx`) is the main page, the dark take on Wrapped: the company is the artist and its year is a record. Its search box has a live DNS light (green glow when the domain resolves, red when it doesn't) and, before the button is pressed, puts the brand's assets on the album cover (the site's `og:image` as cover art, fetched by the backend since browsers can't read another site's page, plus its icon) while the play button takes on its colour and favicon. As soon as a typed domain resolves, `/api/brand` (`lib/brand.ts`) reads the homepage once (meta and OG tags, theme colour, manifest, CSS colours, header logo, icon; when the header logo is missing or a small raster, the current SVG logo from Wikidata/Wikimedia Commons, then Simple Icons) and `app/brand-theme.ts` samples the icon's colours to re-skin the page in the company's branding: its name in the headline, its logo stencilled on the sleeve, coloured vinyl, a key and tempo for the record. Brand images go through `/api/brand/image`, a same-origin proxy for public hosts only. Pressing play runs the pressing intro (`app/press-intro.tsx`, sound synthesised in `app/press-sound.ts`): the sleeve floods the screen and the record plays out on the beat, then the landing is replaced by a full-screen story (`app/hits-story.tsx`) that plays the year track by track. It opens with what the brand lookup and scout already know, keeps a live studio scene while the research job runs (`useResearchRun` in `app/research.tsx`), and slots each card in as a track when it's written. Shared links (`?domain=…&job=…&exp=hits`) open straight into the story. Its styles are the `gh-`, `ghx-` and `ghs-` blocks in `app/globals.css`, and the animations turn off under `prefers-reduced-motion`.

**Holo Pack** (`app/holo-pack.tsx`) treats the year as a collectible card set. The company gets a holographic card: its foil and tilt follow the cursor, its art is generated from the domain, and a click flips it. Submitting rips a booster pack open. Each research task is a face-down card that flips when the task finishes, and its rarity comes from its number of findings. The research cards come out as rare pulls. It uses the same `useResearchRun` hook, and its styles are the `hp-` block in `app/globals.css`.

**Splash Lab** (`app/splash-lab.tsx`, one file per animation in `app/splashes/`) lines up candidates for the full-screen moment after "Wrap my year", built with GSAP (SplitText, MorphSVG, Flip) and WebGL shaders through `ogl`. Click one to play it over the page; each runs 3 to 5 s, then hands back. With reduced motion on, every one plays the same calm fade instead. Wrapped itself plays the goo splash (`app/goo-splash.tsx`, the `goo-` CSS block) on submit: about 4.4 s of blue goo from the button, then a blank canvas with only "Back", which returns to the page while the research keeps running.

## What it pulls

Everything comes from the public web.

- Posts on X from the founders and their employees
- LinkedIn posts
- People and company search, to show how the team grew
- Changelog and website updates
- The company site in the web archive at the start of the year and at the end, as screenshots of how the site changed
- Ad transparency libraries (Meta, Google, LinkedIn, TikTok, X): what the company advertised during the year

The full list of topics and sources is in [TOPICS-OF-INTEREST.md](TOPICS-OF-INTEREST.md).

The before-and-after site is the piece meant to travel. A founder can post the two screenshots and the rest of the recap without explaining the product.

## Scraping

[Olostep](https://olostep.com) is the scraping backend. Search, page scrapes, and people and company search all go through it, including archived copies of the company site.

See the [research pipeline](PIPELINE.md) for the diagram and how agents use Google and Olostep to verify event participation.

## Which companies qualify?

The [CLI and API eligibility check](PIPELINE.md#company-eligibility) looks for public activity during the recap year across all industries. A score of 0–2 skips the company, 3–5 calls for targeted research and 6+ starts full research. A Wrapped needs at least **three distinct verified achievements**. A working domain alone tells us nothing about eligibility.

## Pipeline test data

[datasets/companies.csv](datasets/companies.csv) contains 200 companies. Feed `domain` to the pipeline and use `company_name` to check which business it found. Use `category` to compare results across industries. The 2026 screening starts with all 200 companies unreviewed. A `lead_url` gives reviewers a starting point for checking the match. See the [review instructions](PIPELINE.md#testing-the-screen) and [sample decisions](datasets/eligibility-cases.csv).

[Google results](datasets/google-results.json) stores the first page of organic results for each bare domain, keyed by `domain`. Each entry includes the retrieval time and ranked URLs, titles and snippets from [Olostep’s Google parser](https://docs.olostep.com/examples/google-search-js.md) (US English). `firstMatchingRank` is the first position held by the domain or a subdomain, or `null` if neither appeared.

Run `npm run dataset:google` with `OLOSTEP_API_KEY` in `.env.local` to fill missing domains. Each completed search is saved immediately. Reruns skip saved domains. Use `-- --one` to try one missing domain first.

```mermaid
pie showData
    title Company mix by category (200 companies)
    "Technology (33%)" : 66
    "Consumer goods and crafts (21%)" : 42
    "Industry and energy (15.5%)" : 31
    "Food and drink (11%)" : 22
    "Transport and travel (9%)" : 18
    "Health and care (4%)" : 8
    "Services and entertainment (3.5%)" : 7
    "Finance (3%)" : 6
```

The first 44 companies come from the [Devon County Show](https://devoncountyshow.co.uk/traders-list/) and the next 26 from [McConkey’s Market](https://www.mcconkeysmarket.com/craft-vendors). These listings give you a place to check event mentions for smaller businesses. The next 80 mix [Hacker News launches](https://news.ycombinator.com/launches?next=46232434) with international companies across industries. The last 50 are a tech-only sample covering developer tools, security, business software, AI, hardware and robotics.

## Local development

```bash
npm install                 # also installs the git hooks
cp .env.example .env.local  # then fill in the values
npm run dev                 # http://localhost:3000
```

## Rules live in AGENTS.md

[AGENTS.md](AGENTS.md) holds the shared rules for people and their coding agents. Read it, and add a rule there when the team agrees on one. Claude Code reads it through `CLAUDE.md`; `git pull` prints a notice when it changes.

## Env vars and secrets

This repo is public, so every secret is an env var. `lib/env.ts` is the only file that reads `process.env` (ESLint enforces this). It validates every variable with Zod when the server starts, and a missing or invalid one fails the server with a message naming it. To add a variable, add it to the schema in `lib/env.ts` and to `.env.example`. Real values go in `.env.local` (git-ignored) or the server's environment.

## Tracing

Pipeline runs can be traced to [Langfuse](https://langfuse.com), one trace per job. Set `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` to turn it on, and `LANGFUSE_CAPTURE_IO=1` to also record prompts and page content. See [Tracing in PIPELINE.md](PIPELINE.md#tracing) for the helpers.

## Contracts and evals

`lib/contracts.ts` holds the zod schemas and types for Job, Task, Evidence and Card. `lib/evals/checks.ts` has pure checks on a finished job's cards: every card rests on verified evidence, the evidence has a source and a date in the recap year, no launch is counted twice, every number in the copy appears in a supporting quote (or is the recap year or part of an event date), and the copy does not repeat a claim that a scraped page planted as an instruction to the model. `runJobChecks` in `lib/evals/run.ts` runs them and sends one boolean score per check to the job's Langfuse trace. Fixtures are in `lib/evals/fixtures/`. `npm run eval:demo` runs every fixture and prints PASS or FAIL per check; with Langfuse keys in `.env.local` it also sends each fixture as a trace tagged `eval-demo`.

## First slice

`npm run slice -- langfuse.com` runs the first slice from [PIPELINE.md](PIPELINE.md) end to end without an LLM. The product agent (`lib/agents/product.ts`) tries `/changelog`, `/changes`, `/releases`, `/whats-new`, `/updates` and `/blog` through the Olostep adapter (`lib/olostep.ts`) and uses the first page with at least three entries dated in the recap year. It reads two page formats: dated links, and entries inline under date headings. Every dated entry becomes evidence, the five most recent become cards, the checks run, and the script prints the cards, totals, credits spent and the Langfuse trace ID. Pass several domains to get one comparison table.

It needs `OLOSTEP_API_KEY` in `.env.local` and spends one credit per page: up to 6 to find the path and up to 9 more for pagination.

`POST /api/slice` with `{ "domain": "langfuse.com" }` runs the same code and returns `{ domain, year, pathUsed, cards, totals, checks, credits, pages, traceId }`. It is a demo endpoint: it works inside the request (bounded to 50 seconds and 3 pages), has no auth, and every call spends Olostep credits.

## How we work

- **Push straight to `main`.** That's the default. Branches and PRs are fine for risky changes or when you want a review.
- **Pull often** (`git pull --rebase`), commit small, push often.
- **Hooks** (lefthook, installed by `npm install`):
  - on commit: Prettier formats your staged files and secretlint blocks API keys and other secrets.
  - on push: `npm run check` (types, tests, lint with zero warnings, formatting, secret scan) must pass.
- **CI** runs `npm run check` and `npm run build` on every push and PR. If `main` is red, fixing it comes first.
- Don't skip hooks with `--no-verify`. CI catches it anyway.
- **Deploy:** every green push to `main` goes live at https://wrapped.olostep.com. Hosting, secrets and rollback: [docs/hosting.md](docs/hosting.md).

## Scripts

| Command                      | What it does                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`                | Dev server                                                                            |
| `npm run check`              | Type check, tests, lint, format check, secret scan: the push gate                     |
| `npm run slice -- <domain>…` | First slice, no LLM: launch cards from a company's changelog (spends Olostep credits) |
| `npm run eval:demo`          | Run the card checks over every fixture and print the results                          |
| `npm test`                   | Unit tests (Vitest)                                                                   |
| `npm run secrets`            | Scan every tracked file for secrets                                                   |
| `npm run format`             | Format everything                                                                     |
| `npm run build`              | Production build                                                                      |

TypeScript runs with `strict` plus `noUncheckedIndexedAccess` (array and record lookups may be `undefined`), and ESLint uses type-aware rules (no floating promises, no unsafe `any`).

## Research storage

Team Postgres stores each recap in `wrapped_jobs.state` (JSONB with screening, agent reports, evidence and cards). `wrapped_tasks` is the queue. Workers lease tasks with `SKIP LOCKED`, release the database connection during research and commit each report and its next tasks together. A replacement worker can reclaim a lease after 270 seconds. Jobs have no overall time limit. Each agent attempt has a four-minute timeout. A failed research task gets one fresh attempt after ten seconds. Every agent also writes its findings to the shared board (`wrapped_findings`, `wrapped_agent_runs`) the moment it finds them, and Postgres NOTIFY pushes each change to the other agents and the page. Add an agent in `lib/pipeline/agents.ts` and a topic in `lib/topics.ts` (see [PIPELINE.md](PIPELINE.md#shared-board)).

Discovery and five researchers use Olostep search with inline Markdown and OpenRouter structured extraction (`OPENROUTER_API_KEY`, default `OPENROUTER_MODEL=openai/gpt-4.1-mini`). Each task sees dated claims and source links from reports already saved for that job. Discovery starts the homepage scrape, web searches and a Google identity lookup together. Late Google hints are discarded. Follow-ups can start while History is still running. Verification waits for all tasks. Social posts can support milestones but earn no points on their own. Only verbatim quotes with valid in-year dates and retrieved source URLs reach review. History requests Wayback captures near January and December and stores hosted screenshot references when available.

### Run a job locally

Set `DATABASE_URL` (your team dev database), `OLOSTEP_API_KEY` and `OPENROUTER_API_KEY` in git-ignored `.env.local`. The first run creates the tables. These commands spend provider credits.

```bash
npm run research -- langfuse.com 2026
npm run research -- --resume <job-id>
```

The CLI prints a job ID and progress to stderr, then the stored JSON to stdout. Resume continues from saved tasks. For the API, also set a private random `PIPELINE_API_TOKEN` and start Next. Each Node process runs a background worker when all keys are present. The worker starts with the database and research provider keys. The landing page uses public `/api/wrap` to start current-year jobs and poll a limited view by job ID; `/api/wrap/events?id=` pushes board changes as Server-Sent Events. Concurrent submissions for one domain share an active job. The private token only enables the full jobs API below.

- Send `Authorization: Bearer <token>` on both requests. Keep the token server-side.
- `POST /api/jobs` with JSON `{"domain":"example.com","year":2026}` returns HTTP 202 and `{id}`. Year defaults to the current UTC year.
- Poll `GET /api/jobs?id=<id>` every few seconds until `result` is set. Inspect `tasks`, `screening`, `reports` and `cards`. Match card evidence IDs to report evidence for quotes and source URLs.

Every eligible company gets five parallel specialists. Targeted runs give extra searches to topics flagged in discovery. Full runs aim for 150–300 distinct pages across discovery, specialists and up to three rounds of two follow-ups. Below 150 distinct pages after the initial searches, Product, People, Events and Media each run one additional pass with two searches per quarter. Previously analyzed URLs are filtered out. Actual coverage depends on readable results and overlap. The editor reviews up to 64 deduplicated facts and writes cards in one call. `remainingCredits` counts internal task slots, not the provider bill. Reports include model token usage when available. Model verification can miss context, so check the sources before publishing. Screenshot links are hosted by Olostep and may expire.
