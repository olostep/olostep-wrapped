"use client";

// Experiment "Splash Lab": ten candidates for the full-screen moment after
// "Wrap my year". Each plays over the page for about 3 s, then hands back.
// Pick one, then wire it into the Wrapped submit. Styles: the `sl-` block in
// app/globals.css.
import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  useState,
} from "react";

import { isDomain, normalizeDomain } from "../lib/domain";

type Splash = {
  id: string;
  name: string;
  feel: string;
  render: (domain: string) => ReactNode;
};

const vars = (v: Record<string, string | number>) => v as CSSProperties;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Title({ domain }: { domain: string }) {
  return (
    <p className="sl-title font-display">
      {domain}
      <span>2026, wrapped.</span>
    </p>
  );
}

function Wave({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 200 20" preserveAspectRatio="none">
      <path d="M0 10 Q12.5 0 25 10 T50 10 T75 10 T100 10 T125 10 T150 10 T175 10 T200 10 V20 H0Z" />
    </svg>
  );
}

// 20 thin rays around the centre, in a -100..100 box.
const RAYS = range(20)
  .map((i) => {
    const a = (i / 20) * 2 * Math.PI;
    const p = (t: number) =>
      `${(Math.cos(t) * 100).toFixed(1)} ${(Math.sin(t) * 100).toFixed(1)}`;
    return `M0 0 L${p(a - 0.07)} L${p(a + 0.07)}Z`;
  })
  .join(" ");

const BLUES = ["#1369e6", "#0a2540", "#4d94ff"];

const SPLASHES: Splash[] = [
  {
    id: "iris",
    name: "Iris",
    feel: "A circle opens from the button you pressed, then closes back into it.",
    render: (d) => (
      <>
        <div className="sl-iris" />
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "tide",
    name: "Tide",
    feel: "Waves roll up from the bottom, wash over and keep going.",
    render: (d) => (
      <>
        {["#b9d6ff", "#4d94ff", "#1369e6"].map((c, i) => (
          <div
            key={c}
            className="sl-tide"
            style={vars({ "--c": c, "--d": `${i * 90}ms` })}
          >
            <Wave className="sl-wave-top" />
            <Wave className="sl-wave-bottom" />
          </div>
        ))}
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "ribbons",
    name: "Ribbons",
    feel: "The site's tilted ribbons slide in from both sides and stack up.",
    render: (d) => (
      <>
        {range(7).map((i) => (
          <div
            key={i}
            className="sl-ribbon font-display"
            style={vars({
              "--i": i,
              "--c": BLUES[i % 3] ?? "#1369e6",
              "--from": i % 2 ? "170vw" : "-170vw",
              "--d": `${i * 60}ms`,
            })}
          >
            {"2026 Wrapped • ".repeat(10)}
          </div>
        ))}
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "blinds",
    name: "Blinds",
    feel: "Strips drop in from the middle outwards, then fall away the same way.",
    render: (d) => (
      <>
        {range(10).map((i) => (
          <div
            key={i}
            className="sl-blind"
            style={vars({
              "--i": i,
              "--c": i % 2 ? "#1162d9" : "#1369e6",
              "--d": `${Math.abs(i - 4.5) * 70}ms`,
            })}
          />
        ))}
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "ripples",
    name: "Ripples",
    feel: "Deep blue with rings spreading from the centre, like a drop in still water.",
    render: (d) => (
      <>
        <div className="sl-ripples">
          {range(6).map((i) => (
            <div
              key={i}
              className="sl-ring"
              style={vars({ "--d": `${i * 330}ms` })}
            />
          ))}
        </div>
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "goo",
    name: "Goo",
    feel: "Blue blobs swirl out, melt into each other, then pull back to a point.",
    render: (d) => (
      <>
        <svg width="0" height="0" className="absolute">
          <filter id="sl-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="14" />
            <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" />
          </filter>
        </svg>
        <div className="sl-goo">
          {range(7).map((i) => (
            <div
              key={i}
              className="sl-blob"
              style={vars({ "--a": `${i * 51}deg`, "--d": `${i * 40}ms` })}
            />
          ))}
        </div>
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "vortex",
    name: "Vortex",
    feel: "A spinning disc of brand blues grows to fill the screen, then spins away.",
    render: (d) => (
      <>
        <div className="sl-vortex" />
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "tiles",
    name: "Tiles",
    feel: "A grid of tiles flips in diagonally, corner to corner, and flips out.",
    render: (d) => (
      <>
        <div className="sl-tiles">
          {range(40).map((i) => (
            <div
              key={i}
              className="sl-tile"
              style={vars({
                "--c": (i + Math.floor(i / 8)) % 2 ? "#1a6ff0" : "#1369e6",
                "--d": `${((i % 8) + Math.floor(i / 8)) * 40}ms`,
              })}
            />
          ))}
        </div>
        <Title domain={d} />
      </>
    ),
  },
  {
    id: "odometer",
    name: "Odometer",
    feel: "Blue slides up and the year rolls 2024, 2025, 2026, then the domain lands.",
    render: (d) => (
      <>
        <div className="sl-sheet" />
        <div className="sl-count font-display">
          <div className="sl-count-window">
            <div className="sl-count-reel">
              <span>2024</span>
              <span>2025</span>
              <span>2026</span>
            </div>
          </div>
          <p className="sl-count-domain">{d}, wrapped.</p>
        </div>
      </>
    ),
  },
  {
    id: "starburst",
    name: "Starburst",
    feel: "The site's starburst turns and grows behind the domain, then shrinks away.",
    render: (d) => (
      <>
        <div className="sl-ripples sl-flat" />
        <svg className="sl-star" viewBox="-100 -100 200 200">
          <path d={RAYS} />
        </svg>
        <Title domain={d} />
      </>
    ),
  },
];

function Play({
  splash,
  domain,
  origin,
  onDone,
}: {
  splash: Splash;
  domain: string;
  origin: { x: number; y: number };
  onDone: () => void;
}) {
  return (
    <div
      aria-hidden
      className="sl"
      data-splash={splash.id}
      style={vars({ "--ox": `${origin.x}px`, "--oy": `${origin.y}px` })}
      onAnimationEnd={(event) => {
        if (event.animationName === "sl-life") onDone();
      }}
    >
      {splash.render(domain)}
    </div>
  );
}

export default function SplashLab({
  initialDomain,
}: {
  initialDomain: string;
}) {
  const [raw, setRaw] = useState(initialDomain || "olostep.com");
  const [playing, setPlaying] = useState<{
    splash: Splash;
    origin: { x: number; y: number };
    n: number;
  } | null>(null);
  const domain = isDomain(normalizeDomain(raw))
    ? normalizeDomain(raw)
    : "yourcompany.com";

  function play(splash: Splash, event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setPlaying((p) => ({
      splash,
      origin: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      n: (p?.n ?? 0) + 1,
    }));
  }

  return (
    <main className="page-width min-h-dvh py-12 sm:py-16">
      {playing && (
        <Play
          key={playing.n}
          splash={playing.splash}
          domain={domain}
          origin={playing.origin}
          onDone={() => setPlaying(null)}
        />
      )}
      <h1 className="font-display text-5xl tracking-tight sm:text-6xl">
        Splash Lab
      </h1>
      <p className="mt-3 max-w-xl text-secondary">
        Ten takes on the moment after “Wrap my year”. Click one to play it full
        screen. Pick a winner and it goes into Wrapped.
      </p>
      <label className="mt-8 block max-w-sm">
        <span className="text-sm text-mute">Domain shown in the splash</span>
        <input
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          spellCheck={false}
          autoCapitalize="none"
          className="mt-1 w-full rounded-xl border border-[#cfd3d9] px-4 py-3 outline-none focus:border-brand"
        />
      </label>
      <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {SPLASHES.map((splash, i) => (
          <li key={splash.id}>
            <button
              type="button"
              onClick={(event) => play(splash, event)}
              className="flex h-full w-full flex-col items-start rounded-2xl border border-black/10 bg-white p-4 text-left transition-colors hover:border-brand hover:bg-[#f5f9ff]"
            >
              <span className="font-mono text-xs text-brand">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="mt-1 font-display text-xl tracking-tight">
                {splash.name}
              </span>
              <span className="mt-2 text-sm text-mute">{splash.feel}</span>
              <span className="mt-auto pt-4 text-sm font-medium text-brand">
                Play ▸
              </span>
            </button>
          </li>
        ))}
      </ol>
    </main>
  );
}
