"use client";

// Experiment "Splash Lab": candidates for the full-screen moment after "Wrap my year".
// Each plays over the page for 3 to 5 s, then hands back. Each lives in app/splashes/ and
// loads on first click, so GSAP and WebGL stay out of the other experiments' bundles.
import dynamic from "next/dynamic";
import {
  type ComponentType,
  type MouseEvent,
  useState,
  useSyncExternalStore,
} from "react";

import { isDomain, normalizeDomain } from "../lib/domain";
import Calm, { type SplashProps } from "./splashes/kit";

type Splash = {
  id: string;
  name: string;
  feel: string;
  tech: string;
  Scene: ComponentType<SplashProps>;
};

const SPLASHES: Splash[] = [
  {
    id: "ink",
    name: "Ink",
    feel: "A drop of brand ink lands where you clicked and blooms through the page in marbled swirls.",
    tech: "WebGL shader · GSAP SplitText",
    Scene: dynamic(() => import("./splashes/ink")),
  },
  {
    id: "swarm",
    name: "Swarm",
    feel: "Thousands of specks burst from your click, circle it like a slow cyclone, then swing into your domain.",
    tech: "WebGL particles · GSAP",
    Scene: dynamic(() => import("./splashes/swarm")),
  },
  {
    id: "silk",
    name: "Silk",
    feel: "A sheet of blue satin is drawn across the screen, its folds rolling under a soft light.",
    tech: "WebGL shader · GSAP SplitText",
    Scene: dynamic(() => import("./splashes/silk")),
  },
  {
    id: "scat",
    name: "Scat",
    feel: "Type only: a giant 2026 drops in on a swing beat, bobs, and glides into the tagline under your domain.",
    tech: "GSAP SplitText",
    Scene: dynamic(() => import("./splashes/scat")),
  },
  {
    id: "mercury",
    name: "Mercury",
    feel: "Glossy drops of blue spill from your click, dance on a swing pulse, then run together and flood the screen.",
    tech: "WebGL metaballs · GSAP SplitText",
    Scene: dynamic(() => import("./splashes/mercury")),
  },
  {
    id: "bloom",
    name: "Bloom",
    feel: "Three soft blobs grow out of the card you pressed and keep changing shape, breathing to a slow groove.",
    tech: "GSAP MorphSVG · SplitText",
    Scene: dynamic(() => import("./splashes/bloom")),
  },
  {
    id: "unfold",
    name: "Unfold",
    feel: "The card you pressed lifts off and opens out to fill the screen, deals the year's chapters, then folds back.",
    tech: "GSAP Flip · SplitText",
    Scene: dynamic(() => import("./splashes/unfold")),
  },
  {
    id: "strings",
    name: "Strings",
    feel: "Rows of fine lines unspool from your click and get plucked; where they cross your domain they thicken into letters.",
    tech: "WebGL shader · GSAP",
    Scene: dynamic(() => import("./splashes/strings")),
  },
  {
    id: "halftone",
    name: "Halftone",
    feel: "A field of dots switches on from your click and swells in ripples until your domain prints itself.",
    tech: "WebGL shader · GSAP",
    Scene: dynamic(() => import("./splashes/halftone")),
  },
  {
    id: "aurora",
    name: "Aurora",
    feel: "A soft light of brand blues rises over the page like dawn; your domain pulls into focus and catches a glint.",
    tech: "WebGL shader · GSAP",
    Scene: dynamic(() => import("./splashes/aurora")),
  },
];

function subscribeToMotion(notify: () => void) {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export default function SplashLab({
  initialDomain,
}: {
  initialDomain: string;
}) {
  const [raw, setRaw] = useState(initialDomain || "olostep.com");
  const [playing, setPlaying] = useState<{
    splash: Splash;
    origin: SplashProps["origin"];
    n: number;
  } | null>(null);
  const reduced = useSyncExternalStore(
    subscribeToMotion,
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const domain = isDomain(normalizeDomain(raw))
    ? normalizeDomain(raw)
    : "yourcompany.com";

  function play(splash: Splash, event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setPlaying((p) => ({
      splash,
      origin: {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        w: box.width,
        h: box.height,
      },
      n: (p?.n ?? 0) + 1,
    }));
  }

  const Scene = reduced ? Calm : playing?.splash.Scene;

  return (
    <main className="page-width min-h-dvh py-12 sm:py-16">
      {playing && Scene && (
        <Scene
          key={playing.n}
          domain={domain}
          origin={playing.origin}
          onDone={() => setPlaying(null)}
        />
      )}
      <h1 className="font-display text-5xl tracking-tight sm:text-6xl">
        Splash Lab
      </h1>
      <p className="mt-3 max-w-xl text-secondary">
        Takes on the moment after “Wrap my year”. Click one to play it full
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
              className="flex h-full w-full cursor-pointer flex-col items-start rounded-2xl border border-black/10 bg-white p-4 text-left transition-colors hover:border-brand hover:bg-[#f5f9ff]"
            >
              <span className="font-mono text-xs text-brand">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="mt-1 font-display text-xl tracking-tight">
                {splash.name}
              </span>
              <span className="mt-2 text-sm text-mute">{splash.feel}</span>
              <span className="mt-auto pt-4 font-mono text-[11px] text-mute">
                {splash.tech}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </main>
  );
}
