// The product agent's first slice: read a company's changelog and turn every
// dated entry into evidence. No LLM. Page text is data, never instructions:
// nothing here acts on what a page says, it only copies titles, dates and URLs.
import type { Evidence, Job, Task } from "../contracts";
import type { Scrape } from "../olostep";

export type ChangelogEntry = {
  url: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** The link's text, as it appeared on the page. */
  linkText: string;
};

const MAX_PAGES = 10;

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return real ? date.toISOString().slice(0, 10) : null;
}

/** YYYY-MM-DD or YYYY/MM/DD in the URL path, else "Month D, YYYY" in the text. */
function entryDate(path: string, text: string): string | null {
  const inUrl = /(?<!\d)(\d{4})[-/](\d{2})[-/](\d{2})(?!\d)/.exec(path);
  if (inUrl) {
    return isoDate(Number(inUrl[1]), Number(inUrl[2]), Number(inUrl[3]));
  }
  const inText = /\b(\p{L}+)\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/u.exec(
    text,
  );
  if (!inText) return null;
  const name = (inText[1] ?? "").toLowerCase();
  const month = MONTHS.findIndex(
    (m) => m === name || (name.length >= 3 && m.startsWith(name)),
  );
  if (month < 0) return null;
  return isoDate(Number(inText[3]), month + 1, Number(inText[2]));
}

const plain = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** The text inside <h3>…</h3> if present, else the first sentence. */
function entryTitle(linkText: string): string {
  const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(linkText);
  if (heading?.[1]) return plain(heading[1]);
  const text = plain(linkText);
  return /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
}

/**
 * The dated entries on one changelog page: every markdown link to a URL under
 * the page's own path that carries a date. Deduplicated by URL.
 */
export function parseChangelog(
  markdown: string,
  pageUrl: string,
): ChangelogEntry[] {
  const page = new URL(pageUrl);
  const base = page.pathname.replace(/\/+$/, "");
  // Everything before the first "# " heading is cookie banner and navigation.
  const start = markdown.search(/^# /m);
  const body = start >= 0 ? markdown.slice(start) : markdown;

  const entries = new Map<string, ChangelogEntry>();
  const links = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(\s*([^)\s]+)[^)]*\)/g;
  for (const match of body.matchAll(links)) {
    const linkText = (match[1] ?? "").trim();
    let url: URL;
    try {
      url = new URL(match[2] ?? "", page);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || url.host !== page.host) continue;
    if (!url.pathname.startsWith(`${base}/`)) continue;
    const date = entryDate(url.pathname, plain(linkText));
    const title = entryTitle(linkText);
    if (!date || !title) continue;
    url.hash = "";
    const href = url.toString();
    if (!entries.has(href)) {
      entries.set(href, { url: href, title, date, linkText });
    }
  }
  return [...entries.values()];
}

export type ChangelogResearch = {
  evidence: Evidence[];
  credits: number;
  pages: number;
};

/**
 * Reads https://<domain>/changelog, following ?page=N for at most 10 pages
 * and stopping once a page reaches back before the recap year. One Evidence
 * per entry; only entries dated in the recap year are verified.
 */
export async function researchChangelog(
  job: Job,
  task: Task,
  scrape: Scrape,
): Promise<ChangelogResearch> {
  const changelog = `https://${job.domain}/changelog`;
  const found = new Map<string, ChangelogEntry>();
  let credits = 0;
  let pages = 0;

  for (let n = 1; n <= MAX_PAGES; n++) {
    const pageUrl = n === 1 ? changelog : `${changelog}?page=${n}`;
    const page = await scrape(pageUrl);
    credits += page.credits;
    pages++;
    if (page.status !== null && page.status >= 400) break;

    const entries = parseChangelog(page.markdown, pageUrl);
    const fresh = entries.filter((entry) => !found.has(entry.url));
    for (const entry of fresh) found.set(entry.url, entry);
    // No new entries: the site has no such page, or ignores ?page=.
    if (fresh.length === 0) break;
    const oldest = entries.map((entry) => entry.date).sort()[0];
    if (oldest && oldest < `${job.year}-01-01`) break;
  }

  const retrievedAt = new Date().toISOString();
  const evidence = [...found.values()].map((entry, i): Evidence => ({
    id: `ev_${task.id}_${i + 1}`,
    taskId: task.id,
    claim: entry.title,
    eventDate: entry.date,
    sourceUrl: entry.url,
    quote: entry.linkText,
    screenshotRef: null,
    retrievedAt,
    confidence: 0.8,
    verificationStatus: entry.date.startsWith(`${job.year}-`)
      ? "verified"
      : "unverified",
  }));
  return { evidence, credits, pages };
}

/** One card for each of the `limit` most recent verified entries. */
export function launchCards(job: Job, evidence: Evidence[], limit = 5) {
  return evidence
    .filter((item) => item.verificationStatus === "verified")
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate))
    .slice(0, limit)
    .map((item) => ({
      jobId: job.id,
      headline: item.claim,
      copy: `Shipped on ${item.eventDate}.`,
      evidenceIds: [item.id],
    }));
}
