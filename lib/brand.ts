// Fast company branding from the homepage alone: name, tagline, theme colour,
// the colours its CSS uses most, its logo, a square icon and the share image.
// One plain fetch (Olostep only when the site refuses it), a few small follow-ups,
// short timeouts, cached for a day per domain.
import "server-only";
import { Resolver } from "node:dns/promises";
import { isIP } from "node:net";
import { cacheLife } from "next/cache";

import { isPublicDomain } from "./domain";
import { scrapeHtml } from "./olostep";

export type Brand = {
  domain: string;
  name: string;
  tagline: string;
  /** <meta name="theme-color"> or the manifest's, when the site sets one. */
  theme: string | null;
  /** Saturated colours the homepage's CSS uses most, most used first. */
  colors: string[];
  /** Header logo: an https URL, or an inline SVG as a data: URL. */
  logo: string | null;
  /** Square mark: apple-touch-icon, manifest icon, favicon. */
  icon: string | null;
  /** og:image, the site's share card. */
  image: string | null;
};

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// Brand lookups run on every typed domain, so cap how many fetch at once.
const MAX_CONCURRENT = 64;
let active = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT)
    await new Promise<void>((resolve) => waiting.push(resolve));
  else active++;
  try {
    return await fn();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

const resolver = new Resolver({ timeout: 1000, tries: 2 });

function privateV4(ip: string) {
  const [a = 0, b = 0] = ip.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

/** Only public hosts: no IP literals, no names that resolve to private ranges. */
export async function isPublicUrl(raw: string) {
  if (!URL.canParse(raw)) return false;
  const url = new URL(raw);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password)
    return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  if (isIP(host) || !isPublicDomain(host)) return false;
  try {
    const ips = await resolver.resolve4(host);
    return ips.length > 0 && !ips.some(privateV4);
  } catch {
    return false;
  }
}

/** GET with a timeout and a size cap; follows redirects only to public hosts. */
export async function fetchPublic(
  url: string,
  ms: number,
  accept: string,
  maxBytes: number,
): Promise<{ url: string; type: string; body: Uint8Array } | null> {
  let current = url;
  const signal = AbortSignal.timeout(ms);
  for (let hop = 0; hop < 4; hop++) {
    if (!(await isPublicUrl(current))) return null;
    const response = await fetch(current, {
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": UA,
        Accept: accept,
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      current = new URL(location, current).href;
      continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return null;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        break;
      }
    }
    const body = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      body.set(chunk.subarray(0, Math.max(0, size - at)), at);
      at += chunk.length;
    }
    return {
      url: current,
      type: response.headers.get("content-type") ?? "",
      body: body.subarray(0, Math.min(size, maxBytes)),
    };
  }
  return null;
}

async function text(url: string, ms: number, accept: string, max: number) {
  try {
    const page = await fetchPublic(url, ms, accept, max);
    return page && { url: page.url, text: new TextDecoder().decode(page.body) };
  } catch {
    return null;
  }
}

/* ---------- Parsing ---------- */

function attrs(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(
    /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g,
  )) {
    out[(m[1] ?? "").toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return out;
}

function decode(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) =>
      String.fromCodePoint(parseInt(h, 16)),
    )
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();
}

function absolute(href: string | undefined, base: string) {
  if (!href) return null;
  try {
    const url = new URL(href.trim(), base);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function hex(r: number, g: number, b: number) {
  return (
    "#" +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

export function parseColor(value: string): string | null {
  const v = value.trim().toLowerCase();
  let m = /^#([0-9a-f]{3,4})$/.exec(v);
  if (m) {
    const [r = "0", g = "0", b = "0"] = (m[1] ?? "").split("");
    return hex(parseInt(r + r, 16), parseInt(g + g, 16), parseInt(b + b, 16));
  }
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(v);
  if (m) return "#" + (m[1] ?? "");
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
  if (m) return hex(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

function hsl(color: string) {
  const n = parseInt(color.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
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

/** Saturated, not near-white or near-black: a colour that can carry a brand. */
function vivid(color: string) {
  const { s, l } = hsl(color);
  return s > 0.35 && l > 0.18 && l < 0.82;
}

/** Most used vivid colours in some CSS, near-duplicates merged. */
function rankColors(css: string) {
  const counts = new Map<string, number>();
  for (const m of css.matchAll(
    /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*\d+[\s,]+\d+[\s,]+\d+[^)]*\)/g,
  )) {
    const color = parseColor(m[0]);
    if (color && vivid(color)) counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const kept: string[] = [];
  for (const [color] of ranked) {
    const a = hsl(color);
    const near = kept.some((k) => {
      const b = hsl(k);
      const dh = Math.min(Math.abs(a.h - b.h), 360 - Math.abs(a.h - b.h));
      return dh < 14 && Math.abs(a.l - b.l) < 0.15;
    });
    if (!near) kept.push(color);
    if (kept.length >= 5) break;
  }
  return kept;
}

function pickName(meta: Record<string, string>, title: string, domain: string) {
  const stem = domain.split(".")[0] ?? domain;
  const named =
    meta["og:site_name"] ||
    meta["application-name"] ||
    meta["apple-mobile-web-app-title"];
  if (named && named.length <= 32) return named;
  const parts = title
    .split(/\s+[|\-–—·:•]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const squash = (p: string) => p.toLowerCase().replace(/[^a-z0-9]/g, "");
  const match = parts.find((p) => squash(p).includes(stem.replace(/-/g, "")));
  if (match && match.length <= 32) return match;
  const short = parts.find((p) => p.split(/\s+/).length <= 3);
  if (short && short.length <= 24) return short;
  return stem.charAt(0).toUpperCase() + stem.slice(1);
}

function svgDataUrl(svg: string) {
  let out = svg;
  if (!/xmlns=/.test(out))
    out = out.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  // No scripts or handlers survive, even though <img> and masks never run them.
  out = out
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "");
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(out);
}

/** The header logo: an <img> or inline <svg> marked "logo", or the home link's first image. */
function findLogo(html: string, base: string, domain: string) {
  const header = html.slice(0, 250_000);
  const starts: number[] = [];
  for (const m of header.matchAll(
    /<(?:a|div|span|img|svg|figure|picture)\b[^>]*(?:class|id|alt|aria-label|title|src|data-testid)\s*=\s*["'][^"']*logo[^"']*["'][^>]*>/gi,
  ))
    starts.push(m.index);
  const home = new RegExp(
    `<a\\b[^>]*href\\s*=\\s*["'](?:/|https?://(?:www\\.)?${domain.replace(/\./g, "\\.")}/?)["'][^>]*>`,
    "i",
  ).exec(header);
  if (home) starts.push(home.index);
  for (const at of starts.slice(0, 6)) {
    const window = header.slice(at, at + 4000);
    const img = /<img\b[^>]*>/i.exec(window);
    const svg = /<svg\b[\s\S]*?<\/svg>/i.exec(window);
    const first =
      img && svg ? (img.index < svg.index ? img : svg) : (img ?? svg);
    if (!first) continue;
    if (first[0].toLowerCase().startsWith("<svg")) {
      // Skip tiny icons (menus, chevrons): a logo has some drawing in it.
      if (first[0].length > 300 && first[0].length < 40_000)
        return svgDataUrl(first[0]);
      continue;
    }
    const a = attrs(first[0]);
    const src =
      a.src && !a.src.startsWith("data:")
        ? a.src
        : (a["data-src"] ?? a.srcset?.split(/\s+/)[0]);
    const url = absolute(src, base);
    if (url) return url;
  }
  return null;
}

type Icon = { href: string; size: number };

function iconSize(sizes: string | undefined, href: string) {
  if (/\.svg(\?|$)/i.test(href)) return 512;
  const m = /(\d+)x\d+/.exec(sizes ?? "");
  return m ? Number(m[1]) : 32;
}

async function readManifest(href: string | null) {
  if (!href) return null;
  const page = await text(href, 1500, "application/json", 200_000);
  if (!page) return null;
  try {
    const json = JSON.parse(page.text) as {
      theme_color?: string;
      background_color?: string;
      icons?: { src?: string; sizes?: string; purpose?: string }[];
    };
    return { json, base: page.url };
  } catch {
    return null;
  }
}

async function stylesheetColors(html: string, base: string) {
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((m) => m[1] ?? "")
    .join("\n");
  const styleAttrs = [...html.matchAll(/style\s*=\s*"([^"]*)"/gi)]
    .map((m) => m[1] ?? "")
    .join("\n");
  const sheets = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((m) => attrs(m[0]))
    .filter((a) => (a.rel ?? "").toLowerCase().includes("stylesheet"))
    .map((a) => absolute(a.href, base))
    .filter((u): u is string => !!u)
    .slice(0, 3);
  const fetched = await Promise.all(
    sheets.map((u) => text(u, 1800, "text/css", 600_000)),
  );
  return rankColors(
    [inline, styleAttrs, ...fetched.map((f) => f?.text ?? "")].join("\n"),
  );
}

async function homepage(domain: string) {
  const plain = await text(
    `https://${domain}/`,
    3500,
    "text/html,application/xhtml+xml",
    1_500_000,
  );
  if (
    plain &&
    /<head|<meta|<title/i.test(plain.text) &&
    plain.text.length > 800
  )
    return plain;
  // Blocked or a bot wall: let Olostep render it.
  try {
    const html = await scrapeHtml(
      `https://${domain}/`,
      AbortSignal.timeout(9000),
    );
    return { url: `https://${domain}/`, text: html };
  } catch {
    return plain;
  }
}

async function lookup(domain: string): Promise<Brand> {
  const stem = domain.split(".")[0] ?? domain;
  const fallback: Brand = {
    domain,
    name: stem.charAt(0).toUpperCase() + stem.slice(1),
    tagline: "",
    theme: null,
    colors: [],
    logo: null,
    icon: `https://www.google.com/s2/favicons?domain=${domain}&sz=256`,
    image: null,
  };
  const page = await homepage(domain);
  if (!page) return fallback;
  const html = page.text;
  const base = page.url;
  const head = html.slice(0, Math.max(html.search(/<\/head>/i), 60_000));

  const meta: Record<string, string> = {};
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase();
    if (key && a.content && !(key in meta)) meta[key] = a.content;
  }
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0]));
  const title = decode(
    /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "",
  );

  const icons: Icon[] = [];
  let manifestHref: string | null = null;
  for (const a of links) {
    const rel = (a.rel ?? "").toLowerCase();
    const href = absolute(a.href, base);
    if (!href) continue;
    if (rel === "manifest") manifestHref = href;
    else if (rel.includes("apple-touch-icon"))
      icons.push({ href, size: Math.max(180, iconSize(a.sizes, href)) });
    else if (rel.includes("icon") && !rel.includes("mask"))
      icons.push({ href, size: iconSize(a.sizes, href) });
  }

  const [manifest, colors] = await Promise.all([
    readManifest(manifestHref),
    stylesheetColors(html, base),
  ]);
  for (const icon of manifest?.json.icons ?? []) {
    const href = absolute(icon.src, manifest?.base ?? base);
    if (href && !icon.purpose?.includes("monochrome"))
      icons.push({ href, size: iconSize(icon.sizes, href) });
  }
  icons.sort((a, b) => b.size - a.size);

  const theme =
    [
      meta["theme-color"],
      meta["msapplication-tilecolor"],
      manifest?.json.theme_color,
      manifest?.json.background_color,
    ]
      .map((c) => (c ? parseColor(c) : null))
      .find((c) => c !== null) ?? null;

  return {
    domain,
    name: pickName(meta, title, domain),
    tagline: (meta["og:description"] || meta.description || "").slice(0, 200),
    theme,
    colors,
    logo: findLogo(html, base, domain),
    icon: icons[0]?.href ?? absolute("/favicon.ico", base) ?? fallback.icon,
    image: absolute(meta["og:image"] || meta["twitter:image"], base),
  };
}

export async function getBrand(domain: string): Promise<Brand> {
  "use cache";
  cacheLife("days");
  return slot(() => lookup(domain));
}
