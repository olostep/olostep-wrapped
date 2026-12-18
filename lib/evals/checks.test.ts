import { expect, test, vi } from "vitest";
import {
  CardSchema,
  EvidenceSchema,
  JobSchema,
  TaskSchema,
} from "../contracts";
import {
  allChecks,
  cardEvidenceHasSource,
  cardHasVerifiedEvidence,
  noDuplicateLaunches,
  numbersAreSupported,
  type Check,
} from "./checks";
import { eventOutsideYear } from "./fixtures/event-outside-year";
import {
  firstSlice,
  launchCard,
  launchEvidence,
  type Fixture,
} from "./fixtures/first-slice";
import { fivePostsOneLaunch } from "./fixtures/five-posts-one-launch";
import { unsupportedNumber } from "./fixtures/unsupported-number";
import { unverifiedEvidence } from "./fixtures/unverified-evidence";
import { yearInCopy } from "./fixtures/year-in-copy";
import { runJobChecks } from "./run";

const scoreJob = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../tracing", () => ({ scoreJob }));

const bad: [string, Check, Fixture][] = [
  ["unverified evidence", cardHasVerifiedEvidence, unverifiedEvidence],
  ["event outside the year", cardEvidenceHasSource, eventOutsideYear],
  ["five posts about one launch", noDuplicateLaunches, fivePostsOneLaunch],
  ["unsupported number", numbersAreSupported, unsupportedNumber],
];

test("fixtures match the shared contracts", () => {
  for (const fixture of [firstSlice, yearInCopy, ...bad.map(([, , f]) => f)]) {
    JobSchema.parse(fixture.job);
    fixture.tasks.forEach((t) => TaskSchema.parse(t));
    fixture.evidence.forEach((e) => EvidenceSchema.parse(e));
    fixture.cards.forEach((c) => CardSchema.parse(c));
  }
});

test("every check passes on the first slice", () => {
  for (const check of allChecks) {
    expect(check(firstSlice)).toMatchObject({ pass: true });
  }
});

test.each(bad)("%s fails its check", (_label, check, fixture) => {
  const result = check(fixture);
  expect(result.pass).toBe(false);
  expect(result.reason).not.toBe("ok");
});

test("one card citing all five posts is not a duplicate", () => {
  const merged = {
    ...fivePostsOneLaunch,
    cards: [
      {
        ...launchCard,
        evidenceIds: fivePostsOneLaunch.evidence.map((e) => e.id),
      },
    ],
  };
  expect(noDuplicateLaunches(merged).pass).toBe(true);
});

test("edge cases", () => {
  const withCards = (cards: Fixture["cards"]) => ({ ...firstSlice, cards });
  const withEvidence = (patch: Partial<typeof launchEvidence>) => ({
    ...firstSlice,
    evidence: [{ ...launchEvidence, ...patch }],
  });

  expect(
    cardHasVerifiedEvidence(withCards([{ ...launchCard, evidenceIds: [] }]))
      .pass,
  ).toBe(false);
  expect(
    cardHasVerifiedEvidence(
      withCards([{ ...launchCard, evidenceIds: ["ev_gone"] }]),
    ).pass,
  ).toBe(false);
  expect(
    cardEvidenceHasSource(
      withEvidence({ sourceUrl: "ftp://acme.example/changelog.txt" }),
    ).pass,
  ).toBe(false);
  // Two cards on the same page, written with and without "www." and a slash.
  expect(
    noDuplicateLaunches({
      ...firstSlice,
      evidence: [
        launchEvidence,
        {
          ...launchEvidence,
          id: "ev_same_page",
          claim: "Batch API is out.",
          sourceUrl: "https://www.acme.example/changelog/batch-api/",
        },
      ],
      cards: [launchCard, { ...launchCard, evidenceIds: ["ev_same_page"] }],
    }).pass,
  ).toBe(false);
  // "1" must not be supported by "10,000".
  expect(
    numbersAreSupported(
      withCards([{ ...launchCard, copy: "You shipped 1 thing." }]),
    ).pass,
  ).toBe(false);
});

test("the job year and event date parts need no quote", () => {
  for (const check of allChecks) {
    expect(check(yearInCopy)).toMatchObject({ pass: true });
  }
  const withCopy = (copy: string) => ({
    ...firstSlice,
    cards: [{ ...launchCard, copy }],
  });
  expect(numbersAreSupported(withCopy("Shipped on 14/03/2026.")).pass).toBe(
    true,
  );
  // Still strict: another year, and a number that is no part of the date.
  expect(numbersAreSupported(withCopy("In 2025 you shipped it.")).pass).toBe(
    false,
  );
  expect(numbersAreSupported(withCopy("You shipped 15 things.")).pass).toBe(
    false,
  );
  // An unverified item's event date supports nothing.
  expect(
    numbersAreSupported({
      ...withCopy("Shipped on the 14th."),
      evidence: [{ ...launchEvidence, verificationStatus: "unverified" }],
    }).pass,
  ).toBe(false);
});

test("runJobChecks scores one boolean per check", async () => {
  const results = await runJobChecks(
    unsupportedNumber.job,
    unsupportedNumber.cards,
    unsupportedNumber.evidence,
  );
  expect(results.map((r) => r.name)).toEqual(allChecks.map((c) => c.name));
  expect(scoreJob).toHaveBeenCalledExactlyOnceWith(unsupportedNumber.job.id, {
    cardHasVerifiedEvidence: true,
    cardEvidenceHasSource: true,
    noDuplicateLaunches: true,
    numbersAreSupported: false,
  });
});
