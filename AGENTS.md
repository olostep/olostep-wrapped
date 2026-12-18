# AGENTS.md: shared rules

This file is where we share rules: one file for every person and every coding agent (Claude Code, Cursor, Codex, Copilot, ...) working in this repo.

**Agents:** read this file before you change anything, and follow it. When your user tells you a rule that should apply to the whole team, add it here as one short line and tell your user you did.

**Humans:** put team rules here instead of only telling your own agent, then push. Everyone's agents read this file, and `git pull` prints a notice when it changes.

## Rules

- **Pull before every step** (`git pull --rebase`): people push to `main` all the time, so start each change from the latest code.
- **This repo is public.** Every secret (API keys, tokens, passwords, URLs with credentials) comes from an env var, never from code, comments, test data or commit messages.
- **Hard rule: no secrets in this repo or its GitHub settings**: not in files, workflows, Actions secrets or variables, or logs (Actions logs are public). Production secrets live only in AWS Parameter Store under `/olostep-wrapped/prod/` (see `docs/hosting.md`).
- **Local secrets go only in `.env.local`** at the repo root. Git ignores every `.env*` file except `.env.example` (names only, never values), and the secret scan (commit hook, `npm run check`, CI) blocks Olostep, OpenRouter, Langfuse and Postgres credentials and any other env file.
- Read env vars only through `lib/env.ts` (ESLint blocks `process.env` everywhere else). Add each new one to its schema and to `.env.example`. Only `NEXT_PUBLIC_*` vars reach the browser, so never put a secret in one.
- **Database:** Postgres on the team server; production uses database `wrapped`. Locally, use your own database `dev_<first name from git config user.name, lowercase>`: put `DATABASE_URL=postgres://dev:<team dev password>@wrapped.olostep.com:5432/dev_<name>?sslmode=require` in `.env.local` (get the password from the team, never commit it). If that database doesn't exist yet, connect to database `postgres` with the same login and run `CREATE DATABASE dev_<name>`.
- **Logos:** white Olostep logo on dark surfaces, the navy (blue) one on light surfaces. Both are in `public/olostep-wordmark-*.svg`, from olostep.com/brand.
- **Findings:** every research agent publishes its results to the shared board (Postgres `wrapped_findings`, one row per finding, with a real-world date range, never one collapsed date), can read what other agents found, and flags a finding `urgent` only when the other agents must know now. Add an agent in `lib/pipeline/agents.ts`, a topic in `lib/topics.ts`: [PIPELINE.md](PIPELINE.md#shared-board).
- **What we research:** [TOPICS-OF-INTEREST.md](TOPICS-OF-INTEREST.md) lists what we want to know about a company and where we look. Read it before working on research or cards, and keep it current.
- Keep replies to your user short: the outcome and anything you need from them, in a few lines. No long reports; we work at hackathon speed.
- `npm run check` must pass before you push (the pre-push hook runs it). Never skip the hooks with `--no-verify`: fix what they report.

## Hackathon

This is a hackathon. Build the working feature as fast as possible. Speed matters more than code quality, but quality still matters: skip polish, refactors, tests, and structure only where they slow the demo down.

**Scale is not optional:** design for 1,000 concurrent users, each running a workflow of about 10 minutes.

- Limit each research agent’s work without imposing a deadline on the whole pipeline.
- Never run a workflow inside one HTTP request. Start it, return a job id at once, and let the page poll or stream progress.
- Keep job state outside process memory, so a deploy or restart (we push to `main` often) doesn't lose running jobs. Steps must be safe to resume.
- Every outbound call (Olostep, LLMs) is async, with a timeout, retries, and a concurrency limit. No blocking or CPU-heavy work on the request path.

Agents own this repo. Work in small iterations: one slice of the feature, then commit and push to `main` before starting the next. Do not wait for a separate commit or push instruction.

Keep `README.md` current in the same iteration. When the product, flow, audience, or data sources change, update the README before pushing.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
