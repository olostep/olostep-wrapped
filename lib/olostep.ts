// The shared Olostep adapter: all public web retrieval goes through here.
// Every call is traced as a tool (endpoint, target URL, credits), has a
// timeout and bounded retries, and waits for a free slot.
import "server-only";
import { z } from "zod";
import { env } from "./env";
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

export type Scrape = (url: string) => Promise<ScrapedPage>;

class RetryableError extends Error {}

async function requestScrape(url: string): Promise<ScrapedPage> {
  const response = await fetch("https://api.olostep.com/v1/scrapes", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OLOSTEP_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url_to_scrape: url, formats: ["markdown"] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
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
export const scrapeMarkdown: Scrape = (url) => {
  if (!/^https?:\/\//i.test(url)) {
    return Promise.reject(new Error("Only http(s) URLs can be scraped"));
  }
  return traceTool(
    "olostep.scrape",
    { endpoint: "POST /v1/scrapes", url },
    (tool) =>
      withSlot(async () => {
        for (let attempt = 1; ; attempt++) {
          try {
            const page = await requestScrape(url);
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
            await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
          }
        }
      }),
  );
};
