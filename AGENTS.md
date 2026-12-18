# AGENTS.md: shared rules

This file is where we share rules: one file for every person and every coding agent (Claude Code, Cursor, Codex, Copilot, ...) working in this repo.

**Agents:** read this file before you change anything, and follow it. When your user tells you a rule that should apply to the whole team, add it here as one short line and tell your user you did.

**Humans:** put team rules here instead of only telling your own agent, then push. Everyone's agents read this file, and `git pull` prints a notice when it changes.

## Rules

- **This repo is public.** Every secret (API keys, tokens, passwords, URLs with credentials) comes from an env var, never from code, comments, test data or commit messages.
- Read env vars only through `lib/env.ts` (ESLint blocks `process.env` everywhere else). Add each new one to its schema and to `.env.example`. Only `NEXT_PUBLIC_*` vars reach the browser, so never put a secret in one.
- Keep replies to your user short: the outcome and anything you need from them, in a few lines. No long reports; we work at hackathon speed.
- `npm run check` must pass before you push (the pre-push hook runs it). Never skip the hooks with `--no-verify`: fix what they report.

## Hackathon

This is a hackathon. Build the working feature as fast as possible. Code quality does not matter: skip polish, refactors, tests, and structure that slow the demo down.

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
