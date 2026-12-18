import { expect, test } from "vitest";
import { ground } from "./research";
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
    retrievedAt: job.deadline,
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
