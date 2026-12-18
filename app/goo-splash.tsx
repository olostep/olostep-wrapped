"use client";

// Wrapped's submit moment: drops of blue ooze out of the button, swirl to the
// centre and melt into one sheet that carries the domain, then fling apart and
// leave a blank canvas with only "Back". Styles: the `goo-` block in app/globals.css.
import { type CSSProperties, useState } from "react";

// Per blob: start angle, orbit radius at full swirl, size, delay.
const BLOBS = [
  [0, 20, 1, 0],
  [40, 26, 0.7, 60],
  [85, 16, 1.2, 30],
  [130, 24, 0.8, 120],
  [175, 18, 1.1, 90],
  [220, 28, 0.6, 180],
  [265, 15, 1, 150],
  [310, 22, 0.9, 210],
  [350, 12, 1.3, 240],
] as const;

function Layer({ tone }: { tone: "light" | "brand" }) {
  return (
    <div className={`goo-layer goo-${tone}`}>
      {BLOBS.map(([a, r, z, d]) => (
        <div
          key={a}
          className="goo-blob"
          style={
            {
              "--a": `${a}deg`,
              "--r": `${r}vmax`,
              "--z": z,
              "--d": `${d + (tone === "light" ? 0 : 140)}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function GooSplash({
  domain,
  origin,
  onBack,
}: {
  domain: string;
  origin: { x: number; y: number };
  onBack: () => void;
}) {
  const [landed, setLanded] = useState(false);
  if (landed) {
    return (
      <div className="goo-canvas">
        <button
          type="button"
          onClick={onBack}
          className="goo-back font-display"
        >
          Back
        </button>
      </div>
    );
  }
  return (
    <div
      aria-hidden
      className="goo"
      style={
        { "--ox": `${origin.x}px`, "--oy": `${origin.y}px` } as CSSProperties
      }
      onAnimationEnd={(event) => {
        if (event.animationName === "goo-life") setLanded(true);
      }}
    >
      <svg width="0" height="0" className="absolute">
        <filter id="goo-filter">
          <feGaussianBlur in="SourceGraphic" stdDeviation="16" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" />
        </filter>
      </svg>
      <div className="goo-white" />
      <Layer tone="light" />
      <Layer tone="brand" />
      <p className="goo-title font-display">
        {domain}
        <span>2026, wrapped.</span>
      </p>
    </div>
  );
}
