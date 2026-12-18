"use client";

// Turns a company's branding into a record: sleeve and vinyl colours, page
// highlights that stay readable on the dark studio, the logo as a stencil, and
// small liner details (the vinyl colour's name, the key and tempo of the record).
import { type CSSProperties, useEffect, useState } from "react";

import type { Brand } from "../lib/brand";

export type { Brand };

export type BrandTheme = {
  brand: Brand;
  mono: boolean;
  sleeve: string;
  ink: string;
  accent: string;
  vinyl: string;
  bg: string;
  acid: string;
  tomato: string;
  sun: string;
  cream: string;
  /** Same-origin URLs, safe for canvas and CSS masks. */
  logo: string | null;
  icon: string | null;
  image: string | null;
  /** The logo has a transparent background, so it can be cut as a stencil. */
  stencil: boolean;
  /** How the icon can be drawn big: as a stencil, on a card, or not at all (too small). */
  iconArt: "stencil" | "card" | null;
  vinylName: string;
  key: string;
  bpm: number;
};

type HSL = { h: number; s: number; l: number };

function toRgb(color: string) {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
}

function toHex([r, g, b]: readonly number[]) {
  return (
    "#" +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v ?? 0)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

function hsl(color: string): HSL {
  const [r, g, b] = toRgb(color).map((v) => v / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s, l };
}

function fromHsl({ h, s, l }: HSL) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return toHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

function luminance(color: string) {
  const [r, g, b] = toRgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Lightens a colour until it reads on the (dark) background. */
function readableOn(color: string, bg: string, min: number) {
  const c = hsl(color);
  let out = color;
  for (let l = c.l; contrast(out, bg) < min && l < 0.97; l += 0.03)
    out = fromHsl({ ...c, s: Math.min(c.s, 0.95), l });
  return out;
}

function vivid(color: string) {
  const { s, l } = hsl(color);
  return s > 0.35 && l > 0.16 && l < 0.84;
}

function hueGap(a: string, b: string) {
  const d = Math.abs(hsl(a).h - hsl(b).h);
  return Math.min(d, 360 - d);
}

function hash(value: string) {
  let h = 7;
  for (const char of value) h = (h * 31 + char.charCodeAt(0)) >>> 0;
  return h;
}

/* ---------- Sampling the icon ---------- */

export function proxied(url: string | null) {
  if (!url) return null;
  return url.startsWith("data:")
    ? url
    : `/api/brand/image?u=${encodeURIComponent(url)}`;
}

type Sample = {
  colors: string[];
  transparent: boolean;
  ok: boolean;
  size: number;
};

// Longer than the server's 5 s image timeout, so a slow logo isn't dropped.
function sample(src: string | null, ms = 8000): Promise<Sample> {
  const empty = { colors: [], transparent: true, ok: false, size: 0 };
  if (!src) return Promise.resolve(empty);
  return new Promise((resolve) => {
    const img = new window.Image();
    const timer = setTimeout(() => resolve(empty), ms);
    img.onerror = () => {
      clearTimeout(timer);
      resolve(empty);
    };
    img.onload = () => {
      clearTimeout(timer);
      try {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx || !img.naturalWidth) return resolve(empty);
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        const corner = [0, size - 1, size * (size - 1), size * size - 1]
          .map((i) => data[i * 4 + 3] ?? 0)
          .reduce((a, b) => a + b, 0);
        const buckets = new Map<number, [number, number, number, number]>();
        let opaque = 0;
        for (let i = 0; i < data.length; i += 4) {
          if ((data[i + 3] ?? 0) < 180) continue;
          opaque++;
          const r = data[i] ?? 0;
          const g = data[i + 1] ?? 0;
          const b = data[i + 2] ?? 0;
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          const bucket = buckets.get(key) ?? [0, 0, 0, 0];
          bucket[0] += r;
          bucket[1] += g;
          bucket[2] += b;
          bucket[3]++;
          buckets.set(key, bucket);
        }
        const colors = [...buckets.values()]
          .filter((b) => b[3] / Math.max(1, opaque) > 0.04)
          .map((b) => ({
            color: toHex([b[0] / b[3], b[1] / b[3], b[2] / b[3]]),
            count: b[3],
          }))
          .filter((c) => vivid(c.color))
          .sort((a, b) => b.count - a.count)
          .map((c) => c.color);
        resolve({
          colors,
          transparent: corner < 4 * 60,
          ok: true,
          size: img.naturalWidth,
        });
      } catch {
        resolve(empty);
      }
    };
    img.src = src;
  });
}

function iconArt(icon: Sample): BrandTheme["iconArt"] {
  if (!icon.ok || icon.size < 96) return null;
  return icon.transparent ? "stencil" : "card";
}

/* ---------- Naming ---------- */

const HUES: [number, string][] = [
  [12, "Cherry"],
  [30, "Tangerine"],
  [48, "Amber"],
  [64, "Lemon"],
  [90, "Lime"],
  [150, "Emerald"],
  [175, "Mint"],
  [195, "Teal"],
  [215, "Cyan"],
  [240, "Cobalt"],
  [262, "Ultramarine"],
  [285, "Violet"],
  [310, "Grape"],
  [335, "Magenta"],
  [350, "Fuchsia"],
  [361, "Cherry"],
];
const NOTES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

function nameFor(color: string, mono: boolean, dark: boolean) {
  if (mono) return dark ? "Classic black" : "White label";
  const { h, s, l } = hsl(color);
  const hue = HUES.find(([max]) => h < max)?.[1] ?? "Cherry";
  const mood =
    l < 0.3 ? "Midnight " : l > 0.72 ? "Pastel " : s > 0.8 ? "Electric " : "";
  return `${mood}${hue}`;
}

/* ---------- The theme ---------- */

export function themeFor(brand: Brand, icon: Sample, logo: Sample): BrandTheme {
  const theme = brand.theme && vivid(brand.theme) ? brand.theme : null;
  // The icon is the brand's own mark, so its colour wins; then the site's
  // declared theme colour; CSS colours only when they agree with nothing else.
  const primary =
    icon.colors[0] ??
    theme ??
    logo.colors[0] ??
    (icon.ok ? null : (brand.colors[0] ?? null));
  const mono = !primary;
  const darkSite = brand.theme ? luminance(brand.theme) < 0.2 : true;
  const h = hash(brand.domain);
  // Only offer the play button and sleeve marks the browser could load.
  const marks = {
    logo: logo.ok ? proxied(brand.logo) : null,
    icon: icon.ok ? proxied(brand.icon) : null,
  };

  if (mono) {
    const sleeve = darkSite ? "#111110" : "#f1efe9";
    return {
      brand,
      mono,
      sleeve,
      ink: darkSite ? "#f1efe9" : "#111110",
      accent: "#8d8a83",
      vinyl: "#141312",
      bg: "#0b0b0a",
      acid: "#f4f2ec",
      tomato: "#b9b5ac",
      sun: "#ffffff",
      cream: "#efede7",
      ...marks,
      image: brand.image ? proxied(brand.image) : null,
      stencil: logo.transparent,
      iconArt: iconArt(icon),
      vinylName: nameFor(sleeve, true, darkSite),
      key: `${NOTES[h % 12]} minor`,
      bpm: 92 + (h % 30),
    };
  }

  const p = hsl(primary);
  const secondary =
    // Only the brand's own marks: site CSS is full of sale badges and alerts.
    [...icon.colors.slice(1), ...logo.colors].find(
      (c) => hueGap(c, primary) > 35,
    ) ?? null;
  const bg = fromHsl({ h: p.h, s: Math.min(p.s, 0.4), l: 0.055 });
  const ink = luminance(primary) > 0.4 ? "#121110" : "#f6f1e7";
  const accent =
    secondary && contrast(secondary, primary) > 1.6
      ? secondary
      : fromHsl({ ...p, l: p.l > 0.5 ? p.l - 0.32 : Math.min(0.9, p.l + 0.3) });
  const acid = readableOn(primary, bg, 6);
  const tomato = readableOn(
    secondary ?? fromHsl({ ...p, h: (p.h + 24) % 360, l: 0.62 }),
    bg,
    5,
  );
  return {
    brand,
    mono,
    sleeve: primary,
    ink,
    accent,
    vinyl: fromHsl({ h: p.h, s: Math.min(1, p.s * 0.9), l: 0.2 }),
    bg,
    acid,
    tomato,
    sun: readableOn(fromHsl({ ...p, h: (p.h + 340) % 360 }), bg, 7),
    cream: fromHsl({ h: p.h, s: 0.3, l: 0.93 }),
    ...marks,
    image: brand.image ? proxied(brand.image) : null,
    stencil: logo.transparent,
    iconArt: iconArt(icon),
    vinylName: nameFor(primary, false, true),
    key: `${NOTES[Math.round(p.h / 30) % 12]} ${p.l < 0.45 ? "minor" : "major"}`,
    bpm: 92 + (h % 30),
  };
}

/** CSS variables that re-skin the whole experiment. */
export function themeStyle(theme: BrandTheme | null): CSSProperties {
  if (!theme) return {};
  return {
    "--color-wax": theme.bg,
    "--color-cream": theme.cream,
    "--color-acid": theme.acid,
    "--color-tomato": theme.tomato,
    "--color-sun": theme.sun,
    "--gh-vinyl": theme.vinyl,
  } as CSSProperties;
}

const cache = new Map<string, Promise<BrandTheme | null>>();

export function loadTheme(domain: string) {
  let pending = cache.get(domain);
  if (!pending) {
    pending = (async () => {
      const url = `/api/brand?domain=${encodeURIComponent(domain)}`;
      // Bounded: the play button waits for this.
      const get = () => fetch(url, { signal: AbortSignal.timeout(20_000) });
      let res = await get().catch(() => null);
      if (!res?.ok) res = await get(); // one retry
      if (!res.ok) return null;
      const brand = (await res.json()) as Brand;
      const [icon, logo] = await Promise.all([
        sample(proxied(brand.icon)),
        sample(proxied(brand.logo)),
      ]);
      // A theme built without its images isn't kept: the next lookup retries.
      if ((brand.icon && !icon.ok) || (brand.logo && !logo.ok))
        cache.delete(domain);
      const theme = themeFor(brand, icon, logo);
      // The cover art is part of the rebrand too: wait until it has loaded or failed.
      if (theme.image) await sample(theme.image);
      return theme;
    })().catch(() => null);
    cache.set(domain, pending);
    pending.then((t) => !t && cache.delete(domain)).catch(() => undefined);
  }
  return pending;
}

/** The theme for a domain once it's known; stays on the last one while the next loads. */
export function useBrandTheme(domain: string | null) {
  const [state, setState] = useState<{
    domain: string;
    theme: BrandTheme | null;
  } | null>(null);
  useEffect(() => {
    if (!domain) return;
    let live = true;
    void loadTheme(domain).then((theme) => {
      if (live) setState({ domain, theme });
    });
    return () => {
      live = false;
    };
  }, [domain]);
  const ready = state?.domain === domain;
  return {
    theme: domain ? (state?.theme ?? null) : null,
    loading: Boolean(domain) && !ready,
    ready,
  };
}
