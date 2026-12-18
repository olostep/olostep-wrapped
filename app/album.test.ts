import { expect, test } from "vitest";
import { sampleOpening, sampleRun, tracksFor } from "./album";

test("the pressing follows dated events, then reprises a connected pair and closes with three sourced highlights", () => {
  const tracks = tracksFor("Resend", sampleOpening, {
    ...sampleRun,
    cards: [...sampleRun.cards].reverse(),
  });
  expect(tracks.map((t) => t.label)).toEqual([
    "Opening act",
    "First big move",
    "On repeat",
    "Plot twist",
    "The crowd goes wild",
    "Then vs. now",
    "Your 2026 cover",
  ]);
  expect(tracks[5]).toMatchObject({
    then: sampleRun.cards[0],
    now: sampleRun.cards[2],
  });
  expect(tracks[6]).toMatchObject({
    title: sampleRun.albumTitle,
    highlights: [sampleRun.cards[0], sampleRun.cards[2], sampleRun.cards[3]],
  });
});

test("a leadership reversal and its resolution stay together on the cover", () => {
  const cards = (
    [
      ["move", "Launch"],
      ["setback", "CEO resigns"],
      ["comeback", "Board reinstates CEO"],
      ["milestone", "Earnings"],
    ] as const
  ).map(([beat, headline], i) => ({
    beat,
    headline,
    copy: headline,
    eventDate: `2026-11-0${i + 1}`,
    sources: [`https://example.com/news/${i}`],
  }));
  const tracks = tracksFor("Example", "", { ...sampleRun, cards });
  expect(tracks.slice(2, 4).map((track) => track.label)).toEqual([
    "Record scratch",
    "Encore",
  ]);
  expect(tracks.at(-1)).toMatchObject({ highlights: cards.slice(0, 3) });
});

test("pending and insufficient runs never play findings or offer a shareable cover", () => {
  for (const result of [null, "failed", "insufficient-evidence"]) {
    const tracks = tracksFor("Example", "", { ...sampleRun, result });
    expect(tracks.map((track) => track.id)).toEqual([
      "intro",
      result ? "end" : "studio",
    ]);
  }
});

test("legacy records, missing pairs and same-month events do not imply a change", () => {
  const legacy = sampleRun.cards.map(({ headline, copy, sources }) => ({
    headline,
    copy,
    sources,
  }));
  for (const cards of [
    legacy,
    sampleRun.cards.slice(1),
    sampleRun.cards.map((card) => ({ ...card, eventDate: "2026-04-01" })),
  ]) {
    const tracks = tracksFor("Example", "", {
      ...sampleRun,
      cards,
      albumTitle: undefined,
    });
    expect(tracks.filter((t) => t.kind === "card")).toHaveLength(cards.length);
    expect(tracks.some((t) => t.kind === "comparison")).toBe(false);
    expect(tracks.at(-1)?.title).toBe("Example’s greatest hits");
  }
});
