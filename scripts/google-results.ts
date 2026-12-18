import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { env } from "../lib/env";
import { provider } from "../lib/pipeline/request";

const concurrency = 4;
const post = provider(
  "https://api.olostep.com/v1/",
  env.OLOSTEP_API_KEY,
  concurrency,
);
const file = "datasets/google-results.json";
const response = z.object({ result: z.object({ json_content: z.string() }) });
const page = z.object({
  organic: z.array(
    z.object({
      title: z.string(),
      link: z.url({ protocol: /^https?$/ }),
      position: z.number(),
      snippet: z.string().nullish(),
    }),
  ),
});

async function lookup(domain: string) {
  const query = new URLSearchParams({ q: domain, gl: "us", hl: "en" });
  const results = await post(
    "scrapes",
    {
      url_to_scrape: `https://www.google.com/search?${query}`,
      formats: ["json"],
      parser: { id: "@olostep/google-search" },
      wait_before_scraping: 0,
    },
    AbortSignal.timeout(65000),
    (raw) => {
      const data = page.parse(
        JSON.parse(response.parse(raw).result.json_content),
      );
      return data.organic.map(({ title, link, position, snippet }) => {
        const url = new URL(link);
        if (url.username || url.password)
          throw new Error("URL contains credentials");
        return { rank: position, url: link, title, snippet: snippet ?? null };
      });
    },
  );
  return { retrievedAt: new Date().toISOString(), results };
}

type SearchPage = Awaited<ReturnType<typeof lookup>>;
type Snapshot = Record<string, SearchPage>;

function save(domains: string[], saved: Snapshot) {
  const ordered: Record<
    string,
    SearchPage & { firstMatchingRank: number | null }
  > = {};
  for (const domain of domains) {
    const entry = saved[domain];
    if (!entry) continue;
    const { retrievedAt, results } = entry;
    const match = results.find(({ url }) => {
      const host = new URL(url).hostname;
      return host === domain || host.endsWith("." + domain);
    });
    ordered[domain] = {
      retrievedAt,
      firstMatchingRank: match?.rank ?? null,
      results,
    };
  }
  writeFileSync(file + ".tmp", JSON.stringify(ordered, null, 2) + "\n");
  renameSync(file + ".tmp", file);
}

async function main() {
  const domains = readFileSync("datasets/companies.csv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => {
      const domain = /^(?:"(?:[^"]|"")*"|[^,]*),([^,]+),/.exec(row)?.[1];
      return z.hostname().parse(domain);
    });

  const saved: Snapshot = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Snapshot)
    : {};
  if (existsSync(file)) save(domains, saved);
  const pending = domains.filter((d) => !saved[d]);
  async function worker() {
    for (let domain = pending.shift(); domain; domain = pending.shift()) {
      try {
        saved[domain] = await lookup(domain);
      } catch (error) {
        console.error(
          domain,
          error instanceof Error ? error.message : "Search failed",
        );
        process.exitCode = 1;
        continue;
      }
      save(domains, saved);
      console.log(domain, saved[domain]?.results.length);
    }
  }
  if (process.argv.includes("--one")) pending.splice(1);
  await Promise.all(Array.from({ length: concurrency }, worker));
}
void main();
