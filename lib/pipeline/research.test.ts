import { expect, test, vi } from "vitest";
import {
  ground,
  sharedFindings,
  research,
  queries,
  relatedLinks,
  pageKey,
} from "./research";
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
  topic: "product-launch" as const,
  urgent: false,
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
test("file each grounded finding on the board by topic, dated as a range", () => {
  const { findings, report } = ground(
    job,
    task,
    pages,
    {
      company: job.company,
      exclusion: "",
      leads: [],
      findings: [
        finding,
        { ...finding, signal: "hiring", topic: "people", urgent: true },
        { ...finding, quote: "invented quote" },
      ],
    },
    0,
  );
  expect(findings).toHaveLength(report.evidence.length);
  expect(findings.map((f) => [f.topic, f.urgent])).toEqual([
    ["product-launch", false],
    ["people", true],
  ]);
  expect(findings[0]).toMatchObject({
    happenedFrom: "2026-05-01",
    happenedTo: "2026-05-01",
    sources: [{ url: "https://example.com", quote }],
  });
  expect(new Set(findings.map((f) => f.fingerprint)).size).toBe(2);
});

import { advance } from "./worker";
import { edit, selectCards } from "./editor";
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
    "ads",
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
      { ...card, contrast: "Grew to 999 customers" },
      card,
      card,
    ]),
  ).toEqual([{ ...card, jobId: job.id }]);
});

test("a documented leadership change qualifies for research and survives a crowded editor shortlist", async () => {
  const quote = "On May 1, 2026, the board announced the CEO's departure.";
  const { report, screening, findings } = ground(
    job,
    task,
    [{ ...pages[0]!, text: quote }],
    {
      company: job.company,
      exclusion: "",
      leads: [],
      findings: [
        {
          ...finding,
          claim: "The CEO stepped down",
          quote,
          signal: "turningPoint",
          topic: "people",
          confidence: 0.85,
        },
        {
          ...finding,
          quote: "An unsupported allegation",
          signal: "turningPoint",
        },
      ],
    },
    5,
  );
  expect(screening).toMatchObject({ route: "targeted", score: 3 });
  expect(findings).toHaveLength(1);
  expect(findings[0]?.topic).toBe("turning-point");
  const state = { ...structuredClone(job), screening };
  expect(queries(state, { ...task, agent: "people" }).join(" ")).toContain(
    "reinstated",
  );
  expect(queries(state, { ...task, agent: "media" }).join(" ")).toContain(
    "investigation",
  );
  const departure = report.evidence[0]!;
  state.reports.discovery = {
    ...report,
    evidence: [
      ...Array.from({ length: 70 }, (_, i) => ({
        ...departure,
        id: `release-${i}`,
        turningPoint: false,
        confidence: 1,
        claim: `Release ${i}`,
        quote: `Version ${i} was released.`,
        sourceUrl: `https://example.com/releases/${i}`,
      })),
      departure,
    ],
  };
  const card = {
    beat: "setback",
    contrast: "",
    headline: "The CEO stepped down",
    copy: "The board announced the departure.",
    evidenceIds: [departure.id],
  };
  const generate = vi.spyOn(model, "generate").mockResolvedValue({
    value: { albumTitle: "", cards: [card] },
    tokens: 10,
  });
  try {
    const output = await edit(state, AbortSignal.timeout(1000));
    expect(generate).toHaveBeenCalledTimes(1);
    const [schema, , input] = generate.mock.calls[0]!;
    const { facts } = input as { facts: { id: string }[] };
    expect(facts).toHaveLength(64);
    expect(facts.map((f) => f.id)).toContain(departure.id);
    expect(schema.safeParse({ albumTitle: "", cards: [card] }).success).toBe(
      true,
    );
    expect(output.cards).toMatchObject([card]);
  } finally {
    generate.mockRestore();
  }
});

test("the editor keeps the story but drops a cover based on a rejected event", async () => {
  const state = structuredClone(job);
  const { report } = ground(
    state,
    task,
    pages,
    { company: job.company, exclusion: "", leads: [], findings: [finding] },
    5,
  );
  const evidence = ["Launch", "Release", "Update"].map((event, i) => ({
    ...report.evidence[0]!,
    id: event,
    claim: event,
    quote: event,
    sourceUrl: "https://example.com/" + event,
    eventDate: `2026-0${i + 1}-01`,
  }));
  state.reports.discovery = { ...report, evidence };
  const cards = evidence.map((e) => ({
    headline: e.claim,
    copy: e.claim,
    beat: "milestone",
    contrast: "",
    evidenceIds: [e.id],
  }));
  const draft = { albumTitle: "The long and winding road", cards };
  const generate = vi
    .spyOn(model, "generate")
    .mockResolvedValue({ value: draft, tokens: 10 });
  try {
    const output = await edit(state, AbortSignal.timeout(1000));
    expect(output.albumTitle).toBe(draft.albumTitle);
    expect(output.cards).toMatchObject(cards);
    generate.mockResolvedValue({
      value: {
        ...draft,
        cards: [...cards, { ...cards[0], evidenceIds: ["unknown"] }],
      },
      tokens: 10,
    });
    const rejected = await edit(state, AbortSignal.timeout(1000));
    expect(rejected.cards).toHaveLength(3);
    expect(rejected.albumTitle).toBeUndefined();
  } finally {
    generate.mockRestore();
  }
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

test("targeted companies get coverage outside the initial signals and named founder searches", () => {
  const state = structuredClone(job);
  const result = ground(
    state,
    task,
    pages,
    { company: job.company, exclusion: "", findings: [finding], leads: [] },
    1,
  );
  result.founders = ["Jordan Example"];
  const work = advance(state, task, true, result);
  expect(work.map((t) => t.agent)).toEqual([
    "product",
    "people",
    "events",
    "media",
    "history",
    "ads",
  ]);
  expect(queries(state, work[0]!)).toHaveLength(8);
  expect(
    queries(state, work[1]!).some((q) => q.includes("Jordan Example")),
  ).toBe(true);
  expect(queries(state, work[2]!)).toHaveLength(5);
});

test("follow only new company article links, ignoring tracking, credentials and other hosts", () => {
  const text =
    "[a](/blog/launch?utm_source=x#start) [b](/blog/launch) [c](https://other.example.com/blog/wrong) [d](/news/old) [e](https://user@example.com/news/private)";
  expect(
    relatedLinks(
      job.domain,
      [{ ...pages[0]!, text }],
      new Set([pageKey("https://example.com/news/old")]),
    ),
  ).toEqual(["https://example.com/blog/launch"]);
});

test("three rounds have unique IDs and queries, then reserve the editor slot", () => {
  const state = structuredClone(job);
  state.remainingCredits = 13;
  const result = ground(
    state,
    task,
    pages,
    { company: job.company, exclusion: "", findings: [finding], leads: [] },
    0,
  );
  let work = advance(state, task, true, result);
  const ids = new Set<string>();
  for (let round = 0; round < 4; round++) {
    const next: Work[] = [];
    for (const [index, t] of work.entries()) {
      const report = structuredClone(result);
      report.report.leads = [
        { agent: "media", query: "same lead" },
        { agent: "product", query: "new " + t.id },
      ];
      next.push(...advance(state, t, index === work.length - 1, report));
    }
    work = next;
    if (round < 3) {
      expect(work).toHaveLength(2);
      for (const t of work) ids.add(t.id);
    }
  }
  expect(ids.size).toBe(6);
  expect(new Set(state.followUps).size).toBe(6);
  expect(work.map((t) => t.agent)).toEqual(["editor"]);
  expect(state.remainingCredits).toBe(1);
});

import * as web from "../olostep";
import * as model from "./model";

test("read distinct pages in batches, preserving source and evidence IDs across partial failures", async () => {
  const product: Work = { ...task, id: "product", agent: "product" };
  let n = 0;
  const search = vi.spyOn(web, "search").mockImplementation(() => {
    const group = n++;
    if (group >= 4) return Promise.reject(new Error("unavailable"));
    return Promise.resolve(
      Array.from({ length: 10 }, (_, i) => ({
        ...pages[0]!,
        url:
          i === 0
            ? "https://example.com/common#" + group
            : "https://example.com/" + group + "/" + i,
      })),
    );
  });
  const extract = vi.spyOn(model, "generate").mockResolvedValue({
    value: {
      company: job.company,
      founders: [],
      exclusion: "",
      findings: [finding],
      leads: [],
    },
    tokens: 10,
  });
  try {
    const { report } = await research(job, product, AbortSignal.timeout(1000));
    expect(search).toHaveBeenCalledTimes(8);
    expect(extract).toHaveBeenCalledTimes(4);
    expect(report.sources).toHaveLength(37);
    expect(report.tokens).toBe(40);
    expect(report.evidence.map((e) => e.id)).toEqual([
      "product-0",
      "product-8",
      "product-16",
      "product-24",
    ]);
    expect(report.evidence.map((e) => e.sourceUrl)).toEqual(
      [0, 10, 20, 30].map((i) => report.sources[i]!.url),
    );
  } finally {
    vi.restoreAllMocks();
  }
});

test("low coverage triggers one quarterly pass, counting distinct URLs across tasks", () => {
  const state: State = {
    ...structuredClone(job),
    stage: "dispatch",
    checkCoverage: true,
    remainingCredits: 12,
  };
  const report = ground(
    state,
    task,
    pages,
    { company: job.company, exclusion: "", findings: [], leads: [] },
    0,
  ).report;
  report.sources = Array.from({ length: 100 }, (_, i) => ({
    url: "https://example.com/" + i,
    screenshotRef: null,
  }));
  state.reports = { product: report, media: report };
  const extra = advance(state, { ...task, agent: "people" }, true);
  expect(extra).toHaveLength(4);
  expect(extra[0]?.extraPages).toBe(34);
  const plan = queries(state, extra[0]!);
  expect(new Set(plan).size).toBe(8);
  expect(plan[7]).toContain("before:2027-01-01");
  expect(advance(state, extra[3]!, true)[0]?.agent).toBe("editor");
  state.stage = "dispatch";
  state.checkCoverage = true;
  state.reports.media = {
    ...report,
    sources: report.sources.map((s) => ({ ...s, url: s.url + "b" })),
  };
  expect(advance(state, { ...task, agent: "events" }, true)[0]?.agent).toBe(
    "editor",
  );
});
