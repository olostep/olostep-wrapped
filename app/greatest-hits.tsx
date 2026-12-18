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
import { sampleRun } from "./album";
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

type Playing = {
  domain: string;
  resume: string;
  attempt: number;
  sample?: boolean;
};

export default function GreatestHits({
  initialDomain,
  sample,
  resume,
}: {
  initialDomain: string;
  sample: boolean;
  resume: string;
}) {
  const fromUrl = normalizeDomain(initialDomain);
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState("");
  // A shared link (?domain=…&job=…) opens straight into the story.
  const [chosen, setPlaying] = useState<Playing | null>();
  const playing: Playing | null =
    chosen === undefined
      ? sample
        ? { domain: sampleRun.domain, resume: "", attempt: 0, sample: true }
        : isDomain(fromUrl)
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
        .catch(() => {
          // A failed check must not leave the play button waiting forever.
          if (!controller.signal.aborted)
            setDns({ ok: false, domain: preview });
        });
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
  const { theme, ready } = useBrandTheme(playing?.sample ? null : brandDomain);
  const domain = playing?.domain ?? (preview || "yourcompany.com");
  const story = playing && (!intro || covered);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return; // still rebranding
    const next = normalizeDomain(raw);
    if (!isDomain(next)) {
      setError("That needs to be a domain, like yourcompany.com");
      return;
    }
    setError("");
    setTyped(next);
    history.replaceState(null, "", "/?exp=hits");
    setPlaying({
      domain: next,
      resume: "",
      attempt: (playing?.attempt ?? 0) + 1,
    });
    setCovered(false);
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

  // Only speak up when something's wrong: the re-skinned page says the rest.
  const hint = error
    ? error
    : dnsState === "fail"
      ? `Can't find ${preview}. Typo?`
      : "";
  const shownTheme =
    theme && theme.brand.domain === (playing?.domain ?? preview) ? theme : null;
  // Looking the domain up, then fetching its brand: say so, and keep the old
  // palette until the new one lands so colours change once, not twice.
  const busy: Busy =
    playing || !preview
      ? null
      : dnsState === "checking"
        ? "dns"
        : dnsState === "ok" && !ready
          ? "brand"
          : null;

  return (
    <div
      className={`${anton.variable} ${grotesk.variable} ${mono.variable} gh-skin gh-grain relative min-h-dvh overflow-x-clip bg-wax font-grotesk text-cream selection:bg-acid selection:text-wax`}
      style={themeStyle(busy ? theme : shownTheme)}
    >
      {story ? (
        <HitsStory
          key={playing.domain + playing.attempt}
          domain={playing.domain}
          sample={playing.sample}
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
          busy={busy}
          preview={preview}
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
          ready={!!playing?.sample || ready}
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
  busy,
  preview,
  domain,
  theme,
  onSubmit,
  onType,
}: {
  raw: string;
  error: string;
  hint: string;
  dnsState: string;
  busy: Busy;
  preview: string;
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
        </div>
      </header>

      <main>
        <section className="relative mx-auto grid max-w-[1240px] items-center gap-14 px-5 pt-8 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:gap-10 lg:pt-10">
          <div className="min-w-0">
            <h1 className="font-poster text-[clamp(3.4rem,6.6vw,6.4rem)] leading-[0.86] tracking-[-0.01em] uppercase">
              <Line key={name ?? "you"} delayMs={80}>
                <span
                  className="block break-words"
                  style={{
                    fontSize:
                      (name ?? "{Your company}").length > 14
                        ? "0.62em"
                        : (name ?? "{Your company}").length > 9
                          ? "0.8em"
                          : undefined,
                  }}
                >
                  {name ?? "{Your company}"}
                </span>
              </Line>
              <Line delayMs={200}>
                <span className="text-acid">wrapped,</span>{" "}
                <span className="gh-outline text-transparent">2026</span>
              </Line>
            </h1>
            <p
              className="gh-fade mt-7 max-w-[30rem] text-lg leading-snug text-cream/75"
              style={delay(500)}
            >
              A year of your company, pressed to vinyl.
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
                <div
                  className="gh-box relative flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-cream px-5 text-wax shadow-[6px_6px_0_0_var(--color-tomato)] transition-shadow focus-within:shadow-[6px_6px_0_0_var(--color-acid)]"
                  data-dns={dnsState}
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="size-5 shrink-0 text-wax/40 max-sm:hidden"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <ellipse cx="12" cy="12" rx="4.5" ry="10" />
                    <path d="M2 12h20" />
                  </svg>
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
                    className="min-w-0 flex-1 bg-transparent py-4 font-poster text-2xl tracking-wide outline-none placeholder:text-wax/25 sm:text-3xl"
                  />
                  {busy ? (
                    <span
                      aria-hidden
                      className="gh-fade gh-record relative grid size-8 shrink-0 place-items-center rounded-full [animation-duration:0.9s]"
                    >
                      <span className="size-2.5 rounded-full bg-acid" />
                    </span>
                  ) : theme ? null : (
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
                  disabled={!!busy}
                  aria-label="Press play"
                  className={`group relative grid size-[4.6rem] shrink-0 cursor-pointer place-items-center rounded-full bg-tomato text-wax transition-[transform,background-color,opacity] duration-500 hover:scale-105 active:scale-95 disabled:cursor-wait disabled:opacity-50 disabled:hover:scale-100 sm:size-20 ${theme ? "ring-2 ring-cream/50" : ""}`}
                  style={theme ? { backgroundColor: theme.sleeve } : undefined}
                >
                  <span className="absolute inset-0 rounded-full border-2 border-dashed border-wax/30 gh-spin-slow" />
                  {theme?.icon ? (
                    <>
                      <span
                        key={theme.brand.domain}
                        className="gh-fade relative grid size-12 place-items-center rounded-2xl bg-cream"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- remote brand icon */}
                        <img
                          src={theme.icon}
                          alt=""
                          className="size-9 rounded-lg object-contain"
                        />
                      </span>
                      <span className="absolute -right-0.5 -bottom-0.5 grid size-7 place-items-center rounded-full bg-tomato">
                        <svg
                          viewBox="0 0 24 24"
                          className="ml-0.5 size-3.5"
                          fill="currentColor"
                          aria-hidden
                        >
                          <path d="M7 4.5v15l12.5-7.5z" />
                        </svg>
                      </span>
                    </>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      className="relative ml-1 size-7 transition-transform group-hover:scale-110"
                      fill="currentColor"
                      aria-hidden
                    >
                      <path d="M7 4.5v15l12.5-7.5z" />
                    </svg>
                  )}
                </button>
              </div>
              <p
                id="gh-hint"
                aria-live="polite"
                className="mt-4 min-h-4 font-tape text-xs tracking-wide wrap-anywhere text-tomato"
              >
                {hint ||
                  (busy && (
                    <span
                      key={busy}
                      className="gh-fade inline-block text-cream/60 uppercase"
                    >
                      {busy === "dns"
                        ? `Looking up ${preview}`
                        : `Pulling ${preview} from the crate`}
                      <span className="gh-dots" />
                    </span>
                  )) || (
                    <span className="text-cream/50">
                      Free to use. No sign-up required.
                    </span>
                  )}
              </p>
              <p className="sr-only" aria-live="polite">
                {dnsState === "ok" ? `${preview} found` : ""}
              </p>
            </form>
          </div>

          <Turntable domain={domain} theme={theme} busy={!!busy} />
        </section>

        <Strip domain={theme?.brand.name ?? domain} />

        <section className="mx-auto max-w-[1240px] px-5 pt-20 pb-24 sm:px-8">
          <SampleTracklist domain={theme?.brand.name ?? domain} />
        </section>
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
          <p>© 2026 Olostep</p>
        </div>
      </footer>
    </>
  );
}

type Busy = "dns" | "brand" | null;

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

type Sleeve = { key: string; domain: string; theme: BrandTheme | null };

function Turntable({
  domain,
  theme,
  busy,
}: {
  domain: string;
  theme: BrandTheme | null;
  busy: boolean;
}) {
  // While we fetch the brand the arm drops and the sleeve slides half out.
  const playing = busy;
  // A new brand's sleeve drops in over the old one, which slips away underneath.
  const key = theme?.brand.domain ?? "plain";
  const [sleeve, setSleeve] = useState<Sleeve>({ key, domain, theme });
  const [gone, setGone] = useState<Sleeve | null>(null);
  if (sleeve.key !== key) {
    setGone(sleeve);
    setSleeve({ key, domain, theme });
  }
  useEffect(() => {
    if (!gone) return;
    const id = setTimeout(() => setGone(null), 700);
    return () => clearTimeout(id);
  }, [gone]);
  const outgoing = gone && gone.key !== key ? gone : null;
  // Drag the record to scratch it: it follows the pointer around its center.
  const [scratch, setScratch] = useState(0);
  const [dragging, setDragging] = useState(false);
  const last = useRef(0);
  // The whole deck leans toward the pointer.
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  function grab(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = angleAt(event.currentTarget, event.clientX, event.clientY);
    setDragging(true);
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
          className={`gh-sleeve-pull absolute top-0 left-0 z-20 aspect-square h-full ${busy ? "gh-sleeve-busy" : ""}`}
        >
          {[
            ...(outgoing ? [{ ...outgoing, out: true }] : []),
            { key, domain, theme, out: false },
          ].map((s) => (
            <div
              key={s.key}
              id={s.out ? undefined : "gh-sleeve"}
              className={`absolute inset-0 ${s.out ? "gh-sleeve-out" : "gh-sleeve-in"}`}
            >
              <Cover
                domain={s.domain}
                theme={s.theme}
                className="shadow-[0_40px_80px_-30px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(255,255,255,0.08)]"
              />
            </div>
          ))}
          {busy && (
            <span
              aria-hidden
              className="gh-shimmer pointer-events-none absolute inset-0 overflow-hidden"
            />
          )}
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
    </div>
  );
}

/* ---------- Strip ---------- */

function Strip({ domain }: { domain: string }) {
  const words = [domain, "Greatest hits", "2026"];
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
      />
      <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {[0, 1].map((side) => (
          <div key={side}>
            <p className="flex items-center justify-between border-b border-cream/15 pb-3 font-tape text-xs tracking-[0.2em] text-cream/50 uppercase">
              <span>Side {side ? "B" : "A"}</span>
            </p>
            <ol>
              {SAMPLE.slice(side * 4, side * 4 + 4).map(
                ([title, , time], k) => {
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
}: {
  kicker: string;
  title: React.ReactNode;
}) {
  return (
    <div>
      <p className="font-tape text-xs tracking-[0.22em] text-cream/50 uppercase">
        {kicker}
      </p>
      <h2 className="mt-3 font-poster text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.9] break-words uppercase">
        {title}
      </h2>
    </div>
  );
}
