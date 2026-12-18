import { distinctPages } from "../../../lib/pipeline/research";
import { findingCounts, readBoard } from "../../../lib/pipeline/board";
import { ensureWorker } from "../../../lib/pipeline/worker";
import { z } from "zod";
import { env } from "../../../lib/env";
import { isPublicDomain } from "../../../lib/domain";
import { input, readJob, startJob } from "../../../lib/pipeline/store";

function unavailable() {
  return Response.json(
    { error: "Research is unavailable. Try again later." },
    { status: 503 },
  );
}

export async function POST(request: Request) {
  if (!env.DATABASE_URL || !env.OPENROUTER_API_KEY) return unavailable();
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    request.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  const body = z
    .object({ domain: z.string() })
    .safeParse(await request.json().catch(() => null));
  const parsed = input.safeParse({ domain: body.data?.domain });
  if (!parsed.success || !isPublicDomain(parsed.data.domain))
    return Response.json({ error: "Enter a public domain." }, { status: 400 });
  await ensureWorker();
  const id = await startJob(parsed.data, true);
  return Response.json({ id }, { status: 202 });
}

export async function GET(request: Request) {
  if (!env.DATABASE_URL || !env.OPENROUTER_API_KEY) return unavailable();
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return new Response(null, { status: 400 });
  await ensureWorker();
  const job = await readJob(id.data);
  if (!job) return new Response(null, { status: 404 });
  const {
    domain,
    year,
    company,
    stage,
    result,
    reason,
    reports,
    tasks,
    cards,
    scout,
  } = job;
  const evidence = Object.values(reports).flatMap((r) => r.evidence);
  // Live from the board: findings appear while their task still runs.
  const [live, board] = await Promise.all([
    findingCounts(id.data).catch((): Record<string, number> => ({})),
    readBoard(domain, year).catch(() => []),
  ]);
  const pages = distinctPages(reports);
  const sites = new Set(
    [...pages].map((page) => new URL(page).hostname.replace(/^www\./, "")),
  );
  return Response.json(
    {
      pages: pages.size,
      sites: sites.size,
      domain,
      company,
      stage,
      result,
      reason,
      scout: scout ?? null,
      tasks: tasks.map(({ id, agent, status, parentTaskId, question }) => ({
        id,
        agent,
        status,
        parentTaskId,
        question: parentTaskId ? question : null,
        findings: Math.max(reports[id]?.evidence.length ?? 0, live[id] ?? 0),
        sources: reports[id]?.sources.length ?? 0,
      })),
      latest: board
        .slice(-30)
        .reverse()
        .map((f) => ({
          agent: f.agent,
          topic: f.topic,
          headline: f.headline,
          from: f.happenedFrom,
          to: f.happenedTo,
          url: f.sources[0]?.url ?? null,
        })),
      cards: cards.map(({ headline, copy, evidenceIds }) => ({
        headline,
        copy,
        sources: evidence
          .filter((e) => evidenceIds.includes(e.id))
          .map((e) => e.sourceUrl),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
