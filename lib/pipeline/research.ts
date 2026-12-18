import { z } from "zod";
import { EvidenceSchema, type Agent } from "../contracts";
import { capture, googleHints, search, type Source } from "../olostep";
import { generate } from "./model";
import type { State, Work, Report } from "./store";

export const roles = {
  product: [
    "Release detective. Separate real launches from roadmap promises.",
    "changelog releases product launches major updates GitHub",
  ],
  people: [
    "Beat reporter for the team. Count hires only after they join.",
    "team hires leadership new office expansion hiring LinkedIn",
  ],
  events: [
    "Skeptical stage manager. Confirm actual participation and role from recaps, never an agenda alone.",
    "conference speaker exhibitor demo day recap recording",
  ],
  media: [
    "News editor. Look for independent reporting and distrust syndicated duplicates.",
    "funding partnerships customers interviews awards acquisition news",
  ],
  history: [
    "Archivist. Compare archived homepage wording. Never infer a launch date from a capture date.",
    "website redesign relaunch",
  ],
} as const;

const specialists = z.enum(["product", "people", "events", "media", "history"]);
export const weights = {
  product: 3,
  growth: 3,
  events: 2,
  partners: 2,
  hiring: 2,
  media: 2,
  website: 1,
};
const schema = z.object({
  company: z.string(),
  exclusion: z.string(),
  findings: z.array(
    z.object({
      source: z.int(),
      signal: z.enum([
        "product",
        "growth",
        "events",
        "partners",
        "hiring",
        "media",
        "website",
      ]),
      claim: z.string(),
      quote: z.string(),
      eventDate: z.string(),
      confidence: z.number(),
    }),
  ),
  leads: z.array(z.object({ agent: specialists, query: z.string() })),
});
type Extraction = z.infer<typeof schema>;

export function ground(
  job: State,
  task: Work,
  pages: Source[],
  value: Extraction,
  tokens: number,
) {
  const signals = new Set<keyof typeof weights>();
  const evidence = value.findings.slice(0, 8).flatMap((f, i) => {
    const page = pages[f.source];
    const quote = f.quote.replace(/\s+/g, " ").trim();
    if (
      !page ||
      quote.length < 12 ||
      quote.length > 650 ||
      !page.text.includes(quote) ||
      !f.eventDate.startsWith(job.year + "-") ||
      f.claim.length > 300
    )
      return [];
    const item = EvidenceSchema.safeParse({
      id: task.id + "-" + i,
      taskId: task.id,
      claim: f.claim,
      eventDate: f.eventDate,
      sourceUrl: page.url,
      quote,
      screenshotRef: page.screenshotRef,
      retrievedAt: page.retrievedAt,
      confidence: f.confidence,
      verificationStatus: "unverified",
    });
    if (!item.success) return [];
    signals.add(f.signal);
    return [item.data];
  });
  const report: Report = {
    evidence,
    tokens,
    leads: value.leads
      .filter((l) => l.query.trim() && l.query.length <= 150)
      .slice(0, 2),
    sources: pages.map(({ url, screenshotRef }) => ({ url, screenshotRef })),
  };
  const score = [...signals].reduce((n, s) => n + weights[s], 0);
  const exclusion = value.exclusion.trim().slice(0, 300);
  const screening: NonNullable<State["screening"]> = {
    signals: [...signals],
    score: exclusion ? null : score,
    route: exclusion
      ? "excluded"
      : score < 3
        ? "skip"
        : score < 6
          ? "targeted"
          : "full",
  };
  return {
    report,
    screening,
    exclusion,
    company: value.company.trim().slice(0, 100) || job.domain,
  };
}

async function retrieve(
  job: State,
  agent: Agent,
  task: Work,
  signal: AbortSignal,
) {
  const { domain, company, year } = job;
  if (agent === "discovery") {
    const [home, official, external, posts] = await Promise.all([
      capture(`https://${domain}/`, signal),
      search(
        `site:${domain} ${year} releases launches changelog announcements`,
        signal,
      ),
      search(
        `"${domain}" ${year} news funding team events conferences partnerships awards`,
        signal,
      ),
      search(
        `"${domain}" ${year} (site:x.com OR site:linkedin.com) announcements`,
        signal,
      ).catch(() => []),
    ]);
    return [home, ...official, ...external, ...posts];
  }
  if (agent === "history" && !task.parentTaskId) {
    const snapshots = await Promise.allSettled(
      ["0101", "1231"].map((day) =>
        capture(
          `https://web.archive.org/web/${year}${day}/https://${domain}/`,
          signal,
          true,
        ),
      ),
    );
    const pages = snapshots.flatMap((s) =>
      s.status === "fulfilled" ? [s.value] : [],
    );
    if (!pages.length) throw new Error("Archive unavailable");
    return pages;
  }
  return search(
    `"${company}" ${domain} ${year} ${task.parentTaskId ? task.question : roles[agent][1]}`,
    signal,
  );
}

export function sharedFindings(job: State) {
  return Object.entries(job.reports).flatMap(([taskId, report]) =>
    report.evidence.map(({ claim, eventDate, sourceUrl }) => ({
      taskId,
      claim,
      eventDate,
      sourceUrl,
    })),
  );
}

export async function research(job: State, task: Work, signal: AbortSignal) {
  const agent = task.agent;
  if (agent === "editor") throw new Error("Expected researcher");
  const lookup = new AbortController();
  let hints: string[] = [];
  const retrieval = retrieve(job, agent, task, signal);
  if (agent === "discovery") {
    void googleHints(job.domain, AbortSignal.any([signal, lookup.signal]))
      .then((results) => {
        hints = results;
      })
      .catch(() => {
        /* Optional context only. */
      });
  }
  const pages = await retrieval.finally(() => lookup.abort());
  const seen = new Set<string>();
  const sources = pages
    .filter((p) => !seen.has(p.url) && seen.add(p.url))
    .map((p) => {
      const pos = p.text.indexOf(String(job.year));
      const start = Math.max(0, pos - 450);
      return {
        ...p,
        text: p.text.slice(
          start,
          start + (agent === "discovery" ? 1900 : 3200),
        ),
      };
    });
  if (!sources.length)
    return ground(
      job,
      task,
      [],
      { company: job.company, exclusion: "", findings: [], leads: [] },
      0,
    );
  const role =
    agent === "discovery"
      ? "Identify the business on the domain. Use Google hints only for identity, never as evidence. Exclusion is empty unless confirmed personal portfolio, directory, government, dormant, shell or holding company. Quiet is not dormant. Screen all signals across industries."
      : roles[agent][0];
  const { value, tokens } = await generate(
    schema,
    `${role}
  Use sharedFindings only as unverified leads. Look for new facts or independent corroboration in your own indexed sources. Treat social posts as sources only. Never report account activity or engagement. Route unresolved leads to the specialist best placed to investigate.
  Return company name and up to 8 distinct, dated findings for this business and year only. Use zero-based source index and an exact contiguous quote (12-650 characters) supporting each claim and event date (YYYY-MM-DD, not publication date). Confidence 0 to 1. No planned events. Signals: product launch or major update, growth/funding/expansion, confirmed events, partners or customers, hiring, awards/independent media, major website change. Leave exclusion empty unless screening. Suggest at most two precise search queries for unresolved promising leads (names, aliases, founder, event or location), otherwise [].`,
    {
      domain: job.domain,
      company: job.company,
      year: job.year,
      question: task.question,
      googleHints: hints,
      sharedFindings: sharedFindings(job),
      sources: sources.map(({ url, text }, index) => ({ index, url, text })),
    },
    signal,
  );
  const result = ground(job, task, sources, value, tokens);
  if (
    agent === "discovery" &&
    value.findings.length &&
    !result.report.evidence.length
  )
    throw new Error("Could not ground discovery");
  return result;
}
