// Fast company branding from the homepage alone: name, tagline, theme colour,
// the colours its CSS uses most, its logo, a square icon and the share image.
// One plain fetch (Olostep only when the site refuses it), a few small follow-ups,
// short timeouts, cached for a day per domain.
import "server-only";
import { createHash } from "node:crypto";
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
  userAgent = UA,
): Promise<{ url: string; type: string; body: Uint8Array } | null> {
  let current = url;
  const signal = AbortSignal.timeout(ms);
  for (let hop = 0; hop < 4; hop++) {
    if (!(await isPublicUrl(current))) return null;
    const response = await fetch(current, {
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": userAgent,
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

// Marketing art, not the brand's own mark (Apple's hero is "Apple logo gift wrapped…").
const PROMO = /hero|promo|banner|campaign|carousel|slide/i;

/** The page's <header> and <nav> blocks: where a site keeps its own logo. */
function chrome(html: string) {
  const out: string[] = [];
  for (const m of html.matchAll(/<(header|nav)\b[\s\S]*?<\/\1>/gi)) {
    out.push(m[0].slice(0, 80_000));
    if (out.length >= 3) break;
  }
  return out;
}

/** Where a logo might start: the home link first, then elements marked "logo". */
function logoStarts(html: string, domain: string) {
  const starts: { at: number; end: number }[] = [];
  const home = new RegExp(
    `<a\\b[^>]*href\\s*=\\s*["'](?:/|https?://(?:www\\.)?${domain.replace(/\./g, "\\.")}/?)["'][^>]*>`,
    "gi",
  );
  for (const m of html.matchAll(home)) {
    const close = html.indexOf("</a>", m.index);
    starts.push({ at: m.index, end: close < 0 ? m.index + 4000 : close });
    if (starts.length >= 2) break;
  }
  for (const m of html.matchAll(
    /<(?:a|div|span|img|svg|figure|picture)\b[^>]*>/gi,
  )) {
    const a = attrs(m[0]);
    const marked = [a.class, a.id, a["aria-label"], a["data-testid"], a.src]
      .concat(a.alt && a.alt.length <= 40 ? [a.alt] : [])
      .some((v) => v && /logo/i.test(v));
    if (!marked || PROMO.test(`${a.class ?? ""} ${a.src ?? ""} ${a.alt ?? ""}`))
      continue;
    const close = m[0].toLowerCase().startsWith("<a")
      ? html.indexOf("</a>", m.index)
      : -1;
    starts.push({
      at: m.index,
      end: close < 0 ? m.index + 2500 : close,
    });
    if (starts.length >= 8) break;
  }
  return starts;
}

/** The first real <img> or inline <svg> in one candidate. */
function logoIn(window: string, base: string) {
  const img = /<img\b[^>]*>/i.exec(window);
  const svg = /<svg\b[\s\S]*?<\/svg>/i.exec(window);
  const first = img && svg ? (img.index < svg.index ? img : svg) : (img ?? svg);
  if (!first) return null;
  if (first[0].toLowerCase().startsWith("<svg"))
    // Skip tiny icons (menus, chevrons): a logo has some drawing in it.
    return first[0].length > 300 && first[0].length < 40_000
      ? svgDataUrl(first[0])
      : null;
  const a = attrs(first[0]);
  const src =
    largest(a.srcset) ??
    (a.src && !a.src.startsWith("data:") ? a.src : a["data-src"]);
  if (!src || PROMO.test(`${src} ${a.alt ?? ""}`)) return null;
  return absolute(src, base);
}

/** The biggest candidate in a srcset ("a.png 1x, a@2x.png 2x" → a@2x.png). */
function largest(srcset: string | undefined) {
  let best: { url: string; n: number } | null = null;
  for (const part of (srcset ?? "").split(/,\s+/)) {
    const [url, size = "1x"] = part.trim().split(/\s+/);
    const n = parseFloat(size) * (size.endsWith("w") ? 1 : 1000);
    if (url && !url.startsWith("data:") && (!best || n > best.n))
      best = { url, n };
  }
  return best?.url ?? null;
}

/** The header logo: in <header>/<nav> first (home link, then "logo"), then anywhere. */
function findLogo(html: string, base: string, domain: string) {
  const page = html.slice(0, 250_000);
  for (const region of [...chrome(page), page])
    for (const { at, end } of logoStarts(region, domain)) {
      const url = logoIn(region.slice(at, Math.min(end, at + 6000)), base);
      if (url) return url;
    }
  return null;
}

/** A nav glyph in a tall box of padding (Apple's 14×44): fine in a header, tiny anywhere else. */
function padded(logo: string) {
  if (!logo.startsWith("data:image/svg")) return false;
  const box = /viewBox\s*=\s*["']([^"']+)["']/i.exec(decodeURIComponent(logo));
  const [, , w = 0, h = 0] = (box?.[1] ?? "").split(/[\s,]+/).map(Number);
  return w > 0 && h / w > 1.6;
}

// The sleeve draws the logo ~550 CSS px wide, so a nav-sized PNG turns to mush.
const SHARP_WIDTH = 600;

/** Pixel width of a PNG, GIF, WebP or JPEG from its first bytes; null when unknown. */
function imageWidth(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const ascii = (at: number, n: number) =>
    String.fromCharCode(...b.subarray(at, at + n));
  if (b.length >= 24 && ascii(1, 3) === "PNG") return v.getUint32(16);
  if (b.length >= 10 && ascii(0, 3) === "GIF") return v.getUint16(6, true);
  if (b.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const kind = ascii(12, 4);
    if (kind === "VP8X") return 1 + (v.getUint32(24, true) & 0xffffff);
    if (kind === "VP8L") return 1 + (v.getUint16(21, true) & 0x3fff);
    if (kind === "VP8 ") return v.getUint16(26, true) & 0x3fff;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8)
    for (let at = 2; at + 9 < b.length;) {
      if (b[at] !== 0xff) return null;
      const marker = b[at + 1] ?? 0;
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      )
        return v.getUint16(at + 7);
      at += 2 + v.getUint16(at + 2);
    }
  return null;
}

/** True when a raster logo is too small to stretch across the sleeve. */
async function lowRes(url: string) {
  if (url.startsWith("data:image/svg") || /\.svg(\?|$)/i.test(url))
    return false;
  try {
    const head = await fetchPublic(url, 2500, "image/*", 65_536);
    if (!head || /svg/i.test(head.type)) return false;
    const width = imageWidth(head.body);
    return width !== null && width < SHARP_WIDTH;
  } catch {
    return false;
  }
}

/**
 * The header logo when it's sharp; else a vector mark (Simple Icons, then the
 * site's own Safari mask-icon SVG); else whatever the header had.
 */
async function pickLogo(
  scraped: string | null,
  maskIcon: string | null,
  domain: string,
  name: string,
) {
  if (scraped && !padded(scraped) && !(await lowRes(scraped))) return scraped;
  const [wiki, simple] = await Promise.all([
    wikiLogo(domain),
    simpleIcon(domain, name),
  ]);
  return wiki ?? simple ?? maskIcon ?? scraped;
}

/* ---------- Wikidata: the company's current logo, as an SVG on Wikimedia Commons ---------- */

// Wikimedia asks API clients to name themselves rather than pose as a browser.
const WIKI_UA = "OlostepWrapped/1.0 (brand logo lookup)";

// Wikimedia rate-limits bursts, so only a few lookups talk to it at once.
// After a refusal (429) or failure, leave it alone for a minute.
let wikiActive = 0;
let wikiPausedUntil = 0;
const wikiWaiting: (() => void)[] = [];

async function wikiJson<T>(params: Record<string, string>): Promise<T | null> {
  if (Date.now() < wikiPausedUntil) return null;
  if (wikiActive >= 4)
    await new Promise<void>((resolve) => wikiWaiting.push(resolve));
  else wikiActive++;
  try {
    const page = await fetchPublic(
      `https://www.wikidata.org/w/api.php?${new URLSearchParams({ ...params, format: "json" })}`,
      3000,
      "application/json",
      300_000,
      WIKI_UA,
    );
    if (!page) throw new Error("wikidata refused");
    return JSON.parse(new TextDecoder().decode(page.body)) as T;
  } catch {
    wikiPausedUntil = Date.now() + 60_000;
    return null;
  } finally {
    const next = wikiWaiting.shift();
    if (next) next();
    else wikiActive--;
  }
}

type Claim = {
  rank: string;
  mainsnak: { datavalue?: { value?: unknown } };
  qualifiers?: Record<string, unknown>;
};

/**
 * The current logo (P154) of the Wikidata item whose official website (P856) is
 * this domain: the preferred one, never one with an end date (a retired logo).
 */
async function wikiLogo(domain: string) {
  const host = bare(domain);
  const sites = ["https://", "http://"]
    .flatMap((p) => ["", "www."].map((w) => `${p}${w}${host}`))
    .flatMap((u) => [`P856=${u}`, `P856=${u}/`])
    .join("|");
  const found = await wikiJson<{ query?: { search?: { title: string }[] } }>({
    action: "query",
    list: "search",
    srsearch: `haswbstatement:${sites}`,
    srlimit: "2",
  });
  for (const { title: id } of found?.query?.search ?? []) {
    const got = await wikiJson<{ claims?: { P154?: Claim[] } }>({
      action: "wbgetclaims",
      entity: id,
      property: "P154",
    });
    const logos = (got?.claims?.P154 ?? []).filter(
      (c) =>
        c.rank !== "deprecated" &&
        !c.qualifiers?.P582 &&
        typeof c.mainsnak.datavalue?.value === "string" &&
        /\.svg$/i.test(c.mainsnak.datavalue.value),
    );
    const best = logos.find((c) => c.rank === "preferred") ?? logos[0];
    const file = best?.mainsnak.datavalue?.value;
    if (typeof file === "string") return commonsUrl(file);
  }
  return null;
}

/** Direct upload.wikimedia.org URL of a Commons file (its path is the name's MD5). */
function commonsUrl(file: string) {
  const name = file.replace(/ /g, "_");
  const md5 = createHash("md5").update(name).digest("hex");
  return `https://upload.wikimedia.org/wikipedia/commons/${md5[0]}/${md5.slice(0, 2)}/${encodeURIComponent(name)}`;
}

/* ---------- Simple Icons: clean SVG marks for ~3,500 well-known brands ---------- */

const SIMPLE_ICONS = "https://cdn.jsdelivr.net/npm/simple-icons@16";
type SimpleIcon = {
  title: string;
  slug: string;
  hex: string;
  source?: string;
  guidelines?: string;
};
let simpleIndex: Promise<SimpleIcon[] | null> | null = null;

function simpleIcons() {
  simpleIndex ??= text(
    `${SIMPLE_ICONS}/data/simple-icons.json`,
    4000,
    "application/json",
    2_000_000,
  )
    .then((page) => (page ? (JSON.parse(page.text) as SimpleIcon[]) : null))
    .catch(() => null)
    .then((list) => {
      if (!list) simpleIndex = null; // try again on the next lookup
      return list;
    });
  return simpleIndex;
}

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
const squash = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\+/g, "plus")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");

/**
 * The brand's mark from Simple Icons, as an inline SVG in its brand colour. Only
 * when its source site is this domain, or its slug and title both match ours, so
 * a small "nova.io" never gets some other Nova's logo.
 */
async function simpleIcon(domain: string, name: string) {
  const list = await simpleIcons();
  if (!list) return null;
  const host = bare(domain);
  const stem = squash(host.split(".")[0] ?? host);
  const hostOf = (u?: string) =>
    u && URL.canParse(u) ? bare(new URL(u).hostname) : "";
  const hit =
    list.find(
      (i) =>
        (hostOf(i.source) === host || hostOf(i.guidelines) === host) &&
        (i.slug === stem || squash(i.title).includes(stem)),
    ) ?? list.find((i) => i.slug === stem && squash(i.title) === squash(name));
  if (!hit) return null;
  const svg = await text(
    `${SIMPLE_ICONS}/icons/${hit.slug}.svg`,
    2500,
    "image/svg+xml",
    100_000,
  );
  if (!svg || !svg.text.trimStart().startsWith("<svg")) return null;
  return svgDataUrl(svg.text.replace(/^<svg/i, `<svg fill="#${hit.hex}"`));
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
  if (!page)
    return { ...fallback, logo: await simpleIcon(domain, fallback.name) };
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
  let maskIcon: string | null = null;
  for (const a of links) {
    const rel = (a.rel ?? "").toLowerCase();
    const href = absolute(a.href, base);
    if (!href) continue;
    if (rel === "manifest") manifestHref = href;
    else if (rel.includes("mask-icon") && /\.svg(\?|$)/i.test(href))
      maskIcon = href;
    else if (rel.includes("apple-touch-icon"))
      icons.push({ href, size: Math.max(180, iconSize(a.sizes, href)) });
    else if (rel.includes("icon") && !rel.includes("mask"))
      icons.push({ href, size: iconSize(a.sizes, href) });
  }

  const name = pickName(meta, title, domain);
  const scraped = findLogo(html, base, domain);
  const [manifest, colors, logo] = await Promise.all([
    readManifest(manifestHref),
    stylesheetColors(html, base),
    pickLogo(scraped, maskIcon, domain, name),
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
    name,
    tagline: (meta["og:description"] || meta.description || "").slice(0, 200),
    theme,
    colors,
    logo,
    icon: icons[0]?.href ?? absolute("/favicon.ico", base) ?? fallback.icon,
    image: absolute(meta["og:image"] || meta["twitter:image"], base),
  };
}

export async function getBrand(domain: string): Promise<Brand> {
  "use cache";
  const brand = await slot(() => lookup(domain));
  // A slow site yields a partial brand: don't keep that one for days.
  if (brand.logo && brand.colors.length) cacheLife("days");
  else cacheLife("minutes");
  return brand;
}
