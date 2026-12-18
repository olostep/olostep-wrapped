// The "first slice" end to end, with no LLM: the product agent finds a
// company's changelog and writes launch cards. Costs a few Olostep credits
// per domain. Run: npm run slice -- <domain> [more domains] [year]
// One domain prints its cards; several print one comparison table.
import { isPublicDomain, normalizeDomain } from "../lib/domain";
import { runSlice, type SliceResult } from "../lib/slice";
import { initTracing } from "../lib/tracing";

function printOne(result: SliceResult): void {
  console.log(`${result.domain} · ${result.year}`);
  console.log(`Path used: ${result.pathUsed ?? "none found"}\n`);
  result.cards.forEach((card, i) => {
    console.log(
      `${i + 1}. ${card.headline}\n   ${card.copy}\n   ${card.sourceUrl}`,
    );
  });
  if (result.cards.length === 0) console.log("No verified launches found.");

  const { totals } = result;
  console.log(
    `\nVerified launches in ${result.year}: ${totals.verifiedLaunches}`,
  );
  if (totals.busiestMonth) {
    console.log(
      `Busiest month: ${totals.busiestMonth.month} (${totals.busiestMonth.count})`,
    );
  }
  console.log(
    `Entries outside ${result.year} (unverified): ${totals.otherEntries}`,
  );

  console.log("\nChecks:");
  const width = Math.max(...result.checks.map((check) => check.name.length));
  for (const check of result.checks) {
    const verdict = check.pass ? "PASS" : `FAIL  ${check.reason}`;
    console.log(`${check.name.padEnd(width)}  ${verdict}`);
  }
  console.log(
    `\nOlostep credits spent: ${result.credits} (${result.pages} pages)`,
  );
  console.log(
    result.traceId
      ? `Trace ID: ${result.traceId}`
      : "Langfuse keys not set: no trace was sent.",
  );
}

function printTable(results: (SliceResult | string)[], domains: string[]) {
  const rows = [
    ["domain", "path used", "verified", "busiest month", "checks", "credits"],
  ];
  results.forEach((result, i) => {
    if (typeof result === "string") {
      rows.push([domains[i] ?? "", `failed: ${result}`, "", "", "", ""]);
      return;
    }
    const busiest = result.totals.busiestMonth;
    rows.push([
      result.domain,
      result.pathUsed ?? "none",
      String(result.totals.verifiedLaunches),
      busiest ? `${busiest.month} (${busiest.count})` : "-",
      `${result.checks.filter((c) => c.pass).length}/${result.checks.length}`,
      String(result.credits),
    ]);
  });
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? "").length)),
  );
  for (const row of rows) {
    console.log(row.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  "));
  }
  for (const result of results) {
    if (typeof result === "string" || !result.traceId) continue;
    console.log(`${result.domain} trace: ${result.traceId}`);
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const yearArg = args.find((arg) => /^\d{4}$/.test(arg));
  const year = Number(yearArg ?? new Date().getUTCFullYear());
  const domains = args.filter((arg) => arg !== yearArg).map(normalizeDomain);
  if (domains.length === 0 || !domains.every(isPublicDomain)) {
    console.error("Usage: npm run slice -- <domain> [more domains] [year]");
    process.exitCode = 1;
    return;
  }
  initTracing();

  const results = await Promise.all(
    domains.map((domain) =>
      runSlice(domain, year).catch((error: unknown) =>
        error instanceof Error ? error.message : "unknown error",
      ),
    ),
  );
  const only = results[0];
  if (results.length === 1 && only && typeof only !== "string") printOne(only);
  else printTable(results, domains);
}

void main();
