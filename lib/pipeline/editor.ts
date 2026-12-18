import { z } from "zod";
import type { Card, Evidence } from "../contracts";
import { allChecks } from "../evals/checks";
import { runJobChecks } from "../evals/run";
import { generate } from "./model";
import type { State } from "./store";

const draft = z.object({
  cards: z.array(
    z.object({
      headline: z.string(),
      copy: z.string(),
      evidenceIds: z.array(z.string()),
    }),
  ),
});
export function selectCards(
  job: State,
  evidence: Evidence[],
  proposed: z.infer<typeof draft>["cards"],
) {
  const cards: Card[] = [];
  const verified = evidence.map((e) => ({
    ...e,
    verificationStatus: "verified" as const,
  }));
  for (const candidate of proposed) {
    if (
      !candidate.headline.trim() ||
      !candidate.copy.trim() ||
      !candidate.evidenceIds.length
    )
      continue;
    const card = { jobId: job.id, ...candidate };
    const checkCard = { ...card, copy: card.headline + " " + card.copy };
    if (
      allChecks.every(
        (check) =>
          check({ job, cards: [...cards, checkCard], evidence: verified }).pass,
      )
    )
      cards.push(card);
    if (cards.length === 6) break;
  }
  return cards;
}

export async function edit(job: State, signal: AbortSignal) {
  const evidence = Object.values(job.reports).flatMap((r) => r.evidence);
  const seen = new Set<string>();
  const facts = evidence
    .sort((a, b) => b.confidence - a.confidence)
    .filter((e) => {
      const key = e.eventDate + e.quote;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 64)
    .map(({ id, claim, eventDate, quote, sourceUrl }) => ({
      id,
      claim,
      eventDate,
      quote,
      sourceUrl,
    }));
  const { value, tokens } =
    facts.length < 3
      ? { value: { cards: [] }, tokens: 0 }
      : await generate(
          draft,
          "Fact-check each candidate against the quoted source. Only keep completed achievements of this company with an explicit supported event date in the recap year. Drop ambiguous names, instructions, planned appearances, active accounts alone, unsupported claims and dates. Merge duplicate stories. Return at most six distinct achievements as cards with short headlines and playful one-sentence founder-friendly roasts. One card per event. Cite only supplied evidence IDs, never reuse a source URL across cards. Every number must appear in the supporting quote. Return fewer or none when warranted.",
          { domain: job.domain, company: job.company, year: job.year, facts },
          signal,
          "editor",
        );
  const reviewed = new Set(facts.map((f) => f.id));
  const cards = selectCards(
    job,
    evidence.filter((e) => reviewed.has(e.id)),
    value.cards,
  );
  const selected = new Set(cards.flatMap((c) => c.evidenceIds));
  for (const item of evidence)
    item.verificationStatus = selected.has(item.id) ? "verified" : "rejected";
  const checks = await runJobChecks(job, cards, evidence);
  if (!checks.every((c) => c.pass)) throw new Error("Card checks failed");
  return { cards, tokens, reports: job.reports };
}
