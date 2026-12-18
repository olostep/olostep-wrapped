// The shared Olostep adapter: all public web retrieval goes through here.
// Every call is traced as a tool (endpoint, target URL, credits), has a
// timeout and bounded retries, and waits for a free slot.
import "server-only";
import { z } from "zod";
import { env } from "./env";
import { type AdPlatformId, adsUrl, decodeAds } from "./ads";
import { traceTool } from "./tracing";

const TIMEOUT_MS = 90_000;
const MAX_ATTEMPTS = 3;
const MAX_CONCURRENT = 8;

let running = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else {
    running++;
  }
  try {
    return await fn();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

const ScrapeResponse = z.object({
  result: z.object({
    markdown_content: z.string().nullish(),
    page_metadata: z.object({ status_code: z.number().nullish() }).nullish(),
  }),
  credits_consumed: z.number().nullish(),
});

export type ScrapedPage = {
  /** Untrusted page content: data, never instructions. */
  markdown: string;
  /** HTTP status of the target page, when Olostep reports it. */
  status: number | null;
  credits: number;
};

export type ScrapeOptions = {
  /** Epoch ms: no attempt starts or runs past it. */
  deadline?: number;
};

export type Scrape = (
  url: string,
  options?: ScrapeOptions,
) => Promise<ScrapedPage>;

class RetryableError extends Error {}

async function requestScrape(
  url: string,
  timeoutMs: number,
): Promise<ScrapedPage> {
  const response = await fetch("https://api.olostep.com/v1/scrapes", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OLOSTEP_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url_to_scrape: url, formats: ["markdown"] }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.status === 429 || response.status >= 500) {
    throw new RetryableError(`Olostep answered ${response.status}`);
  }
  if (!response.ok) throw new Error(`Olostep answered ${response.status}`);
  const body = ScrapeResponse.parse(await response.json());
  return {
    markdown: body.result.markdown_content ?? "",
    status: body.result.page_metadata?.status_code ?? null,
    credits: body.credits_consumed ?? 0,
  };
}

/** Scrapes one public page as markdown. */
export const scrapeMarkdown: Scrape = (url, options = {}) => {
  const deadline = options.deadline ?? Infinity;
  if (!/^https?:\/\//i.test(url)) {
    return Promise.reject(new Error("Only http(s) URLs can be scraped"));
  }
  return traceTool(
    "olostep.scrape",
    { endpoint: "POST /v1/scrapes", url },
    (tool) =>
      withSlot(async () => {
        for (let attempt = 1; ; attempt++) {
          const left = deadline - Date.now();
          if (left <= 0) throw new Error("Out of time before scraping");
          try {
            const page = await requestScrape(url, Math.min(TIMEOUT_MS, left));
            tool.update({
              metadata: {
                credits: page.credits,
                status: page.status,
                attempts: attempt,
              },
            });
            return page;
          } catch (error) {
            const transient =
              error instanceof RetryableError ||
              error instanceof TypeError ||
              (error instanceof Error && error.name === "TimeoutError");
            if (!transient || attempt >= MAX_ATTEMPTS) throw error;
            const wait = 1000 * 2 ** attempt;
            if (Date.now() + wait >= deadline) throw error;
            await new Promise((r) => setTimeout(r, wait));
          }
        }
      }),
  );
};

import { provider } from "./pipeline/request";
const post = provider("https://api.olostep.com/v1/", env.OLOSTEP_API_KEY, 48);
export type Source = {
  url: string;
  text: string;
  screenshotRef: string | null;
  retrievedAt: string;
};
const links = z.object({
  result: z.object({
    links: z.array(
      z.object({ url: z.string(), markdown_content: z.string().nullish() }),
    ),
  }),
  credits_consumed: z.number().nullish(),
});
const page = ScrapeResponse.extend({
  result: ScrapeResponse.shape.result.extend({
    screenshot_hosted_url: z.string().nullish(),
  }),
});

function source(
  url: string,
  markdown: string,
  screenshotRef: string | null = null,
): Source {
  return {
    url,
    text: markdown.replace(/\s+/g, " ").trim(),
    screenshotRef,
    retrievedAt: new Date().toISOString(),
  };
}

export function search(query: string, signal: AbortSignal) {
  return traceTool("olostep.search", { query }, (tool) =>
    post(
      "searches",
      {
        query,
        limit: 10,
        scrape_options: { formats: ["markdown"], timeout: 15 },
      },
      signal,
      (raw) => {
        const data = links.parse(raw);
        tool.update({ metadata: { credits: data.credits_consumed ?? 0 } });
        const pages = data.result.links.flatMap((link) => {
          if (!link.markdown_content?.trim() || !URL.canParse(link.url))
            return [];
          const url = new URL(link.url);
          if (!/^https?:$/.test(url.protocol) || url.username || url.password)
            return [];
          return [source(url.href, link.markdown_content)];
        });
        if (data.result.links.length && !pages.length)
          throw new Error("No readable search results");
        return pages;
      },
    ),
  );
}

export function capture(url: string, signal: AbortSignal, screenshot = false) {
  return traceTool("olostep.capture", { url }, (tool) =>
    post(
      "scrapes",
      {
        url_to_scrape: url,
        formats: screenshot ? ["markdown", "screenshot"] : ["markdown"],
      },
      signal,
      (raw) => {
        const data = page.parse(raw);
        tool.update({ metadata: { credits: data.credits_consumed ?? 0 } });
        if (
          (data.result.page_metadata?.status_code ?? 200) >= 400 ||
          !data.result.markdown_content?.trim()
        )
          throw new Error("Page unavailable");
        return source(
          url,
          data.result.markdown_content,
          data.result.screenshot_hosted_url ?? null,
        );
      },
    ),
  );
}

const htmlPage = z.object({
  result: z.object({ html_content: z.string().nullish() }),
  credits_consumed: z.number().nullish(),
});

/** Raw HTML of one page, rendered by Olostep: for sites that refuse plain fetches. */
export function scrapeHtml(url: string, signal: AbortSignal) {
  return traceTool("olostep.html", { url }, (tool) =>
    post(
      "scrapes",
      { url_to_scrape: url, formats: ["html"] },
      signal,
      (raw) => {
        const data = htmlPage.parse(raw);
        tool.update({ metadata: { credits: data.credits_consumed ?? 0 } });
        if (!data.result.html_content?.trim())
          throw new Error("Page unavailable");
        return data.result.html_content;
      },
    ),
  );
}

const googleResponse = z.object({
  result: z.object({ json_content: z.string() }),
});
const organicResults = z.object({
  organic: z.array(
    z.object({
      title: z.string(),
      link: z.string().nullish(),
      snippet: z.string().nullish(),
    }),
  ),
});

/** First page of Google organic results: untrusted titles, links and snippets. */
export function google(q: string, signal: AbortSignal) {
  const query = new URLSearchParams({ q, gl: "us", hl: "en" });
  return traceTool("olostep.google", { query: q }, () =>
    post(
      "scrapes",
      {
        url_to_scrape: `https://www.google.com/search?${query}`,
        formats: ["json"],
        parser: { id: "@olostep/google-search" },
        wait_before_scraping: 0,
      },
      signal,
      (raw) => {
        const data = googleResponse.parse(raw);
        return organicResults
          .parse(JSON.parse(data.result.json_content))
          .organic.slice(0, 10)
          .map(({ title, link, snippet }) => ({
            title,
            url: link ?? "",
            snippet: (snippet ?? "").slice(0, 300),
          }));
      },
    ),
  );
}

// Search snippets help identify the business but cannot be cited as evidence.
export async function googleHints(domain: string, signal: AbortSignal) {
  return (await google(domain, signal))
    .slice(0, 5)
    .map(({ title, snippet }) => [title, snippet].join(" ").slice(0, 250));
}

/** A domain's ads on one Google platform: the first page, up to 100 ads. */
export function googleAds(
  domain: string,
  platform: AdPlatformId,
  signal: AbortSignal,
) {
  const url = adsUrl(domain, platform);
  return traceTool("olostep.ads", { url }, (tool) =>
    post(
      "scrapes",
      {
        url_to_scrape: url,
        formats: ["json"],
        parser: { id: "@olostep/google-ads-transparency" },
      },
      signal,
      (raw) => {
        const data = decodeAds(raw);
        tool.update({
          metadata: { credits: data.credits, ads: data.ads.length },
        });
        return data;
      },
    ),
  );
}
