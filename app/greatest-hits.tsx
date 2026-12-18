"use client";

// Experiment "Greatest Hits": the company's year as a record. The company is the
// artist, 2026 is the album, and what the research finds comes back as tracks.
// While they type, the page takes on the company's branding; on play, the sleeve
// floods the screen (press-intro) and the year plays as a full-screen story (hits-story).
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

import { type BrandTheme, themeStyle, useBrandTheme } from "./brand-theme";
import HitsStory from "./hits-story";
import PressIntro from "./press-intro";
import { soundOn, unlockAudio } from "./press-sound";
import { Cover, Label, Stencil } from "./record-art";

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

function delay(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

type Playing = { domain: string; resume: string; attempt: number };

export default function GreatestHits({
  initialDomain,
  resume,
}: {
  initialDomain: string;
  resume: string;
}) {
  const fromUrl = normalizeDomain(initialDomain);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState("");
  // A shared link (?domain=…&job=…) opens straight into the story.
  const [chosen, setPlaying] = useState<Playing | null>();
  const playing =
    chosen === undefined
      ? isDomain(fromUrl)
        ? { domain: fromUrl, resume, attempt: 0 }
        : null
      : chosen;
  const [intro, setIntro] = useState<{
    domain: string;
    from: DOMRect | null;
    audio: AudioContext | null;
  } | null>(null);
  // The intro's colour has covered the page: swap the landing for the story underneath.
  const [covered, setCovered] = useState(false);
  const raw = typed ?? (isDomain(fromUrl) ? fromUrl : initialDomain);

  const typedDomain = normalizeDomain(raw);
  const preview = isDomain(typedDomain) ? typedDomain : "";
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
    }, 350);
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

  // Brand the page as soon as the domain is live; the record keeps its brand while playing.
  const brandDomain =
    playing?.domain ?? intro?.domain ?? (dnsState === "ok" ? preview : null);
  const { theme, ready } = useBrandTheme(brandDomain);
  const domain = playing?.domain ?? (preview || "yourcompany.com");
  const story = playing && (!intro || covered);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = normalizeDomain(raw);
    if (!isDomain(next)) {
      setError("That needs to be a domain, like yourcompany.com");
      return;
    }
    setError("");
    setTyped(next);
    history.replaceState(null, "", "/?exp=hits");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPlaying({
      domain: next,
      resume: "",
      attempt: (playing?.attempt ?? 0) + 1,
    });
    setCovered(false);
    if (calm) return;
    setIntro({
      domain: next,
      from:
        document.getElementById("gh-sleeve")?.getBoundingClientRect() ?? null,
      audio: soundOn() ? unlockAudio() : null,
    });
  }

  function exit() {
    history.replaceState(null, "", "/?exp=hits");
    setPlaying(null);
    setIntro(null);
    setCovered(false);
    window.scrollTo({ top: 0 });
  }

  const hint = error
    ? { text: error, tone: "text-tomato" }
    : dnsState === "checking"
      ? { text: `Looking up ${preview}…`, tone: "text-cream/50" }
      : dnsState === "ok"
        ? theme?.brand.domain === preview
          ? {
              text: `${theme.brand.name}, on ${theme.vinylName.toLowerCase()} vinyl. Press play.`,
              tone: "text-acid",
            }
          : {
              text: `${preview} is live. Pulling its colours…`,
              tone: "text-acid",
            }
        : dnsState === "fail"
          ? { text: `Can't find ${preview}. Typo?`, tone: "text-tomato" }
          : {
              text: "Free. No sign-up. Just the public record.",
              tone: "text-cream/50",
            };
  const shownTheme =
    theme && theme.brand.domain === (playing?.domain ?? preview) ? theme : null;

  return (
    <div
      className={`${anton.variable} ${grotesk.variable} ${mono.variable} gh-skin gh-grain relative min-h-dvh overflow-x-clip bg-wax font-grotesk text-cream selection:bg-acid selection:text-wax`}
      style={themeStyle(shownTheme)}
    >
      {story ? (
        <HitsStory
          key={playing.domain + playing.attempt}
          domain={playing.domain}
          resume={playing.resume}
          theme={shownTheme}
          onExit={exit}
        />
      ) : (
        <Landing
          raw={raw}
          error={error}
          hint={hint}
          dnsState={dnsState}
          domain={domain}
          theme={shownTheme}
          onSubmit={onSubmit}
          onType={(value) => {
            setTyped(value);
            if (error) setError("");
          }}
        />
      )}
      {intro && (
        <PressIntro
          domain={intro.domain}
          theme={shownTheme}
          ready={ready}
          from={intro.from}
          audio={intro.audio}
          onCovered={() => {
            setCovered(true);
            window.scrollTo({ top: 0 });
          }}
          onDone={() => setIntro(null)}
        />
      )}
    </div>
  );
}

function Landing({
  raw,
  error,
  hint,
  dnsState,
  domain,
  theme,
  onSubmit,
  onType,
}: {
  raw: string;
  error: string;
  hint: { text: string; tone: string };
  dnsState: string;
  domain: string;
  theme: BrandTheme | null;
  onSubmit: (event: FormEvent) => void;
  onType: (value: string) => void;
}) {
  const name = theme?.brand.name;
  return (
    <>
      <header className="relative z-30">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <a href="https://www.olostep.com" className="shrink-0">
              <Image
                src="/olostep-wordmark-white.svg"
                alt="Olostep"
                width={341}
                height={102}
                className="w-22 sm:w-25"
              />
            </a>
            <span className="shrink-0 border-l border-cream/25 pl-3 font-tape text-xs tracking-[0.18em] text-cream/70 uppercase">
              Greatest Hits
            </span>
            {theme && (
              <span
                key={theme.brand.domain}
                className="gh-fade flex min-w-0 items-center gap-3 font-tape text-xs text-cream/50"
              >
                ×
                {theme.logo ? (
                  <Stencil
                    src={theme.logo}
                    color="var(--color-cream)"
                    stencil={theme.stencil}
                    position="left center"
                    className="h-5 w-24 max-sm:hidden"
                  />
                ) : (
                  <span className="truncate tracking-[0.18em] text-cream uppercase">
                    {theme.brand.name}
                  </span>
                )}
              </span>
            )}
          </div>
          <a
            href="#liner-notes"
            className="shrink-0 rounded-full border border-cream/20 px-3.5 py-1.5 font-tape text-xs tracking-[0.12em] text-cream/80 uppercase transition-colors hover:border-acid hover:text-acid"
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
              <Line key={name ?? "you"} delayMs={80}>
                {name ? (
                  <span
                    className="block break-words"
                    style={{
                      fontSize:
                        name.length > 14
                          ? "0.62em"
                          : name.length > 9
                            ? "0.8em"
                            : undefined,
                    }}
                  >
                    {name}&apos;s
                  </span>
                ) : (
                  <>Your startup&apos;s</>
                )}
              </Line>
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
                    onChange={(event) => onType(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent pt-6 pb-3 font-poster text-2xl tracking-wide outline-none placeholder:text-wax/25 sm:text-3xl"
                  />
                  {theme?.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element -- remote brand icon
                    <img
                      key={theme.brand.domain}
                      src={theme.icon}
                      alt=""
                      className="gh-fade size-8 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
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
                  )}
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
              {theme && <Pressing theme={theme} />}
            </form>
          </div>

          <Turntable domain={domain} theme={theme} />
        </section>

        <Strip domain={theme?.brand.name ?? domain} />

        <section className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8">
          <SampleTracklist domain={theme?.brand.name ?? domain} />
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
    </>
  );
}

/** What we pulled from their site, as a pressing spec: the vinyl, key, tempo, colours. */
function Pressing({ theme }: { theme: BrandTheme }) {
  const swatches = theme.mono
    ? [theme.sleeve, theme.ink, theme.accent]
    : [theme.sleeve, theme.accent, theme.acid, theme.tomato];
  return (
    <div
      key={theme.brand.domain}
      className="gh-fade mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-cream/10 pt-4 font-tape text-[11px] tracking-[0.14em] text-cream/60 uppercase"
    >
      <span className="flex -space-x-1.5">
        {swatches.map((c, i) => (
          <span
            key={i}
            className="size-5 rounded-full border-2 border-wax"
            style={{
              background: `radial-gradient(circle, #0d0c0b 0 12%, ${c} 13%)`,
            }}
          />
        ))}
      </span>
      <span>{theme.vinylName} vinyl</span>
      <span className="text-cream/30">/</span>
      <span>Key of {theme.key}</span>
      <span className="text-cream/30">/</span>
      <span>{theme.bpm} bpm</span>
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

function Turntable({
  domain,
  theme,
}: {
  domain: string;
  theme: BrandTheme | null;
}) {
  const playing = false;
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
              <Label domain={domain} theme={theme} id="gh-label-path" />
            </div>
          </div>
          {/* The shine stays put while the record turns. */}
          <div className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_20deg,transparent_0deg,rgba(255,255,255,0.10)_25deg,transparent_55deg,transparent_180deg,rgba(255,255,255,0.07)_205deg,transparent_235deg)]" />
        </div>

        {/* Sleeve */}
        <div
          key={theme?.brand.domain ?? "plain"}
          id="gh-sleeve"
          className="gh-sleeve-in absolute top-0 left-0 z-20 aspect-square h-full"
        >
          <Cover
            domain={domain}
            theme={theme}
            className="shadow-[0_40px_80px_-30px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(255,255,255,0.08)]"
          />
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
