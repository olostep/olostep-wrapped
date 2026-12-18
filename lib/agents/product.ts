// The product agent's first slice: find a company's changelog and turn every
// dated entry into evidence. No LLM. Page text is data, never instructions:
// nothing here acts on what a page says, it only copies titles, dates and URLs.
import type { Card, Evidence, Job, Task } from "../contracts";
import type { Scrape } from "../olostep";

export type ChangelogEntry = {
  url: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** The entry's words on the page, cleaned of markup. */
  quote: string;
};

/** Where launches usually live, tried in this order. */
export const LAUNCH_PATHS = [
  "/changelog",
  "/changes",
  "/releases",
  "/whats-new",
  "/updates",
  "/blog",
] as const;

/** A path is used only if its first page has this many entries in the recap year. */
const MIN_ENTRIES = 3;
const MAX_PAGES = 10;
const MAX_QUOTE = 300;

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

function monthNumber(name: string): number {
  const lower = name.toLowerCase();
  const index = MONTHS.findIndex(
    (month) =>
      month === lower || (lower.length >= 3 && month.startsWith(lower)),
  );
  return index + 1;
}

type FoundDate = { date: string; match: string };

/** The first full date in a text: 2026-03-03, "March 3, 2026" or "3 March 2026". */
export function findDate(text: string): FoundDate | null {
  const iso = /(?<!\d)(\d{4})[-/.](\d{2})[-/.](\d{2})(?!\d)/.exec(text);
  if (iso) {
    const date = isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (date) return { date, match: iso[0] };
  }
  const monthFirst =
    /(?<!\p{L})(\p{L}{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})(?!\d)/u.exec(
      text,
    );
  if (monthFirst) {
    const date = isoDate(
      Number(monthFirst[3]),
      monthNumber(monthFirst[1] ?? ""),
      Number(monthFirst[2]),
    );
    if (date) return { date, match: monthFirst[0] };
  }
  const dayFirst =
    /(?<!\d)(\d{1,2})(?:st|nd|rd|th)? (\p{L}{3,9})\.?,? (\d{4})(?!\d)/u.exec(
      text,
    );
  if (dayFirst) {
    const date = isoDate(
      Number(dayFirst[3]),
      monthNumber(dayFirst[2] ?? ""),
      Number(dayFirst[1]),
    );
    if (date) return { date, match: dayFirst[0] };
  }
  return null;
}

const RELATIVE_DATE =
  /(?<!\p{L})(?:\d+|an?|one|two|three|a few)\s+(?:second|minute|hour|day|week|month|year)s?\s+ago(?!\p{L})/giu;

/** Plain text: no HTML tags, markdown markup or relative dates ("1 Day Ago"). */
export function cleanText(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/[*_`]+/g, "")
    .replace(RELATIVE_DATE, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
}

const firstSentence = (text: string): string =>
  /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

const clip = (text: string): string =>
  text.length > MAX_QUOTE ? `${text.slice(0, MAX_QUOTE - 1).trimEnd()}…` : text;

/**
 * Format 1: every markdown link to a URL under the page's own path that
 * carries a date (in the URL, else in the link text). Deduplicated by URL.
 */
function parseLinks(body: string, page: URL): ChangelogEntry[] {
  const base = page.pathname.replace(/\/+$/, "");
  const entries = new Map<string, ChangelogEntry>();
  const links = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\(\s*([^)\s]+)[^)]*\)/g;
  for (const match of body.matchAll(links)) {
    const linkText = match[1] ?? "";
    let url: URL;
    try {
      url = new URL(match[2] ?? "", page);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || url.host !== page.host) continue;
    if (!url.pathname.startsWith(`${base}/`)) continue;
    const quote = cleanText(linkText);
    const date = findDate(url.pathname)?.date ?? findDate(quote)?.date;
    // The text inside <h3>…</h3> if present, else the first sentence.
    const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(linkText);
    const title = heading?.[1] ? cleanText(heading[1]) : firstSentence(quote);
    if (!date || !title) continue;
    url.hash = "";
    const href = url.toString();
    if (!entries.has(href)) {
      entries.set(href, { url: href, title, date, quote: clip(quote) });
    }
  }
  return [...entries.values()];
}

type Heading = { line: number; level: number; text: string; anchor: string };

const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");

function parseHeading(raw: string, line: number): Heading | null {
  const match = /^(#{2,4})\s+(.*?)\s*#*\s*$/.exec(raw);
  if (!match) return null;
  let rest = match[2] ?? "";
  // An explicit anchor: "## Title {#id}" or "## [Title](#id)".
  const explicit =
    /\{#([^}\s]+)\}/.exec(rest)?.[1] ?? /\]\(#([^)\s]+)\)/.exec(rest)?.[1];
  rest = rest.replace(/\{#[^}]*\}/, "");
  const text = cleanText(rest);
  if (!text) return null;
  // Without one, most site generators derive the anchor from the heading text.
  return {
    line,
    level: (match[1] ?? "").length,
    text,
    anchor: explicit ?? slug(text),
  };
}

/**
 * Format 2: entries inline on the page, under "## March 3, 2026" date
 * headings or under a heading followed by a date line. The entry's URL is
 * the page URL plus the heading's anchor.
 */
function parseInline(body: string, page: URL): ChangelogEntry[] {
  const lines = body.split("\n");
  const headings = lines.flatMap((raw, i) => parseHeading(raw, i) ?? []);
  const entries = new Map<string, ChangelogEntry>();

  for (const [index, heading] of headings.entries()) {
    const after = headings.slice(index + 1);
    const end =
      after.find((other) => other.level <= heading.level)?.line ?? lines.length;
    const nextHeading = after[0] && after[0].line < end ? after[0] : null;
    const text = lines
      .slice(heading.line + 1, nextHeading?.line ?? end)
      .map((line) => cleanText(line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")))
      .filter(Boolean);

    let date: string;
    let title: string;
    let paragraph: string | undefined;
    const inHeading = findDate(heading.text);
    if (inHeading) {
      // "## March 3, 2026", or "## v2.1 - March 3, 2026".
      date = inHeading.date;
      const rest = heading.text
        .replace(inHeading.match, "")
        .replace(/^[\s\-–—:|·()]+|[\s\-–—:|·()]+$/g, "");
      paragraph = text[0];
      title =
        rest.length >= 3
          ? rest
          : (nextHeading?.text ?? firstSentence(paragraph ?? ""));
    } else {
      // "## Webhooks" followed by a line that is just a date.
      const dateLine = text[0] ?? "";
      const below = findDate(dateLine);
      if (!below) continue;
      const extra = dateLine.replace(below.match, "").replace(/[^\p{L}]/gu, "");
      if (extra.length > 12) continue;
      date = below.date;
      title = heading.text;
      paragraph = text[1];
    }
    if (!title) continue;

    const url = new URL(page);
    url.hash = heading.anchor;
    const href = url.toString();
    if (entries.has(href)) continue;
    const quote =
      paragraph && paragraph !== title ? `${title}. ${paragraph}` : title;
    entries.set(href, { url: href, title, date, quote: clip(quote) });
  }
  return [...entries.values()];
}

/**
 * The dated entries on one page, in whichever of the two formats finds more
 * entries in `year` (any year when it is omitted).
 */
export function parseChangelog(
  markdown: string,
  pageUrl: string,
  year?: number,
): ChangelogEntry[] {
  const page = new URL(pageUrl);
  // Everything before the first "# " heading is cookie banner and navigation.
  const start = markdown.search(/^# /m);
  const body = start >= 0 ? markdown.slice(start) : markdown;
  const count = (entries: ChangelogEntry[]): number =>
    year === undefined ? entries.length : inYear(entries, year);
  const links = parseLinks(body, page);
  const inline = parseInline(body, page);
  return count(inline) > count(links) ? inline : links;
}

const inYear = (entries: ChangelogEntry[], year: number): number =>
  entries.filter((entry) => entry.date.startsWith(`${year}-`)).length;

export type LaunchResearch = {
  /** The path that had the launches, or null when none of them did. */
  pathUsed: string | null;
  evidence: Evidence[];
  credits: number;
  /** Pages scraped, including paths that were tried and not used. */
  pages: number;
};

export type ResearchOptions = {
  /** Pages to follow on the chosen path (default and maximum 10). */
  maxPages?: number;
  /** Epoch ms after which no new page is requested. */
  deadline?: number;
};

/**
 * Tries LAUNCH_PATHS in order and uses the first whose page has at least 3
 * entries dated in the recap year. Then follows ?page=N, stopping once a page
 * reaches back before the recap year. One Evidence per entry; only entries
 * dated in the recap year are verified.
 */
export async function researchLaunches(
  job: Job,
  task: Task,
  scrape: Scrape,
  options: ResearchOptions = {},
): Promise<LaunchResearch> {
  const maxPages = Math.min(options.maxPages ?? MAX_PAGES, MAX_PAGES);
  const deadline = options.deadline ?? Infinity;
  const found = new Map<string, ChangelogEntry>();
  let pathUsed: string | null = null;
  let credits = 0;
  let pages = 0;

  const read = async (url: string): Promise<ChangelogEntry[] | null> => {
    if (Date.now() >= deadline) return null;
    try {
      const page = await scrape(url, { deadline });
      credits += page.credits;
      pages++;
      if (page.status !== null && page.status >= 400) return null;
      return parseChangelog(page.markdown, url, job.year);
    } catch {
      // An unreachable page is a gap, not a failed job.
      pages++;
      return null;
    }
  };
  const reachesBack = (entries: ChangelogEntry[]): boolean =>
    entries.some((entry) => entry.date < `${job.year}-01-01`);

  for (const path of LAUNCH_PATHS) {
    const first = `https://${job.domain}${path}`;
    const entries = await read(first);
    if (!entries || inYear(entries, job.year) < MIN_ENTRIES) continue;
    pathUsed = path;
    for (const entry of entries) found.set(entry.url, entry);

    let last = entries;
    for (let n = 2; n <= maxPages && !reachesBack(last); n++) {
      const next = await read(`${first}?page=${n}`);
      const fresh = (next ?? []).filter((entry) => !found.has(entry.url));
      // No new entries: the site has no such page, or ignores ?page=.
      if (!next || fresh.length === 0) break;
      for (const entry of fresh) found.set(entry.url, entry);
      last = next;
    }
    break;
  }

  const retrievedAt = new Date().toISOString();
  const evidence = [...found.values()].map((entry, i): Evidence => ({
    id: `ev_${task.id}_${i + 1}`,
    taskId: task.id,
    claim: entry.title,
    eventDate: entry.date,
    sourceUrl: entry.url,
    quote: entry.quote,
    screenshotRef: null,
    retrievedAt,
    confidence: 0.8,
    verificationStatus: entry.date.startsWith(`${job.year}-`)
      ? "verified"
      : "unverified",
  }));
  return { pathUsed, evidence, credits, pages };
}

/** One card for each of the `limit` most recent verified entries. */
export function launchCards(job: Job, evidence: Evidence[], limit = 5): Card[] {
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
