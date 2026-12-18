import { z } from "zod";

import { isPublicDomain, normalizeDomain } from "../../../lib/domain";
import { runSlice } from "../../../lib/slice";

// Demo endpoint: it runs the first slice inside the request, which AGENTS.md
// forbids for real workflows. It is bounded instead: 50 seconds of scraping,
// 3 pages of pagination, and a cap on slices running at once in this process.
export const maxDuration = 60;

const BUDGET_MS = 50_000;
const MAX_PAGES = 3;
const MAX_RUNNING = 5;
let running = 0;

const Body = z.object({ domain: z.string().max(253) });

/** POST { domain } -> the first slice for that domain and the current year. */
export async function POST(request: Request): Promise<Response> {
  const body = Body.safeParse(await request.json().catch(() => null));
  const domain = normalizeDomain(body.success ? body.data.domain : "");
  // A public hostname only: no IPs, no localhost, no internal names.
  if (!isPublicDomain(domain)) {
    return Response.json(
      { error: "Send { domain } with a public domain, like acme.com." },
      { status: 400 },
    );
  }
  if (running >= MAX_RUNNING) {
    return Response.json(
      { error: "Busy. Try again in a minute." },
      { status: 429, headers: { "Retry-After": "30" } },
    );
  }
  running++;
  try {
    const result = await runSlice(domain, new Date().getUTCFullYear(), {
      budgetMs: BUDGET_MS,
      maxPages: MAX_PAGES,
    });
    return Response.json(result);
  } catch {
    return Response.json({ error: "The slice failed." }, { status: 502 });
  } finally {
    running--;
  }
}
