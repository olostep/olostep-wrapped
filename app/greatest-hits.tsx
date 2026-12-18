"use client";

// Experiment "Greatest Hits": the company's year as a record. The company is the
// artist, 2026 is the album, and what the research finds comes back as tracks.
// While they type, the record takes on the company's branding; on play, the sleeve
// floods the screen (press-intro) and the year plays as a full-screen story (hits-story).
import {
  type FormEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Anton, DM_Mono } from "next/font/google";
import { Header, Footer, Globe, Bands, Arrow } from "./wrapped-brand";
import { sampleRun, sampleOpening, tracksFor } from "./album";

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
const mono = DM_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-dmmono",
});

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

  // Brand the record as soon as the domain is live; the record keeps its brand while playing.
  const brandDomain =
    playing?.domain ?? intro?.domain ?? (dnsState === "ok" ? preview : null);
  const { theme, ready } = useBrandTheme(playing?.sample ? null : brandDomain);
  const domain = playing?.domain ?? (preview || "yourcompany.com");
  const story = playing && (!intro || covered);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const next = normalizeDomain(raw);
    if (!isDomain(next)) {
      setError("That needs to be a domain, like yourcompany.com");
      return;
    }
    setError("");
    setTyped(next);
    play(next);
  }

  function play(next: string, demo = false) {
    history.replaceState(
      null,
      "",
      demo ? "/?exp=hits&sample=resend" : "/?exp=hits",
    );
    setPlaying({
      domain: next,
      resume: "",
      sample: demo,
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
      className={`${anton.variable} ${mono.variable} gh-skin relative min-h-dvh overflow-x-clip bg-white`}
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
          onSample={() => play(sampleRun.domain, true)}
          hint={hint}
          dnsState={dnsState}
          busy={busy}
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

type Busy = "dns" | "brand" | null;

function Landing({
  raw,
  hint,
  dnsState,
  busy,
  domain,
  theme,
  onSubmit,
  onType,
  onSample,
}: {
  raw: string;
  hint: string;
  dnsState: "idle" | "checking" | "ok" | "fail";
  busy: Busy;
  domain: string;
  theme: BrandTheme | null;
  onSubmit: (event: FormEvent) => void;
  onType: (value: string) => void;
  onSample: () => void;
}) {
  const example = tracksFor(sampleRun.company, sampleOpening, sampleRun);
  const name = theme?.brand.name || "{Your company}";
  return (
    <>
      <Header label="Wrapped" />
      <main>
        <div className="page-width hero gh-hero">
          <section className="min-w-0">
            <h1 className="hero-title font-display">
              <span
                key={name}
                className={`block wrap-anywhere ${theme ? "gh-fade" : ""}`}
                style={
                  name.length > 14
                    ? { fontSize: name.length > 22 ? "0.58em" : "0.75em" }
                    : undefined
                }
              >
                {name}
              </span>
              <span className="text-brand">wrapped,</span> 2026
            </h1>
            <p className="mt-6 max-w-[24em] text-lg leading-[1.5] text-secondary sm:text-xl">
              Enter your domain to turn your launches, setbacks and comebacks
              into a record of 2026.
            </p>
            <form onSubmit={onSubmit} className="mt-8 max-w-[31rem]">
              <label htmlFor="gh-domain" className="sr-only">
                Company domain
              </label>
              <div className="flex gap-3">
                <div className="domain-box min-w-0 flex-1" data-dns={dnsState}>
                  <Globe className="size-5 shrink-0 text-mute" />
                  <input
                    id="gh-domain"
                    name="domain"
                    value={raw}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    inputMode="url"
                    spellCheck={false}
                    placeholder="yourcompany.com"
                    aria-describedby="gh-hint"
                    aria-invalid={!!hint}
                    onChange={(e) => onType(e.target.value)}
                    className="min-w-0 flex-1 py-3 outline-none placeholder:text-[#838891] sm:text-lg"
                  />
                </div>
                <PlayButton theme={theme} busy={!!busy} />
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2 text-sm">
                <p
                  id="gh-hint"
                  aria-live="polite"
                  className={hint ? "text-red-700 wrap-anywhere" : "text-mute"}
                >
                  {hint ||
                    (busy === "dns"
                      ? "Checking domain…"
                      : busy === "brand"
                        ? "Designing your sleeve…"
                        : theme
                          ? "Your sleeve is ready."
                          : "Free. No sign-up required.")}
                </p>
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1.5 text-brand hover:underline"
                  onClick={onSample}
                >
                  Play Resend’s story <Arrow className="size-4" />
                </button>
              </div>
            </form>
          </section>
          <div className="relative isolate mx-auto w-full max-w-[34rem] select-none">
            <Turntable domain={domain} theme={theme} busy={busy !== null} />
          </div>
        </div>
        <Bands record />
        <section
          id="inside"
          className="page-width grid scroll-mt-14 gap-10 py-16 min-[861px]:grid-cols-[2fr_3fr] min-[861px]:gap-[8%] min-[861px]:py-24"
        >
          <div>
            <h2 className="font-display text-4xl tracking-[-.045em] sm:text-5xl">
              What’s inside
            </h2>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-secondary">
              We read your changelog, blog and public mentions to find the
              moments that changed your year. Each track links back to its
              sources.
            </p>
            <button
              type="button"
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/15 px-5 py-2.5 hover:bg-beige"
              onClick={onSample}
            >
              <PlayIcon /> Play Resend’s story
            </button>
          </div>
          <div>
            <h3 className="border-b border-black/15 pb-4 text-lg tracking-tight">
              Resend <span className="text-mute">/ 2026 tracklist</span>
            </h3>
            <ol>
              {example.map((t, i) => (
                <li
                  key={t.id}
                  className="grid grid-cols-[2rem_1fr] items-baseline border-b border-black/10 py-4 sm:grid-cols-[2.5rem_11rem_1fr]"
                >
                  <span className="font-tape text-xs text-brand">0{i + 1}</span>
                  <span>{t.label}</span>
                  <span className="col-start-2 text-sm text-mute sm:col-start-auto">
                    {t.title}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

function PlayButton({
  theme,
  busy,
}: {
  theme: BrandTheme | null;
  busy: boolean;
}) {
  const mark = theme?.icon || theme?.logo;
  return (
    <button
      type="submit"
      aria-label="Play my year"
      title="Play my year"
      aria-busy={busy}
      disabled={busy}
      className="relative grid size-15 shrink-0 cursor-pointer place-items-center rounded-full bg-brand text-white ring-1 ring-black/5 transition hover:scale-105 active:scale-95 disabled:scale-100 disabled:cursor-wait disabled:opacity-60 sm:size-16"
      style={
        theme ? { backgroundColor: theme.sleeve, color: theme.ink } : undefined
      }
    >
      {busy ? (
        <span
          aria-hidden
          className="gh-record grid size-9 place-items-center rounded-full"
        >
          <span className="size-3 rounded-full bg-white" />
        </span>
      ) : mark && theme ? (
        <>
          <span
            key={mark}
            className="gh-fade grid size-10 place-items-center rounded-full bg-white"
          >
            <Stencil
              src={mark}
              color="#0a2540"
              stencil={!theme.icon && theme.stencil}
              className="size-7 rounded-md"
            />
          </span>
          <span className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full bg-[#0a2540] text-white ring-2 ring-white">
            <PlayIcon className="ml-0.5 size-3" />
          </span>
        </>
      ) : (
        <PlayIcon className="ml-1 size-6" />
      )}
    </button>
  );
}

function PlayIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="currentColor"
      aria-hidden
    >
      <path d="M3 2.7a.8.8 0 0 1 1.2-.7l9.1 5.3a.8.8 0 0 1 0 1.4L4.2 14a.8.8 0 0 1-1.2-.7z" />
    </svg>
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
              className="gh-record relative size-full rounded-full shadow-[0_20px_34px_-14px_rgba(10,37,64,0.38)]"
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
          className={`gh-sleeve-pull -rotate-[5deg] absolute top-0 left-0 z-20 aspect-square h-full ${busy ? "gh-sleeve-busy" : ""}`}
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
                className="shadow-[0_24px_44px_-16px_rgba(10,37,64,0.32),inset_0_0_0_1px_rgba(255,255,255,0.08)]"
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
          <span className="absolute top-0 right-0 aspect-square w-[60%] rounded-full border-4 border-[#2a2826] bg-[#3a3734] shadow-lg" />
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
