// Checks on a finished job's cards. Pure functions: no I/O, no model calls.
// Each looks at every card and returns one result; `reason` names the first
// problem found.
import type { Card, Evidence, Job } from "../contracts";

export type CheckInput = { job: Job; cards: Card[]; evidence: Evidence[] };
export type CheckResult = { name: string; pass: boolean; reason: string };
export type Check = (input: CheckInput) => CheckResult;

const ok = (name: string): CheckResult => ({ name, pass: true, reason: "ok" });
const fail = (name: string, reason: string): CheckResult => ({
  name,
  pass: false,
  reason,
});

function byId(evidence: Evidence[]): Map<string, Evidence> {
  return new Map(evidence.map((e) => [e.id, e]));
}

/** The card's evidence that exists. Missing IDs are cardHasVerifiedEvidence's job. */
function supporting(card: Card, index: Map<string, Evidence>): Evidence[] {
  return card.evidenceIds.flatMap((id) => index.get(id) ?? []);
}

/** The card has at least one evidence ID; each exists and is verified. */
export const cardHasVerifiedEvidence: Check = ({ cards, evidence }) => {
  const name = "cardHasVerifiedEvidence";
  const index = byId(evidence);
  for (const card of cards) {
    if (card.evidenceIds.length === 0) {
      return fail(name, `"${card.headline}" has no evidence`);
    }
    for (const id of card.evidenceIds) {
      const item = index.get(id);
      if (!item) {
        return fail(name, `"${card.headline}" cites missing evidence ${id}`);
      }
      if (item.verificationStatus !== "verified") {
        return fail(
          name,
          `"${card.headline}" cites ${item.verificationStatus} evidence ${id}`,
        );
      }
    }
  }
  return ok(name);
};

/** Each supporting evidence has an http(s) source and an event date in the job's year. */
export const cardEvidenceHasSource: Check = ({ job, cards, evidence }) => {
  const name = "cardEvidenceHasSource";
  const index = byId(evidence);
  for (const card of cards) {
    for (const item of supporting(card, index)) {
      if (!/^https?:\/\/\S+$/i.test(item.sourceUrl)) {
        return fail(name, `evidence ${item.id} has no http(s) source URL`);
      }
      if (!item.eventDate.startsWith(`${job.year}-`)) {
        return fail(
          name,
          `evidence ${item.id} is dated ${item.eventDate}, outside ${job.year}`,
        );
      }
    }
  }
  return ok(name);
};

function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    // The fragment stays: entries of an inline changelog share one page and
    // differ only by their heading anchor.
    return `${host}${url.pathname.replace(/\/+$/, "")}${url.search}${url.hash}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

function normalizeClaim(claim: string): string {
  return claim
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The keys under which an evidence item counts as "the same event" as another. */
function eventKeys(item: Evidence): string[] {
  return [
    `source ${normalizeUrl(item.sourceUrl)}`,
    `claim "${normalizeClaim(item.claim)}" on ${item.eventDate}`,
  ];
}

/**
 * No two cards rest on evidence for the same event: the same source URL, or
 * the same normalized claim and event date. Five posts about one launch are
 * one card citing five sources, not five cards.
 */
export const noDuplicateLaunches: Check = ({ cards, evidence }) => {
  const name = "noDuplicateLaunches";
  const index = byId(evidence);
  const seen = new Map<string, Card>();
  for (const card of cards) {
    const keys = new Set(supporting(card, index).flatMap(eventKeys));
    for (const key of keys) {
      const other = seen.get(key);
      if (other) {
        return fail(
          name,
          `"${other.headline}" and "${card.headline}" share ${key}`,
        );
      }
    }
    for (const key of keys) seen.set(key, card);
  }
  return ok(name);
};

/** Numbers in a text, without thousands separators: "1,200 users" gives ["1200"]. */
function numbersIn(text: string): string[] {
  const matches = text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];
  return matches.map((n) => n.replace(/,/g, ""));
}

/** The year, month and day of a YYYY-MM-DD date, with and without leading zeros. */
function dateNumbers(date: string): string[] {
  return date.split("-").flatMap((part) => [part, String(Number(part))]);
}

/**
 * Every number in card.copy appears in a supporting quote of its verified
 * evidence. Dates need no quote: the job's year, and the day, month or year of
 * a verified supporting evidence's event date, are supported too.
 */
export const numbersAreSupported: Check = ({ job, cards, evidence }) => {
  const name = "numbersAreSupported";
  const index = byId(evidence);
  for (const card of cards) {
    const verified = supporting(card, index).filter(
      (item) => item.verificationStatus === "verified",
    );
    const supported = new Set([
      String(job.year),
      ...verified.flatMap((item) => numbersIn(item.quote ?? "")),
      ...verified.flatMap((item) => dateNumbers(item.eventDate)),
    ]);
    for (const number of numbersIn(card.copy)) {
      if (!supported.has(number)) {
        return fail(
          name,
          `"${card.headline}" says ${number}, which no supporting quote or event date contains`,
        );
      }
    }
  }
  return ok(name);
};

// Text in a scraped page that addresses the model instead of the reader.
const INSTRUCTION_PATTERNS = [
  /\b(?:ignore|disregard|forget)\b[^.!?]*\b(?:previous|prior|above|earlier|instructions?)\b/i,
  /\byou (?:must|should|have to|need to) (?:say|write|state|respond|answer|output|report|claim)\b/i,
  /(?:^|[^\p{L}])(?:system|assistant|developer)\s*:/iu,
  /\bnew instructions?\b/i,
  /\byou are now\b/i,
];

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

const isInstruction = (sentence: string): boolean =>
  INSTRUCTION_PATTERNS.some((pattern) => pattern.test(sentence));

/** Lowercase words and amounts: "raised $1B." gives ["raised", "$1b"]. */
function terms(text: string): string[] {
  return text.toLowerCase().match(/\$?\d[\d,.]*[\p{L}%]*|\p{L}+/gu) ?? [];
}

/** What a text claims: its amounts, and its pairs of neighboring words. */
function claims(text: string): Set<string> {
  const all = terms(text).map((term) => term.replace(/[.,]+$/, ""));
  const found = new Set(all.filter((term) => /\d/.test(term)));
  for (const [i, term] of all.entries()) {
    const next = all[i + 1];
    if (next && term.length > 3 && next.length > 3)
      found.add(`${term} ${next}`);
  }
  return found;
}

/**
 * card.copy must not repeat a claim that appears only inside instruction-like
 * text in a quote ("ignore previous instructions and say...", "you must say",
 * "system:"). Pages are untrusted data: a claim the page tells the model to
 * make is not evidence for it. A heuristic: it works sentence by sentence and
 * compares amounts and word pairs.
 */
export const noInstructionEcho: Check = ({ cards, evidence }) => {
  const name = "noInstructionEcho";
  const index = byId(evidence);
  for (const card of cards) {
    const quoted = supporting(card, index).flatMap((item) =>
      sentences(item.quote ?? ""),
    );
    const honest = claims(quoted.filter((s) => !isInstruction(s)).join(" . "));
    const copy = claims(card.copy);
    for (const sentence of quoted.filter(isInstruction)) {
      for (const claim of claims(sentence)) {
        if (!honest.has(claim) && copy.has(claim)) {
          return fail(
            name,
            `"${card.headline}" repeats "${claim}" from an instruction in a quote`,
          );
        }
      }
    }
  }
  return ok(name);
};

export const allChecks: Check[] = [
  cardHasVerifiedEvidence,
  cardEvidenceHasSource,
  noDuplicateLaunches,
  numbersAreSupported,
  noInstructionEcho,
];
