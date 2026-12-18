import type { Run } from "./research";

type Song = Run["cards"][number];
const beats = {
  move: "First big move",
  repeat: "On repeat",
  twist: "Plot twist",
  setback: "Record scratch",
  comeback: "Encore",
  impact: "The crowd goes wild",
  milestone: "Milestone",
};

export type Track = { id: string; label: string; title: string } & (
  | { kind: "intro"; body: string }
  | { kind: "studio" }
  | { kind: "card"; card: Song }
  | { kind: "comparison"; then: Song; now: Song }
  | { kind: "outro"; highlights: Song[] }
);

function coverHighlights(cards: Song[]) {
  if (cards.length <= 3) return cards;
  const first = cards[0]!;
  const last = cards[cards.length - 1]!;
  // Keep the reversal and the return together, even if a routine event came later.
  const setback = cards.find((c) => c.beat === "setback");
  if (setback) {
    const comeback = cards
      .slice(cards.indexOf(setback) + 1)
      .find((c) => c.beat === "comeback");
    if (comeback && setback !== first) return [first, setback, comeback];
    if (comeback && comeback !== last) return [first, comeback, last];
  }
  const middle = cards.slice(1, -1);
  const highlight =
    middle.find((c) => c.beat === "setback" || c.beat === "comeback") ??
    middle.find((c) => c.beat === "twist") ??
    middle[0]!;
  return [first, highlight, last];
}

export function tracksFor(
  name: string,
  opening: string,
  run: Run | null,
): Track[] {
  const tracks: Track[] = [
    {
      id: "intro",
      kind: "intro",
      label: "Opening act",
      title: `${name}, 2026`,
      body: opening,
    },
  ];
  if (!run?.result) {
    tracks.push({
      id: "studio",
      kind: "studio",
      label: "Live",
      title: "In the studio",
    });
    return tracks;
  }
  if (run.result !== "complete" || !run.cards.length) {
    tracks.push({
      id: "end",
      kind: "outro",
      label: "Session ended",
      title: "Not enough tape",
      highlights: [],
    });
    return tracks;
  }

  // Only the editor's final selections belong on the record, never live findings.
  const cards = [...run.cards];
  if (cards.every((c) => c.eventDate)) {
    cards.sort((a, b) => a.eventDate!.localeCompare(b.eventDate!));
  }
  cards.forEach((card, i) => {
    tracks.push({
      id: `card-${i}`,
      kind: "card",
      title: card.headline,
      label: beats[card.beat ?? "milestone"],
      card,
    });
  });
  // A pair must be intentional; unrelated early and late headlines aren't a comparison.
  const pair = cards.filter((card) => card.contrast?.trim());
  const [then, now] = pair;
  if (
    pair.length === 2 &&
    then?.eventDate &&
    now?.eventDate &&
    then.eventDate.slice(0, 7) < now.eventDate.slice(0, 7)
  ) {
    tracks.push({
      id: "change",
      kind: "comparison",
      label: "Then vs. now",
      title: "What changed?",
      then,
      now,
    });
  }
  tracks.push({
    id: "cover",
    kind: "outro",
    label: "Your 2026 cover",
    title: run.albumTitle || `${name}’s greatest hits`,
    highlights: coverHighlights(cards),
  });
  return tracks;
}

// A playable, self-contained pressing — never starts a job or touches the brand API.
export const sampleRun: Run = {
  domain: "resend.com",
  company: "Resend",
  stage: "done",
  result: "complete",
  pages: 4,
  sites: 1,
  tasks: [],
  scout: null,
  albumTitle: "The year you built the entire mailroom",
  cards: [
    {
      beat: "move",
      contrast: "You automated when an email goes out.",
      eventDate: "2026-04-13",
      headline: "Email went on autopilot.",
      copy: "You launched Automations. One signup could now set a whole welcome sequence in motion.",
      sources: ["https://resend.com/blog/introducing-automations"],
    },
    {
      beat: "repeat",
      eventDate: "2026-10-22",
      headline: "The inbox got a new kind of user.",
      copy: "You’d made it easier for developers to send email. With Inboxes, you gave AI agents a shared place to receive it, too.",
      sources: ["https://resend.com/blog/announcing-inboxes"],
    },
    {
      beat: "twist",
      contrast: "You built the server that delivers it.",
      eventDate: "2026-10-23",
      headline: "You built your own mail server.",
      copy: "The very next day, because apparently you had some free time, you announced Forge, a mail transfer agent built from scratch.",
      sources: ["https://resend.com/blog/announcing-resend-forge"],
    },
    {
      beat: "impact",
      eventDate: "2026-11-25",
      headline: "Six million users.",
      copy: "The first three million took three years. The next three million took less than six months.",
      sources: ["https://resend.com/blog/6-million-users"],
    },
  ],
};
export const sampleOpening =
  "You started with a simple idea: make sending email easy for developers. Then you kept going.";
