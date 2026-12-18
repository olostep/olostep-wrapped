import { expect, test } from "vitest";
import { ground, sharedFindings } from "./research";
import type { State, Work } from "./store";

const job: State = {
  id: "example",
  domain: "example.com",
  company: "Example",
  year: 2026,
  stage: "resolve",
  deadline: "2026-12-01T00:00:00.000Z",
  reports: {},
  remainingCredits: 12,
  result: null,
  cards: [],
};
const task: Work = {
  id: "discovery",
  agent: "discovery",
  question: "screen",
  parentTaskId: null,
};
const quote = "Example launched on May 1, 2026.";
const pages = [
  {
    url: "https://example.com",
    text: quote,
    screenshotRef: null,
    retrievedAt: "2026-12-01T00:00:00.000Z",
  },
];
const finding = {
  source: 0,
  quote,
  claim: "Example launched",
  eventDate: "2026-05-01",
  confidence: 0.9,
  signal: "product" as const,
};
test("ground claims on retrieved pages and count each signal once", () => {
  const { screening, report } = ground(
    job,
    task,
    pages,
    {
      company: job.company,
      exclusion: "",
      leads: [],
      findings: [
        finding,
        finding,
        { ...finding, quote: "invented quote" },
        { ...finding, source: 4 },
        { ...finding, eventDate: "2025-01-01" },
        { ...finding, eventDate: "2026-02-31" },
      ],
    },
    10,
  );
  expect(screening).toEqual({
    signals: ["product"],
    route: "targeted",
    score: 3,
  });
  expect(report.evidence).toHaveLength(2);
  expect(report.evidence[0]?.verificationStatus).toBe("unverified");
});

import { advance } from "./worker";
import { selectCards } from "./editor";
import { input } from "./store";

test("reject nonpublic domain formats and credentials", () => {
  for (const domain of [
    "127.0.0.1",
    "localhost",
    "[::1]",
    "user@example.com",
    "example.com:8080",
  ])
    expect(input.safeParse({ domain }).success).toBe(false);
});
test("distinguish research failure from a completed quiet screen", () => {
  const failed = structuredClone(job);
  advance(failed, task, true);
  expect(failed.result).toBe("failed");
  const quiet = structuredClone(job);
  advance(
    quiet,
    task,
    true,
    ground(
      job,
      task,
      pages,
      { company: job.company, exclusion: "", leads: [], findings: [] },
      0,
    ),
  );
  expect(quiet.result).toBe("insufficient-evidence");
});
test("the final sibling dispatches one follow-up round even past a legacy deadline", () => {
  const state = structuredClone(job);
  state.deadline = "2000-01-01T00:00:00.000Z";
  const result = ground(
    state,
    task,
    pages,
    {
      company: job.company,
      exclusion: "",
      leads: [{ agent: "events", query: "demo day" }],
      findings: [finding, { ...finding, signal: "growth" }],
    },
    20,
  );
  const siblings = advance(state, task, true, result);
  expect(siblings.map((t) => t.agent)).toEqual([
    "product",
    "people",
    "events",
    "media",
    "history",
  ]);
  expect(sharedFindings(state)[0]).toEqual({
    taskId: "discovery",
    claim: finding.claim,
    eventDate: finding.eventDate,
    sourceUrl: pages[0]!.url,
  });
  const peer = ground(
    state,
    siblings[0]!,
    pages,
    {
      company: job.company,
      exclusion: "",
      leads: [{ agent: "people", query: "launch team" }],
      findings: [finding],
    },
    10,
  );
  for (const sibling of siblings.slice(0, -1))
    expect(
      advance(state, sibling, false, sibling.id === "product" ? peer : result),
    ).toEqual([]);
  const next = advance(state, siblings[4]!, true, result);
  expect(next).toHaveLength(2);
  expect(next[0]).toMatchObject({
    parentTaskId: "product",
    agent: "people",
    question: "launch team",
  });
  expect(sharedFindings(state).some((f) => f.taskId === "product")).toBe(true);
  expect(advance(state, next[1]!, false, result)).toEqual([]);
  expect(advance(state, next[0]!, true, result)[0]?.agent).toBe("editor");
});
test("reject hallucinated references, unsupported headline figures and repeated events", () => {
  const { report } = ground(
    job,
    task,
    pages,
    { company: job.company, exclusion: "", leads: [], findings: [finding] },
    5,
  );
  const card = {
    headline: "Launch",
    copy: "You shipped.",
    evidenceIds: ["discovery-0"],
  };
  expect(
    selectCards(job, report.evidence, [
      { ...card, evidenceIds: ["invented"] },
      { ...card, headline: "Raised 999 million" },
      card,
      card,
    ]),
  ).toEqual([{ ...card, jobId: job.id }]);
});

test("follow-ups can overlap history but verification waits for both", () => {
  const state = structuredClone(job);
  const result = ground(
    state,
    task,
    pages,
    {
      company: job.company,
      exclusion: "",
      leads: [{ agent: "events", query: "demo day" }],
      findings: [finding, { ...finding, signal: "growth" }],
    },
    1,
  );
  const siblings = advance(state, task, true, result);
  const [follow] = advance(state, siblings[3]!, false, result, true);
  expect(follow?.agent).toBe("events");
  expect(advance(state, follow!, false, result, true)).toEqual([]);
  expect(advance(state, siblings[4]!, true, result)[0]?.agent).toBe("editor");
});
