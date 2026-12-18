import { z } from "zod";
import { EvidenceSchema, type Agent } from "../contracts";
import { capture, googleHints, search, type Source } from "../olostep";
import { generate } from "./model";
import type { State, Work, Report } from "./store";
import type { Finding, NewFinding, Run } from "./board";
import { isBoardAgent } from "./agents";
import { TOPICS, TOPIC_IDS } from "../topics";

export const roles = {
  product: [
    "Release detective. Separate real launches from roadmap promises.",
    "changelog releases product launches major updates GitHub",
  ],
  people: [
    "Beat reporter for the team. Check founder and executive departures, interim appointments and returns against dated statements. Count hires only after they join.",
    "founders leadership transitions departures reinstatements hiring LinkedIn",
  ],
  events: [
    "Skeptical stage manager. Confirm actual participation and role from recaps, never an agenda alone.",
    "conference speaker exhibitor demo day recap recording",
  ],
  media: [
    "News editor. Find what changed the company’s trajectory, including disputes, setbacks and responses. Prefer original reporting, filings and company statements over syndicated duplicates.",
    "funding customers acquisitions controversies investigations reversals news",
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
  turningPoint: 3,
  events: 2,
  partners: 2,
  hiring: 2,
  media: 2,
  website: 1,
};
const schema = z.object({
  company: z.string(),
  founders: z.array(z.string()),
  exclusion: z.string(),
  findings: z.array(
    z.object({
      source: z.int(),
      signal: z.enum([
        "product",
        "growth",
        "turningPoint",
        "events",
        "partners",
        "hiring",
        "media",
        "website",
      ]),
      topic: z.enum(TOPIC_IDS),
      urgent: z.boolean(),
      claim: z.string(),
      quote: z.string(),
      eventDate: z.string(),
      confidence: z.number(),
    }),
  ),
  leads: z.array(z.object({ agent: specialists, query: z.string() })),
});
type Extraction = Omit<z.infer<typeof schema>, "founders">;

export function ground(
  job: State,
  task: Work,
  pages: Source[],
  value: Extraction,
  tokens: number,
  offset = 0,
) {
  const signals = new Set<keyof typeof weights>();
  const findings: NewFinding[] = [];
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
    const turningPoint =
      f.signal === "turningPoint" || f.topic === "turning-point";
    const item = EvidenceSchema.safeParse({
      id: task.id + "-" + (offset + i),
      taskId: task.id,
      claim: f.claim,
      eventDate: f.eventDate,
      sourceUrl: page.url,
      quote,
      screenshotRef: page.screenshotRef,
      retrievedAt: page.retrievedAt,
      confidence: f.confidence,
      turningPoint,
      verificationStatus: "unverified",
    });
    if (!item.success) return [];
    signals.add(turningPoint ? "turningPoint" : f.signal);
    findings.push({
      topic: turningPoint ? "turning-point" : f.topic,
      urgent: f.urgent,
      headline: f.claim,
      // shortcut: extraction still returns one day; ask the model for a range when the source gives no day.
      happenedFrom: f.eventDate,
      happenedTo: f.eventDate,
      sources: [
        {
          url: page.url,
          quote,
          screenshotRef: page.screenshotRef,
          retrievedAt: page.retrievedAt,
        },
      ],
      confidence: f.confidence,
      fingerprint: f.signal + " " + page.url + " " + quote.slice(0, 120),
    });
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
    findings,
    founders: [] as string[],
    screening,
    exclusion,
    company: value.company.trim().slice(0, 100) || job.domain,
  };
}

export function queries(job: State, task: Work) {
  if (task.agent === "scout" || isBoardAgent(task.agent)) return [];
  const { domain, company, year } = job;
  const name = `"${company}" ${year}`;
  if (
    task.extraPages &&
    task.agent !== "discovery" &&
    task.agent !== "history" &&
    task.agent !== "editor"
  ) {
    const topics = {
      product: [
        "release notes OR changelog",
        "integration OR feature OR launched",
      ],
      people: [
        "hiring OR joined OR promoted",
        "founder OR leadership OR resigned OR returned",
      ],
      events: [
        "speaker OR panel OR workshop",
        "meetup OR hackathon OR conference",
      ],
      media: [
        "customer OR partner OR adoption",
        "investment OR acquisition OR investigation OR controversy OR outage",
      ],
    };
    // Search each quarter separately so late-year results cannot crowd out earlier work.
    const starts = ["01-01", "04-01", "07-01", "10-01"].map(
      (day) => year + "-" + day,
    );
    const terms = topics[task.agent];
    return starts.flatMap((start, i) =>
      terms.map(
        (topic, j) =>
          `"${company}" (${topic}) ${j === 1 ? "-site:" + domain : ""} after:${start} before:${starts[i + 1] ?? year + 1 + "-01-01"}`,
      ),
    );
  }
  if (task.parentTaskId) return [`${name} ${task.question}`];
  const official = `site:${domain} ${year}`;
  const external = `${name} -site:${domain}`;
  const identity = `"${domain}" ${year}`;
  const founders = (job.founders ?? []).map(
    (person) =>
      `${name} "${person}" (interview OR statement OR resigned OR returned OR testimony)`,
  );
  const plans = {
    discovery: [
      `${official} (changelog OR launch OR releases)`,
      `${identity} -site:${domain} (funding OR acquisition OR partnership)`,
      `${identity} (site:x.com OR site:linkedin.com) founder`,
      `${identity} (conference OR speaker OR award OR hiring)`,
      `${official} (news OR leadership OR investigation OR resignation OR reinstatement OR shutdown)`,
    ],
    product: [
      `${official} changelog`,
      `${name} site:github.com releases`,
      `${external} (launch OR integration)`,
      `${official} (docs OR blog) introduced`,
      `${name} site:producthunt.com`,
      `${name} site:x.com "released"`,
      `${external} "now supports"`,
      `${official} (pricing OR migration OR redesign)`,
    ],
    people: [
      `${name} site:linkedin.com "joined"`,
      `${official} (leadership OR resigned OR reinstated OR succession)`,
      `${external} (appointed OR hires OR departure OR returned)`,
      `${name} site:x.com hiring`,
      `${name} founder interview`,
      `${external} "team" (expanding OR headcount)`,
    ],
    events: [
      `${external} conference speaker recap`,
      `${name} site:youtube.com talk`,
      `${name} (hackathon OR meetup) recap`,
      `${name} site:linkedin.com "spoke"`,
      `${external} (exhibited OR sponsored OR "demo day")`,
      `${name} site:x.com workshop`,
      `${name} summit keynote recording`,
      `${official} (webinar OR conference OR event)`,
    ],
    media: [
      `${external} (funding OR acquired)`,
      `${external} (partnership OR customer)`,
      `${external} (controversy OR investigation OR lawsuit OR testimony)`,
      `${external} (outage OR recall OR shutdown OR reversal OR comeback)`,
      `${external} (investment OR growth OR revenue)`,
      `${external} "case study"`,
      `${name} site:news.ycombinator.com`,
      `${external} (award OR interview OR collaboration)`,
    ],
  };
  if (task.agent === "history" || task.agent === "editor") return [];
  const signals: Record<string, string[]> = {
    product: ["product"],
    people: ["hiring", "turningPoint"],
    events: ["events"],
    media: ["media", "partners", "growth", "turningPoint"],
  };
  const focused =
    job.screening?.route === "targeted" &&
    !job.screening.signals.some((s) => signals[task.agent]?.includes(s));
  const plan = plans[task.agent].slice(
    0,
    focused && task.agent !== "discovery" ? 5 : 8,
  );
  return task.agent === "people" ? [...plan, ...founders] : plan;
}

export function pageKey(raw: string) {
  const url = new URL(raw);
  url.hash = "";
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|gclid$|fbclid$)/i.test(key)) url.searchParams.delete(key);
  return url.href;
}

export function distinctPages(reports: State["reports"]) {
  return new Set(
    Object.values(reports).flatMap((r) => r.sources.map((s) => pageKey(s.url))),
  );
}

export function relatedLinks(
  domain: string,
  pages: Source[],
  seen: Set<string>,
) {
  const links = new Set<string>();
  for (const page of pages) {
    if (new URL(page.url).hostname.replace(/^www\./, "") !== domain) continue;
    for (const match of page.text.matchAll(/\]\(([^\s)]+)\)/g)) {
      const href = match[1]!;
      if (!URL.canParse(href, page.url)) continue;
      const url = new URL(href, page.url);
      if (
        url.protocol !== "https:" ||
        url.port ||
        url.username ||
        url.password ||
        url.hostname.replace(/^www\./, "") !== domain ||
        !/^\/(blog|changelog|releases|updates|news|customers|events)\//i.test(
          url.pathname,
        )
      )
        continue;
      const key = pageKey(url.href);
      if (!seen.has(key)) links.add(key);
      if (links.size === 4) return [...links];
    }
  }
  return [...links];
}

async function retrieve(
  job: State,
  agent: Agent,
  task: Work,
  signal: AbortSignal,
) {
  const { domain, year } = job;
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
  const plan = queries(job, task);
  const calls = plan.map((query) => search(query, signal));
  if (agent === "discovery")
    calls.push(capture(`https://${domain}/`, signal).then((home) => [home]));
  const results = await Promise.allSettled(calls);
  const groups = results.flatMap((r) =>
    r.status === "fulfilled" ? [r.value] : [],
  );
  if (
    !groups.length ||
    (agent === "discovery" &&
      results.slice(0, 2).some((r) => r.status === "rejected"))
  )
    throw new Error("Incomplete search");
  const seen = distinctPages(job.reports);
  const pages: Source[] = [];
  // Interleave ranks so one query cannot displace other sources.
  for (let i = 0; i < 10; i++)
    for (const group of groups) {
      const page = group[i];
      if (!page) continue;
      const key = pageKey(page.url);
      if (seen.has(key)) continue;
      seen.add(key);
      pages.push(page);
    }
  if (!task.parentTaskId && (agent === "product" || agent === "discovery")) {
    const linkSignal = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
    const linked = await Promise.allSettled(
      relatedLinks(domain, pages, seen).map((url) => capture(url, linkSignal)),
    );
    pages.unshift(
      ...linked.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
    );
  }
  return pages.slice(0, task.extraPages ?? 46);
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

/** `run` is this task's place on the shared board; without it the agent works from job state only. */
export async function research(
  job: State,
  task: Work,
  signal: AbortSignal,
  run?: Run,
) {
  const agent = task.agent;
  if (agent === "editor" || agent === "scout" || isBoardAgent(agent))
    throw new Error("Expected researcher");
  await run?.say("Searching and reading pages");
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
  await run?.say(`Reading ${pages.length} pages`);
  const sources = pages.map((p) => {
    const start = Math.max(0, p.text.indexOf(String(job.year)) - 1200);
    return {
      ...p,
      text: p.text.slice(start, start + (agent === "discovery" ? 4500 : 9000)),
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
  // What every other agent on this company has found so far, including tasks still running.
  const shared = run
    ? await run
        .board()
        .then((all) =>
          all.map((f) => ({
            taskId: f.agent,
            claim: f.headline,
            eventDate: f.happenedFrom,
            sourceUrl: f.sources[0]?.url ?? "",
          })),
        )
        .catch(() => sharedFindings(job))
    : sharedFindings(job);
  const urgent: Finding[] = [];
  const brief = (f: Finding) => ({
    agent: f.agent,
    claim: f.headline,
    from: f.happenedFrom,
    to: f.happenedTo,
  });
  const size = agent === "discovery" ? 46 : 10;
  const batches = Array.from(
    { length: Math.ceil(sources.length / size) },
    (_, i) => sources.slice(i * size, (i + 1) * size),
  );
  const reports = await Promise.allSettled(
    batches.map(async (batch, i) => {
      const { value, tokens } = await generate(
        schema,
        `${role}
  Use sharedFindings only as unverified leads. Look for new facts or independent corroboration in your own indexed sources. Treat social posts as sources only. Never report account activity or engagement. Route unresolved leads to the specialist best placed to investigate.
  Return company name, up to two founder names explicitly identified on the company site (otherwise []), and up to 8 distinct, dated findings for this business and year only. Use zero-based source index and an exact contiguous quote (12-650 characters) supporting each claim and event date (YYYY-MM-DD, not publication date). Confidence 0 to 1. No planned events. Signals: product launch or major update, growth/funding/expansion, confirmed events, partners or customers, hiring, awards/independent media, major website change.
  Prioritize consequential events over routine announcements. Use signal turningPoint for documented leadership changes, crises, reversals, recoveries and other pivotal developments. Capture each step separately, including responses or resolutions. For controversies, record the specific public action and actor (e.g. the board opened an inquiry), not suspected conduct as fact. Require a primary record or reputable independent reporting. Avoid rumors, private gossip and speculation. Seek follow-up evidence for unresolved stories.
  Leave exclusion empty unless screening. File each finding under one of the topics. Set urgent only when the other agents researching this company must know now to search correctly (the company was renamed, rebranded, acquired or shut down, the domain belongs to another business, or a launch that changes what to look for); almost always false. Treat urgentFromOtherAgents as the latest context from other agents. Suggest at most two precise search queries for unresolved promising leads (names, aliases, founder, event or location), otherwise [].`,
        {
          domain: job.domain,
          company: job.company,
          year: job.year,
          question: task.question,
          googleHints: hints,
          sharedFindings: shared,
          // Findings other agents flagged urgent while this one worked: they interrupt into its context.
          urgentFromOtherAgents: (urgent.push(...(run?.urgent() ?? [])),
          urgent).map(brief),
          topics: TOPICS,
          sources: batch.map(({ url, text }, index) => ({ index, url, text })),
        },
        signal,
        agent,
      );
      const result = ground(job, task, batch, value, tokens, i * 8);
      // Publish at once, so peers and the page see it while this task continues.
      await run
        ?.add(result.findings)
        .catch(() => console.error("Board write failed"));
      result.founders = value.founders
        .filter(
          (n) =>
            n.length > 1 &&
            n.length < 90 &&
            batch.some(
              (p) =>
                new URL(p.url).hostname.replace(/^www\./, "") === job.domain &&
                p.text.includes(n),
            ),
        )
        .slice(0, 2);
      if (
        agent === "discovery" &&
        value.findings.length &&
        !result.report.evidence.length
      )
        throw new Error("Could not ground discovery");
      return result;
    }),
  );
  const completed = reports.flatMap((r) =>
    r.status === "fulfilled" ? [r.value] : [],
  );
  const first = completed[0];
  if (!first) throw new Error("Research extraction failed");
  for (const other of completed.slice(1)) {
    first.report.tokens += other.report.tokens;
    first.report.sources.push(...other.report.sources);
    first.report.evidence.push(...other.report.evidence);
    first.report.leads.push(...other.report.leads);
  }
  return first;
}
