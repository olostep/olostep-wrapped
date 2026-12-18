"use client";

// Experiment "Greatest Hits": the company's year as a record. The company is the
// artist, 2026 is the album, and what the research finds comes back as tracks.
import {
  type CSSProperties,
  type FormEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Anton, DM_Mono, Schibsted_Grotesk } from "next/font/google";
import Image from "next/image";

import { type DnsResult, isDomain, normalizeDomain } from "../lib/domain";

import { type Run, useResearchRun } from "./research";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
});
const grotesk = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
});
const mono = DM_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-dmmono",
});

// [sleeve, ink on the sleeve, accent]
const PALETTES = [
  ["#ff4f2e", "#f3ead8", "#121110"],
  ["#d7ff3a", "#121110", "#3a5bff"],
  ["#3a5bff", "#f3ead8", "#ff7ad9"],
  ["#ff7ad9", "#121110", "#ffc52e"],
  ["#ffc52e", "#121110", "#ff4f2e"],
] as const;
const PATTERNS = ["sun", "stripes", "dots", "rings"] as const;
type Pattern = (typeof PATTERNS)[number];

function hash(value: string) {
  let h = 7;
  for (const char of value) h = (h * 31 + char.charCodeAt(0)) >>> 0;
  return h;
}

function artFor(domain: string) {
  const h = hash(domain);
  return {
    palette: PALETTES[h % PALETTES.length] ?? PALETTES[0],
    pattern: PATTERNS[(h >>> 3) % PATTERNS.length] ?? "sun",
  };
}

function delay(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

export default function GreatestHits({
  initialDomain,
  resume,
}: {
  initialDomain: string;
  resume: string;
}) {
  const fromUrl = normalizeDomain(initialDomain);
  const [typed, setTyped] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<string | null>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const raw = typed ?? (isDomain(fromUrl) ? fromUrl : initialDomain);
  const reading =
    submitted === undefined ? (isDomain(fromUrl) ? fromUrl : null) : submitted;

  const typedDomain = normalizeDomain(raw);
  const preview = isDomain(typedDomain) ? typedDomain : "";
  const domain = reading ?? (preview || "yourcompany.com");
  const [dns, setDns] = useState<(DnsResult & { domain: string }) | null>(null);

  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/dns?domain=${encodeURIComponent(preview)}`, {
        signal: controller.signal,
      })
        .then((res) => res.json() as Promise<DnsResult>)
        .then((result) => setDns({ ...result, domain: preview }))
        .catch(() => undefined);
    }, 400);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [preview]);

  const dnsState = !preview
    ? "idle"
    : dns?.domain !== preview
      ? "checking"
      : dns.ok
        ? "ok"
        : "fail";

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = normalizeDomain(raw);
    if (!isDomain(next)) {
      setError("That needs to be a domain, like yourcompany.com");
      setSubmitted(null);
      return;
    }
    setError("");
    setTyped(next);
    setSubmitted(next);
    setAttempt((n) => n + 1);
    // Let the needle drop, then show the session.
    setTimeout(() => {
      document
        .getElementById("session")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 1100);
  }

  const hint = error
    ? { text: error, tone: "text-tomato" }
    : reading
      ? { text: `Recording ${reading}. Session below ↓`, tone: "text-acid" }
      : dnsState === "checking"
        ? { text: `Looking up ${preview}…`, tone: "text-cream/50" }
        : dnsState === "ok"
          ? { text: `${preview} is live. Press play.`, tone: "text-acid" }
          : dnsState === "fail"
            ? { text: `Can't find ${preview}. Typo?`, tone: "text-tomato" }
            : {
                text: "Free. No sign-up. Just the public record.",
                tone: "text-cream/50",
              };

  return (
    <div
      className={`${anton.variable} ${grotesk.variable} ${mono.variable} gh-grain relative min-h-dvh overflow-x-clip bg-wax font-grotesk text-cream selection:bg-acid selection:text-wax`}
    >
      <header className="relative z-30">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <a href="https://www.olostep.com">
              <Image
                src="/olostep-wordmark-white.svg"
                alt="Olostep"
                width={341}
                height={102}
                className="w-22 sm:w-25"
              />
            </a>
            <span className="border-l border-cream/25 pl-3 font-tape text-xs tracking-[0.18em] text-cream/70 uppercase">
              Greatest Hits
            </span>
          </div>
          <a
            href="#liner-notes"
            className="rounded-full border border-cream/20 px-3.5 py-1.5 font-tape text-xs tracking-[0.12em] text-cream/80 uppercase transition-colors hover:border-acid hover:text-acid"
          >
            Liner notes
          </a>
        </div>
      </header>

      <main>
        <section className="relative mx-auto grid max-w-[1240px] items-center gap-14 px-5 pt-8 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:gap-10 lg:pt-10">
          <div className="min-w-0">
            <p
              className="gh-fade font-tape text-xs tracking-[0.22em] text-cream/60 uppercase"
              style={delay(0)}
            >
              <span className="mr-2 inline-block size-2 rounded-full bg-tomato align-middle gh-blink" />
              Olostep Records presents
            </p>
            <h1 className="mt-5 font-poster text-[clamp(3.4rem,6.6vw,6.4rem)] leading-[0.86] tracking-[-0.01em] uppercase">
              <Line delayMs={80}>Your startup&apos;s</Line>
              <Line delayMs={200}>
                <span className="text-acid">Greatest hits</span>
              </Line>
              <Line delayMs={320}>
                of <span className="gh-outline text-transparent">2026</span>
              </Line>
            </h1>
            <p
              className="gh-fade mt-7 max-w-[30rem] text-lg leading-snug text-cream/75"
              style={delay(500)}
            >
              Drop your domain. We dig through a year of launches, hires and
              posts, then press it into an album you&apos;ll actually want to
              post. <span className="text-cream">Lightly roasted.</span>
            </p>

            <form
              onSubmit={onSubmit}
              className="gh-fade mt-9 max-w-[34rem]"
              style={delay(640)}
            >
              <label htmlFor="gh-domain" className="sr-only">
                Company domain
              </label>
              <div className="flex items-stretch gap-3">
                <div className="relative flex min-w-0 flex-1 items-center rounded-2xl bg-cream px-5 text-wax shadow-[6px_6px_0_0_var(--color-tomato)] transition-shadow focus-within:shadow-[6px_6px_0_0_var(--color-acid)]">
                  <span className="absolute top-2 left-5 font-tape text-[10px] tracking-[0.2em] text-wax/50 uppercase">
                    Artist
                  </span>
                  <input
                    id="gh-domain"
                    value={raw}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    inputMode="url"
                    spellCheck={false}
                    placeholder="yourcompany.com"
                    aria-describedby="gh-hint"
                    aria-invalid={!!error}
                    onChange={(event) => {
                      setTyped(event.target.value);
                      if (error) setError("");
                      if (reading) {
                        history.replaceState(null, "", "/?exp=hits");
                        setSubmitted(null);
                      }
                    }}
                    className="min-w-0 flex-1 bg-transparent pt-6 pb-3 font-poster text-2xl tracking-wide outline-none placeholder:text-wax/25 sm:text-3xl"
                  />
                  <span
                    aria-hidden
                    className={`size-2.5 shrink-0 rounded-full ${
                      dnsState === "ok"
                        ? "bg-emerald-600"
                        : dnsState === "fail"
                          ? "bg-tomato"
                          : dnsState === "checking"
                            ? "bg-wax/30 gh-blink"
                            : "bg-transparent"
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  aria-label="Press play"
                  className="group relative grid size-[4.6rem] shrink-0 cursor-pointer place-items-center rounded-full bg-tomato text-wax transition-transform hover:scale-105 active:scale-95 sm:size-20"
                >
                  <span className="absolute inset-0 rounded-full border-2 border-dashed border-wax/30 gh-spin-slow" />
                  <svg
                    viewBox="0 0 24 24"
                    className="relative ml-1 size-7 transition-transform group-hover:scale-110"
                    fill="currentColor"
                    aria-hidden
                  >
                    <path d="M7 4.5v15l12.5-7.5z" />
                  </svg>
                </button>
              </div>
              <p
                id="gh-hint"
                aria-live="polite"
                className={`mt-4 font-tape text-xs tracking-wide wrap-anywhere ${hint.tone}`}
              >
                {hint.text}
              </p>
            </form>
          </div>

          <Turntable domain={domain} playing={Boolean(reading)} />
        </section>

        <Strip domain={domain} />

        <section
          id="session"
          className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-20 sm:px-8"
        >
          {reading ? (
            <LiveSession
              key={reading + attempt}
              domain={reading}
              resume={submitted === undefined ? resume : ""}
            />
          ) : (
            <SampleTracklist domain={domain} />
          )}
        </section>

        <LinerNotes />
      </main>

      <footer className="border-t border-cream/10">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-8 font-tape text-xs tracking-[0.14em] text-cream/50 uppercase sm:px-8">
          <Image
            src="/olostep-wordmark-white.svg"
            alt="Olostep"
            width={341}
            height={102}
            className="w-24 opacity-80"
          />
          <p>Recorded live on the public internet · © 2026 Olostep</p>
        </div>
      </footer>
    </div>
  );
}

function Line({
  children,
  delayMs,
}: {
  children: React.ReactNode;
  delayMs: number;
}) {
  return (
    <span className="block overflow-hidden pb-[0.04em]">
      <span className="gh-drop block" style={delay(delayMs)}>
        {children}
      </span>
    </span>
  );
}

/* ---------- Sleeve, record and tonearm ---------- */

function angleAt(el: HTMLElement, x: number, y: number) {
  const box = el.getBoundingClientRect();
  return (
    (Math.atan2(
      y - (box.top + box.height / 2),
      x - (box.left + box.width / 2),
    ) *
      180) /
    Math.PI
  );
}

function Turntable({ domain, playing }: { domain: string; playing: boolean }) {
  const { palette, pattern } = artFor(domain);
  const [sleeve, , accent] = palette;
  // Drag the record to scratch it: it follows the pointer around its center.
  const [scratch, setScratch] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [scratched, setScratched] = useState(false);
  const last = useRef(0);
  // The whole deck leans toward the pointer.
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  function grab(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = angleAt(event.currentTarget, event.clientX, event.clientY);
    setDragging(true);
    setScratched(true);
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const now = angleAt(event.currentTarget, event.clientX, event.clientY);
    let delta = now - last.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    last.current = now;
    setScratch((s) => s + delta);
  }

  return (
    <div
      className="relative mx-auto w-full max-w-[600px] [perspective:1400px]"
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        setTilt({
          x: ((event.clientX - box.left) / box.width - 0.5) * 2,
          y: ((event.clientY - box.top) / box.height - 0.5) * 2,
        });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <div
        className="relative aspect-[1.5] w-full transition-transform duration-300 ease-out [transform-style:preserve-3d]"
        style={{
          transform: `rotateY(${tilt.x * 7}deg) rotateX(${tilt.y * -7}deg)`,
        }}
      >
        {/* Record */}
        <div
          className={`gh-record-in absolute top-[3%] left-[33.3%] z-10 aspect-square h-[94%] touch-none ${playing ? "gh-playing" : ""} ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
          onPointerDown={grab}
          onPointerMove={drag}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        >
          <div
            className="size-full"
            style={{ transform: `rotate(${scratch}deg)` }}
          >
            <div
              className="gh-record relative size-full rounded-full shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)]"
              style={{ animationPlayState: dragging ? "paused" : undefined }}
            >
              <div
                className="absolute inset-[33%] rounded-full"
                style={{ background: accent === "#121110" ? sleeve : accent }}
              >
                <LabelText domain={domain} />
                <span className="absolute inset-[44%] rounded-full bg-wax" />
              </div>
            </div>
          </div>
          {/* The shine stays put while the record turns. */}
          <div className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_20deg,transparent_0deg,rgba(255,255,255,0.10)_25deg,transparent_55deg,transparent_180deg,rgba(255,255,255,0.07)_205deg,transparent_235deg)]" />
        </div>

        {/* Sleeve */}
        <div className="gh-sleeve-in absolute top-0 left-0 z-20 aspect-square h-full">
          <Cover domain={domain} palette={palette} pattern={pattern} />
          <span
            className="gh-wobble absolute -top-4 -right-4 z-10 grid size-20 place-items-center rounded-full bg-acid text-center font-poster text-sm leading-[0.95] text-wax uppercase shadow-lg sm:size-24 sm:text-base"
            style={{ "--r": "12deg" } as CSSProperties}
          >
            {playing ? (
              <span>
                <span className="mx-auto mb-1 block size-2 rounded-full bg-tomato gh-blink" />
                Rec
              </span>
            ) : (
              <span>
                New
                <br />
                2026
                <br />
                edition
              </span>
            )}
          </span>
        </div>

        {/* Tonearm */}
        <div className="absolute top-[3%] right-[2%] z-30 h-[72%] w-[10%]">
          <span className="absolute top-0 right-0 size-[60%] rounded-full border-4 border-[#2a2826] bg-[#3a3734] shadow-lg" />
          <div
            className={`gh-arm absolute top-[8%] right-[25%] h-full w-[10%] origin-top ${playing ? "gh-arm-down" : ""}`}
          >
            <span className="absolute inset-x-0 top-0 bottom-[10%] rounded-full bg-gradient-to-r from-[#bdb8ae] via-[#f3ead8] to-[#8f8a80]" />
            <span className="absolute -left-[120%] bottom-0 h-[14%] w-[340%] rounded-sm bg-[#2a2826]" />
          </div>
        </div>
      </div>
      <p
        aria-hidden
        className={`pointer-events-none absolute -bottom-9 left-[66%] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap font-tape text-[11px] tracking-[0.18em] text-cream/45 uppercase transition-opacity duration-500 ${scratched ? "opacity-0" : "opacity-100"}`}
      >
        <span className="gh-nudge inline-block">↻</span> Grab the record and
        scratch it
      </p>
    </div>
  );
}

function LabelText({ domain }: { domain: string }) {
  const text = `${domain.toUpperCase()} • GREATEST HITS • 2026 • SIDE A • 33⅓ RPM • `;
  return (
    <svg
      viewBox="0 0 100 100"
      className="absolute inset-0 size-full"
      aria-hidden
    >
      <defs>
        <path
          id="gh-label-path"
          d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0"
        />
      </defs>
      <text
        fontSize="8.5"
        letterSpacing="1"
        fill="#121110"
        style={{ fontFamily: "var(--font-dmmono)" }}
      >
        <textPath
          href="#gh-label-path"
          textLength="236"
          lengthAdjust="spacingAndGlyphs"
        >
          {text}
        </textPath>
      </text>
    </svg>
  );
}

function Cover({
  domain,
  palette,
  pattern,
}: {
  domain: string;
  palette: readonly [string, string, string];
  pattern: Pattern;
}) {
  const [bg, ink, accent] = palette;
  return (
    <div
      className="relative size-full overflow-hidden rounded-[6px] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(255,255,255,0.08)] [container-type:inline-size]"
      style={{ background: bg, color: ink }}
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-x-0 top-0 h-[74%] w-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        <Art pattern={pattern} ink={ink} accent={accent} />
      </svg>
      <div className="absolute inset-x-[6%] top-[5%] flex items-start justify-between font-tape text-[3.4cqw] tracking-[0.18em] uppercase">
        <span className="rounded-sm px-1" style={{ background: bg }}>
          Greatest Hits
        </span>
        <span className="rounded-sm px-1" style={{ background: bg }}>
          Vol. 2026
        </span>
      </div>
      <div
        className="absolute right-[6%] bottom-[29%] border-[0.5cqw] px-[1.2cqw] py-[0.6cqw] font-tape text-[2.4cqw] leading-tight tracking-[0.08em] uppercase"
        style={{ background: ink, color: bg, borderColor: ink }}
      >
        Founder advisory
        <br />
        Explicit growth
      </div>
      {/* Title band */}
      <div
        className="absolute inset-x-0 bottom-0 flex h-[26%] items-center px-[6%]"
        style={{ background: ink, color: bg }}
      >
        <p
          className="min-w-0 truncate font-poster leading-none"
          style={{
            fontSize:
              domain.length > 22
                ? "7cqw"
                : domain.length > 15
                  ? "9.5cqw"
                  : domain.length > 10
                    ? "11.5cqw"
                    : "15cqw",
          }}
        >
          {domain}
        </p>
      </div>
    </div>
  );
}

function Art({
  pattern,
  ink,
  accent,
}: {
  pattern: Pattern;
  ink: string;
  accent: string;
}) {
  switch (pattern) {
    case "sun":
      return (
        <g className="gh-bob">
          {[46, 38, 30, 22, 14, 7].map((r, i) => (
            <circle
              key={r}
              cx="62"
              cy="56"
              r={r}
              fill={i % 2 ? accent : ink}
              opacity={i % 2 ? 1 : 0.9}
            />
          ))}
        </g>
      );
    case "stripes":
      return (
        <g transform="rotate(-28 50 50)">
          <g className="gh-stripes">
            {Array.from({ length: 14 }, (_, i) => (
              <rect
                key={i}
                x="-60"
                y={-40 + i * 14}
                width="220"
                height="6"
                fill={i % 3 === 0 ? accent : ink}
              />
            ))}
          </g>
        </g>
      );
    case "dots":
      return (
        <g>
          {Array.from({ length: 36 }, (_, i) => {
            const x = 18 + (i % 6) * 13;
            const y = 24 + Math.floor(i / 6) * 10;
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={1.5 + ((i * 7) % 5) * 0.9}
                fill={i % 5 === 0 ? accent : ink}
                className="gh-pulse"
                style={{
                  animationDelay: `${(i % 6) * 120 + Math.floor(i / 6) * 90}ms`,
                }}
              />
            );
          })}
        </g>
      );
    case "rings":
      return (
        <g>
          {[40, 32, 24, 16, 8].map((r, i) => (
            <circle
              key={r}
              cx="58"
              cy="48"
              r={r}
              fill="none"
              stroke={i % 2 ? accent : ink}
              strokeWidth="4.5"
              strokeDasharray={i % 2 ? "6 4" : "40 8"}
              className={i % 2 ? "gh-spin-svg" : "gh-spin-svg-rev"}
            />
          ))}
        </g>
      );
  }
}

/* ---------- Strip ---------- */

function Strip({ domain }: { domain: string }) {
  const words = [
    "Now spinning",
    domain,
    "2026 Greatest Hits",
    "Recorded live on the public internet",
  ];
  const row = (
    <span className="flex shrink-0 items-center">
      {words.map((word, i) => (
        <span key={i} className="flex items-center gap-6 pr-6">
          {word}
          <span aria-hidden className="text-[0.7em]">
            ✺
          </span>
        </span>
      ))}
    </span>
  );
  return (
    <div aria-hidden className="relative z-10 -rotate-[1.5deg] select-none">
      <div className="overflow-hidden bg-tomato py-3 text-wax">
        <div className="gh-marquee flex w-max font-poster text-2xl tracking-wide uppercase sm:text-3xl">
          {row}
          {row}
          {row}
        </div>
      </div>
    </div>
  );
}

/* ---------- Sample tracklist ---------- */

const SAMPLE = [
  ["Hired Nine People Named Alex", "LinkedIn Version", "3:12"],
  ["Dark Mode, Finally", "", "2:48"],
  ["SOC 2 Type II", "Extended Mix", "4:20"],
  ["We Pivoted (You Didn't Notice)", "", "3:05"],
  ["Seed Extension, Not a Bridge", "feat. TechCrunch", "3:33"],
  ["We're Hiring (Again)", "", "2:59"],
  ["New Homepage, Same Mission", "Jan vs Dec", "3:41"],
  ["Thank You for an Incredible Year", "Outro", "1:58"],
] as const;

function SampleTracklist({ domain }: { domain: string }) {
  const [now, setNow] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? now;

  useEffect(() => {
    if (hover !== null) return;
    const id = setTimeout(() => setNow((n) => (n + 1) % SAMPLE.length), 2600);
    return () => clearTimeout(id);
  }, [now, hover]);

  return (
    <div>
      <SectionHead
        kicker="Sample tracklist"
        title={
          <>
            {domain} <span className="text-cream/35">—</span>{" "}
            <span className="text-acid">2026</span>
          </>
        }
        note="Every title on your record is written from what you actually posted, shipped and changed this year."
      />
      <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {[0, 1].map((side) => (
          <div key={side}>
            <p className="flex items-center justify-between border-b border-cream/15 pb-3 font-tape text-xs tracking-[0.2em] text-cream/50 uppercase">
              <span>Side {side ? "B" : "A"}</span>
              <span>{side ? "Jul — Dec" : "Jan — Jun"}</span>
            </p>
            <ol>
              {SAMPLE.slice(side * 4, side * 4 + 4).map(
                ([title, feat, time], k) => {
                  const i = side * 4 + k;
                  const on = i === active;
                  return (
                    <li
                      key={title}
                      onMouseEnter={() => setHover(i)}
                      onMouseLeave={() => {
                        setHover(null);
                        setNow(i);
                      }}
                      className={`relative grid cursor-default grid-cols-[2.5rem_1fr_auto] items-center gap-3 overflow-hidden border-b border-cream/10 py-4 transition-colors ${on ? "text-wax" : "text-cream"}`}
                    >
                      <span
                        aria-hidden
                        className={`absolute inset-0 -z-0 origin-left bg-acid transition-transform duration-500 ${on ? "scale-x-100" : "scale-x-0"}`}
                      />
                      <span className="relative font-tape text-sm">
                        {on ? <Eq /> : String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="relative min-w-0">
                        <span className="block truncate font-poster text-xl tracking-wide uppercase sm:text-2xl">
                          {title}
                        </span>
                        {feat && (
                          <span
                            className={`block font-tape text-xs ${on ? "text-wax/60" : "text-cream/45"}`}
                          >
                            ({feat})
                          </span>
                        )}
                      </span>
                      <span className="relative font-tape text-sm opacity-70">
                        {time}
                      </span>
                      {on && hover === null && (
                        <span
                          key={now}
                          aria-hidden
                          className="gh-progress absolute bottom-0 left-0 h-[3px] bg-wax"
                        />
                      )}
                    </li>
                  );
                },
              )}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

function Eq({ className = "" }: { className?: string }) {
  return (
    <span className={`flex h-4 items-end gap-[3px] ${className}`} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="gh-eq w-[3px] rounded-full bg-current"
          style={{
            animationDelay: `${i * -180}ms`,
            animationDuration: `${700 + i * 130}ms`,
          }}
        />
      ))}
    </span>
  );
}

function SectionHead({
  kicker,
  title,
  note,
}: {
  kicker: string;
  title: React.ReactNode;
  note: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0">
        <p className="font-tape text-xs tracking-[0.22em] text-cream/50 uppercase">
          {kicker}
        </p>
        <h2 className="mt-3 font-poster text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.9] break-words uppercase">
          {title}
        </h2>
      </div>
      <p className="max-w-sm text-cream/60">{note}</p>
    </div>
  );
}

/* ---------- Live research, as a recording session ---------- */

const STAGES: Record<string, string> = {
  queued: "Warming up the studio",
  resolve: "Finding the band",
  dispatch: "Recording sessions",
  "review-gaps": "Overdubs",
  verify: "Mixing",
  write: "Mastering",
  done: "Out now",
  failed: "Session cancelled",
};

function trackTime(text: string) {
  const h = hash(text);
  return `${2 + (h % 3)}:${String((h >>> 4) % 60).padStart(2, "0")}`;
}

function LiveSession({ domain, resume }: { domain: string; resume: string }) {
  const { run, error, retry } = useResearchRun(domain, resume, { exp: "hits" });
  const tasks = run?.tasks ?? [];
  const finished = tasks.filter(
    (t) => t.status === "done" || t.status === "failed",
  ).length;
  const findings = tasks.reduce((sum, t) => sum + t.findings, 0);
  const complete = run?.result === "complete";
  const title = error
    ? "Studio's down"
    : complete
      ? `${run.company} — 2026`
      : run?.result === "insufficient-evidence"
        ? "Not enough tape"
        : (STAGES[run?.stage ?? "queued"] ?? "Recording");

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-tape text-xs tracking-[0.22em] text-cream/60 uppercase">
            {complete ? (
              <span className="rounded-sm bg-acid px-1.5 py-0.5 text-wax">
                Out now
              </span>
            ) : (
              <>
                <span className="size-2 rounded-full bg-tomato gh-blink" />
                Live session · {run?.domain ?? domain}
              </>
            )}
          </p>
          <h2
            aria-live="polite"
            className="mt-3 font-poster text-[clamp(2.6rem,7vw,5.4rem)] leading-[0.9] break-words uppercase"
          >
            {title}
            {!complete && !error && run?.result == null && (
              <span className="gh-dots" aria-hidden />
            )}
          </h2>
        </div>
        {run && (
          <dl className="flex gap-6 font-tape text-xs tracking-[0.14em] text-cream/60 uppercase">
            <Meta label="Sessions" value={`${finished}/${tasks.length}`} />
            <Meta label="Findings" value={String(findings)} />
            <Meta label="Pages" value={String(run.pages)} />
            <Meta label="Sites" value={String(run.sites)} />
          </dl>
        )}
      </div>

      {error && (
        <div className="mt-6 flex items-center gap-4">
          <p className="text-tomato">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="cursor-pointer rounded-full bg-cream px-4 py-2 font-tape text-xs tracking-[0.14em] text-wax uppercase hover:bg-acid"
          >
            Take two
          </button>
        </div>
      )}
      {run?.reason && (
        <p className="mt-4 max-w-2xl text-cream/60">{run.reason}</p>
      )}

      <Desk tasks={tasks} loading={!run && !error} />

      {run && run.cards.length > 0 && (
        <ol className="mt-14">
          {run.cards.map((card, i) => (
            <li
              key={i}
              className="gh-fade grid grid-cols-[2.5rem_1fr] gap-x-4 border-t border-cream/12 py-6 sm:grid-cols-[3.5rem_1fr_auto]"
              style={delay(i * 90)}
            >
              <span className="font-tape text-sm text-acid">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="min-w-0">
                <h3 className="font-poster text-2xl leading-none tracking-wide uppercase sm:text-3xl">
                  {card.headline}
                </h3>
                <p className="mt-2 max-w-2xl text-cream/75">{card.copy}</p>
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                  {card.sources.map((url, k) => (
                    <a
                      key={k}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-tape text-xs break-all text-cream/50 underline-offset-4 hover:text-acid hover:underline"
                    >
                      {hostname(url)} ↗
                    </a>
                  ))}
                </p>
              </div>
              <span className="hidden font-tape text-sm text-cream/50 sm:block">
                {trackTime(card.headline)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function hostname(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="mt-1 font-poster text-3xl tracking-normal text-cream">
        {value}
      </dd>
    </div>
  );
}

// One channel strip per research task, like a mixing desk.
function Desk({ tasks, loading }: { tasks: Run["tasks"]; loading: boolean }) {
  const strips = loading
    ? Array.from({ length: 6 }, (_, i) => ({
        id: `wait-${i}`,
        agent: "…",
        status: "queued",
        findings: 0,
        question: null,
      }))
    : tasks;
  if (strips.length === 0) return null;
  return (
    <div className="mt-10 overflow-x-auto pb-3">
      <div className="flex min-w-max gap-2.5 rounded-3xl border border-cream/10 bg-[#171513] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        {strips.map((t, i) => {
          const running = t.status === "running";
          const done = t.status === "done";
          const failed = t.status === "failed";
          const level = done ? Math.min(100, 22 + t.findings * 7) : 6;
          return (
            <div
              key={t.id}
              title={t.question ?? undefined}
              className="gh-fade flex w-[4.4rem] flex-col items-center gap-2 rounded-2xl bg-wax/70 p-2.5"
              style={delay(i * 50)}
            >
              <span
                className={`size-2 rounded-full ${failed ? "bg-tomato" : done ? "bg-acid" : running ? "bg-sun gh-blink" : "bg-cream/15"}`}
              />
              <div className="relative h-32 w-3 overflow-hidden rounded-full bg-black">
                <span
                  className={`absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-acid via-sun to-tomato transition-[height] duration-700 ${running ? "gh-meter" : ""}`}
                  style={{
                    height: running ? undefined : `${level}%`,
                    animationDelay: `${i * -230}ms`,
                  }}
                />
              </div>
              <span className="w-full truncate text-center font-tape text-[10px] tracking-[0.08em] text-cream/70 uppercase">
                {t.agent}
              </span>
              <span className="font-tape text-[10px] text-cream/40">
                {done ? `${t.findings}` : running ? "rec" : failed ? "x" : "—"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Liner notes ---------- */

function LinerNotes() {
  const credits = [
    ["Lead vocals", "Founders' posts on X"],
    ["Backing vocals", "The team on LinkedIn"],
    ["Rhythm section", "Your changelog and launches"],
    ["Personnel", "Headcount, from people search"],
    ["Artwork", "Your homepage, January vs December"],
    ["Producer", "Olostep, scraping the public web"],
  ];
  return (
    <section
      id="liner-notes"
      className="relative mx-auto max-w-[1240px] scroll-mt-6 px-5 pb-24 sm:px-8"
    >
      <div className="relative overflow-hidden rounded-[2rem] bg-cream p-8 text-wax sm:p-14">
        <div
          aria-hidden
          className="gh-spin-slower pointer-events-none absolute -right-40 -bottom-40 size-[30rem] rounded-full opacity-[0.07]"
          style={{
            background:
              "repeating-radial-gradient(circle, #121110 0 2px, transparent 2px 7px)",
          }}
        />
        <div className="relative grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <p className="font-tape text-xs tracking-[0.22em] text-wax/50 uppercase">
              Liner notes
            </p>
            <h2 className="mt-3 font-poster text-[clamp(2.6rem,6vw,5rem)] leading-[0.88] uppercase">
              Who played
              <br />
              on your record
            </h2>
            <p className="mt-5 max-w-sm text-wax/70">
              Five sources, one album. Every number comes from the public record
              for your company. Nothing is made up, and nothing is from a
              template.
            </p>
          </div>
          <dl className="self-end">
            {credits.map(([role, who]) => (
              <div
                key={role}
                className="group flex items-baseline gap-3 border-b border-wax/15 py-3.5"
              >
                <dt className="font-tape text-xs tracking-[0.16em] text-wax/55 uppercase">
                  {role}
                </dt>
                <span className="flex-1 border-b border-dotted border-wax/25 transition-colors group-hover:border-tomato" />
                <dd className="text-right font-poster text-lg tracking-wide uppercase sm:text-2xl">
                  {who}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative mt-12 flex flex-wrap items-center justify-between gap-6 border-t border-wax/15 pt-8">
          <p className="font-poster text-3xl uppercase sm:text-4xl">
            Ready for the needle drop?
          </p>
          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              document
                .getElementById("gh-domain")
                ?.focus({ preventScroll: true });
            }}
            className="cursor-pointer rounded-full bg-wax px-7 py-4 font-tape text-sm tracking-[0.14em] text-cream uppercase transition-colors hover:bg-tomato hover:text-wax"
          >
            Press my record ▶
          </button>
        </div>
      </div>
    </section>
  );
}
