// Board agents: add one entry here and every job runs it right after discovery,
// beside the researchers. An agent gets the company (`job`), its place on the
// board (`run`) and a time limit (`signal`). It writes findings with
// run.add() (flag `urgent` when the others should know now), says what it is
// doing with run.say(), and can read the others: run.board(), run.news(),
// run.urgent(). Its findings reach the editor like any researcher's.
import "server-only";
import { googleAds } from "../olostep";
import type { Finding, Run } from "./board";
import type { Report, State } from "./store";

export type AgentContext = { job: State; run: Run; signal: AbortSignal };
type BoardAgent = {
  /** What the page shows for its task. */
  question: string;
  run: (ctx: AgentContext) => Promise<void>;
};

export const boardAgents = {
  ads: {
    question: "Google Search ads in the Ads Transparency Center",
    run: searchAds,
  },
} satisfies Record<string, BoardAgent>;
export type BoardAgentId = keyof typeof boardAgents;
export const isBoardAgent = (agent: string): agent is BoardAgentId =>
  Object.hasOwn(boardAgents, agent);

const day = (iso: string) => iso.slice(0, 10);

/** A board agent's findings as a report, so the editor weighs them like a researcher's. */
export function toReport(taskId: string, findings: Finding[]): Report {
  return {
    tokens: 0,
    leads: [],
    sources: findings.flatMap((f) =>
      f.sources.map((s) => ({
        url: s.url,
        screenshotRef: s.screenshotRef ?? null,
      })),
    ),
    evidence: findings.flatMap((f, i) => {
      const source = f.sources.find((s) => s.quote) ?? f.sources[0];
      if (!source) return [];
      return [
        {
          id: taskId + "-" + i,
          taskId,
          claim: f.headline,
          // shortcut: the editor takes one day; use the end of the range.
          eventDate: f.happenedTo,
          sourceUrl: source.url,
          quote: source.quote ?? f.headline,
          screenshotRef: source.screenshotRef ?? null,
          retrievedAt: source.retrievedAt ?? f.createdAt,
          confidence: f.confidence ?? 0.5,
          verificationStatus: "unverified" as const,
        },
      ];
    }),
  };
}

/** One finding: how much the company advertised on Google Search in the year. */
async function searchAds({ job, run, signal }: AgentContext) {
  await run.say("Reading Google's Ads Transparency Center");
  const { total, ads } = await googleAds(job.domain, "SEARCH", signal);
  const start = job.year + "-01-01";
  const end = job.year + "-12-31";
  const inYear = ads.filter(
    (a) =>
      a.firstShown &&
      a.lastShown &&
      day(a.firstShown) <= end &&
      day(a.lastShown) >= start,
  );
  // Other advertisers can target the domain too: keep the main advertiser.
  const counts = new Map<string, number>();
  for (const a of inYear)
    counts.set(a.advertiser, (counts.get(a.advertiser) ?? 0) + 1);
  const [advertiser, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [
    "",
    0,
  ];
  if (count < 3) return run.say(`${total} ads on record, none to report`);
  const own = inYear.filter((a) => a.advertiser === advertiser);
  const first = own.map((a) => day(a.firstShown!)).sort()[0]!;
  const last = own
    .map((a) => day(a.lastShown!))
    .sort()
    .at(-1)!;
  await run.add([
    {
      topic: "advertising",
      headline: `${advertiser} ran ${count} Google Search ads in ${job.year}`,
      description: `Among the ${ads.length} newest of ${total} ads on record for ${job.domain}.`,
      happenedFrom: first < start ? start : first,
      happenedTo: last > end ? end : last,
      sources: own
        .filter((a) => a.details)
        .slice(0, 3)
        .map((a) => ({
          url: a.details!,
          quote: `${advertiser} ran ${count} Google Search ads in ${job.year}; this one was shown ${a.days ?? "?"} days, ${day(a.firstShown!)} to ${day(a.lastShown!)}.`,
          screenshotRef: a.image,
        })),
      confidence: 0.9,
      fingerprint: "google-search-ads",
    },
  ]);
  await run.say(`${count} Google Search ads by ${advertiser}`);
}
