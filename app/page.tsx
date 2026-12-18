"use client";

import {
  type CSSProperties,
  type FormEvent,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";

import {
  type DnsResult,
  isDomain,
  normalizeDomain,
  type Version,
} from "../lib/domain";

import AdTransparency from "./ad-transparency";
import GreatestHits from "./greatest-hits";
import HoloPack from "./holo-pack";
import { Research } from "./research";

const STORY_MS = 6500;
const SLIDES = ["intro", "team", "shipped", "site", "share"] as const;
type Slide = (typeof SLIDES)[number];

type DnsStatus = "idle" | "checking" | "ok" | "fail";

// Spoken status for screen readers; sighted people read the field itself.
function dnsAnnouncement(status: DnsStatus, domain: string) {
  if (status === "ok") return `${domain} found`;
  if (status === "fail") return `Can't find ${domain}`;
  return "";
}

// ?domain=acme.com (or a full URL) fills the field and starts, so a link can target a site.
// Read as an external store: "" on the server, the real value once hydrated.
const noSubscribe = () => () => undefined;
function domainParam() {
  return new URLSearchParams(window.location.search).get("domain") ?? "";
}

export default function Home() {
  const [chosen, setTab] = useState<Experiment | null>(null);
  // ?exp=hits opens an experiment directly, so its job links come back to it.
  const expParam = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("exp") ?? "",
    () => "",
  );
  const tab: Experiment =
    chosen ?? EXPERIMENTS.find((e) => e.id === expParam)?.id ?? "wrapped";
  const [attempt, setAttempt] = useState(0);
  const [wow, setWow] = useState<string | null>(null);
  const resume = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("job") ?? "",
    () => "",
  );
  const fromUrl = useSyncExternalStore(noSubscribe, domainParam, () => "");
  const [typed, setRaw] = useState<string | null>(null); // null until they type
  const [error, setError] = useState("");
  // undefined until they type or submit: until then a valid ?domain= starts on its own.
  const [submitted, setReading] = useState<string | null>();
  const urlTarget = normalizeDomain(fromUrl);
  // A full URL in the link shows as its bare domain.
  const raw = typed ?? (isDomain(urlTarget) ? urlTarget : fromUrl);
  const reading =
    submitted === undefined
      ? isDomain(urlTarget)
        ? urlTarget
        : null
      : submitted;

  const typedDomain = normalizeDomain(raw);
  const preview = isDomain(typedDomain) ? typedDomain : "";
  const domain = reading ?? (preview || "yourcompany.com");
  const [dns, setDns] = useState<(DnsResult & { domain: string }) | null>(null);

  // Look up DNS as they type, debounced so we don't query every keystroke.
  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/dns?domain=${encodeURIComponent(preview)}`, {
        signal: controller.signal,
      })
        .then((res) => res.json() as Promise<DnsResult>)
        .then((result) => setDns({ ...result, domain: preview }))
        .catch(() => undefined); // aborted by the next keystroke, or offline
    }, 400);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [preview]);

  const dnsStatus: DnsStatus = !preview
    ? "idle"
    : dns?.domain !== preview
      ? "checking"
      : dns.ok
        ? "ok"
        : "fail";
  const hint = error
    ? { text: error, tone: "text-red-700" }
    : reading
      ? {
          text: `Research for ${reading} · See progress and results`,
          tone: "text-mute",
        }
      : { text: "Free to use. No sign-up required.", tone: "text-mute" };

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = normalizeDomain(raw);
    if (!isDomain(next)) {
      setError("That needs to be a domain, like yourcompany.com");
      setReading(null);
      return;
    }
    setError("");
    history.replaceState(null, "", "/");
    setAttempt((n) => n + 1);
    setRaw(next);
    setReading(next);
    setWow(next);
  }

  if (tab === "pack") {
    return (
      <div className="bg-[#07060d]">
        <ExperimentsBar value={tab} onChange={setTab} />
        <HoloPack initialDomain={fromUrl} resume={resume} />
      </div>
    );
  }

  if (tab === "hits") {
    return (
      <div className="bg-wax">
        <ExperimentsBar value={tab} onChange={setTab} />
        <GreatestHits initialDomain={fromUrl} resume={resume} />
      </div>
    );
  }

  return (
    <div className="overflow-x-clip">
      <ExperimentsBar value={tab} onChange={setTab} />
      {wow && <Wash key={attempt} domain={wow} onDone={() => setWow(null)} />}
      <header className="sticky top-0 z-20 h-[57px] border-b border-black/8 bg-white/80 backdrop-blur-sm md:h-[66px]">
        <div className="page-width flex h-full items-center justify-between">
          <div className="flex items-center gap-2.5 sm:gap-4">
            <Wordmark className="w-20 max-[350px]:w-17 sm:w-25" />
            <span className="border-l border-black/20 pl-2 font-display text-base tracking-tight sm:pl-3 sm:text-lg">
              {EXPERIMENTS.find((e) => e.id === tab)?.label}
            </span>
          </div>
          {tab === "wrapped" && (
            <a
              href="#inside"
              className="inline-flex h-8 items-center rounded-full border border-gray-200 bg-white px-3 text-sm transition-colors hover:bg-beige max-[350px]:px-2 sm:px-4"
            >
              What’s inside
            </a>
          )}
        </div>
      </header>
      {tab === "ads" ? (
        <div className="page-width min-h-dvh">
          <AdTransparency initialDomain={reading ?? preview} />
        </div>
      ) : (
        <main>
          <div className="hero page-width">
            <section className="min-w-0">
              <h1 className="hero-title font-display">
                Your startup’s
                <br />
                year, <span className="text-brand">wrapped.</span>
              </h1>
              <p className="mt-6 max-w-[26em] text-lg leading-[1.5] text-secondary sm:text-xl">
                Enter your domain to turn a year of launches, new hires, and
                public posts into a shareable 2026 recap.
              </p>
              <form onSubmit={onSubmit} className="mt-8 max-w-[32rem] sm:mt-10">
                <label htmlFor="domain" className="sr-only">
                  Company domain
                </label>
                <div className="domain-box" data-dns={dnsStatus}>
                  <Globe className="size-5 shrink-0 text-mute" />
                  <input
                    id="domain"
                    name="domain"
                    value={raw}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    inputMode="url"
                    spellCheck={false}
                    placeholder="yourcompany.com"
                    aria-describedby="domain-hint"
                    aria-invalid={!!error}
                    onChange={(event) => {
                      setRaw(event.target.value);
                      if (error) setError("");
                      if (reading) {
                        history.replaceState(null, "", "/");
                        setReading(null);
                      }
                    }}
                    className="min-w-0 flex-1 py-3 outline-none placeholder:text-[#838891] sm:text-lg"
                  />
                  <button type="submit" className="primary-button">
                    Wrap my year <Arrow />
                  </button>
                </div>
                <p
                  id="domain-hint"
                  className={`mt-3 text-sm wrap-anywhere ${hint.tone}`}
                  aria-live="polite"
                >
                  {hint.text}
                </p>
                <p className="sr-only" aria-live="polite">
                  {dnsAnnouncement(dnsStatus, preview)}
                </p>
              </form>
            </section>
            {reading ? (
              <Research
                key={reading + attempt}
                domain={reading}
                resume={submitted === undefined ? resume : ""}
              />
            ) : (
              <StoryPreview domain={domain} />
            )}
          </div>
          <Bands />
          <WhatsInside />
        </main>
      )}
      <footer className="border-t border-black/10 bg-beige">
        <div className="page-width flex items-center justify-between gap-4 py-9 text-sm text-secondary">
          <Wordmark />
          <p>© 2026 Olostep</p>
        </div>
      </footer>
    </div>
  );
}

// Concepts we're trying out. The bar sits above the site and isn't part of either experience.
const EXPERIMENTS = [
  { id: "wrapped", label: "Wrapped" },
  { id: "ads", label: "Ad Transparency" },
  { id: "hits", label: "Greatest Hits" },
  { id: "pack", label: "Holo Pack" },
] as const;
type Experiment = (typeof EXPERIMENTS)[number]["id"];

// Polls the server's commit and reloads the page once a different one is live.
function useLiveVersion() {
  const [version, setVersion] = useState<Version | null>(null);
  useEffect(() => {
    let first = "";
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function poll() {
      try {
        const res = await fetch("/api/version", {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const next = (await res.json()) as Version;
          if (first && next.hash !== first) return location.reload();
          first = next.hash;
          if (!stopped) setVersion(next);
        }
      } catch {
        // Restarting or offline: try again next round.
      }
      if (!stopped) timer = setTimeout(() => void poll(), 10_000);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  return version;
}

function ExperimentsBar({
  value,
  onChange,
}: {
  value: Experiment;
  onChange: (id: Experiment) => void;
}) {
  const version = useLiveVersion();
  return (
    <div className="bg-[#0a2540] text-white">
      <div className="page-width flex h-9 items-center gap-3 text-xs">
        <span className="shrink-0 font-mono tracking-wider text-white/60 uppercase max-sm:hidden">
          Experiments
        </span>
        {/* Scrolls sideways on narrow screens instead of widening the page. */}
        <div
          role="group"
          aria-label="Experiments"
          className="flex min-w-0 gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]"
        >
          {EXPERIMENTS.map((experiment) => (
            <button
              key={experiment.id}
              type="button"
              aria-pressed={value === experiment.id}
              onClick={() => onChange(experiment.id)}
              className={
                value === experiment.id
                  ? "shrink-0 cursor-pointer rounded-full bg-white px-2.5 py-0.5 text-[#0a2540]"
                  : "shrink-0 cursor-pointer rounded-full px-2.5 py-0.5 text-white/80 hover:bg-white/10"
              }
            >
              {experiment.label}
            </button>
          ))}
        </div>
        {version && (
          <p className="ml-auto min-w-0 shrink-0 truncate font-mono text-white/60 max-sm:max-w-[30%]">
            <span className="sr-only">Last push: </span>
            {version.hash} · {version.author}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Submit moment: ink blooms across paper in brand blues, drifts and turns slowly,
 * the domain floats up, then the wash fades back to the page. Loose and unhurried.
 */
function Wash({ domain, onDone }: { domain: string; onDone: () => void }) {
  return (
    <div
      aria-hidden
      className="wash"
      onAnimationEnd={(event) => {
        if (event.animationName === "wash-out") onDone();
      }}
    >
      <div className="wash-paper" />
      {INK.map((ink, i) => (
        <div key={i} className="wash-ink" style={ink as CSSProperties} />
      ))}
      <div className="wash-grain" />
      <p className="wash-text font-display">
        {domain}
        <span>2026, wrapped.</span>
      </p>
    </div>
  );
}

// Each drop: colour, size, offset from centre, start delay, how far it turns while it drifts.
const INK = [
  {
    "--c": "#1369e6",
    "--s": "110vmax",
    "--x": "-16vw",
    "--y": "8vh",
    "--d": "0ms",
    "--r": "38deg",
  },
  {
    "--c": "#7fb0ff",
    "--s": "80vmax",
    "--x": "24vw",
    "--y": "-16vh",
    "--d": "180ms",
    "--r": "-52deg",
  },
  {
    "--c": "#b9d6ff",
    "--s": "70vmax",
    "--x": "6vw",
    "--y": "24vh",
    "--d": "340ms",
    "--r": "64deg",
  },
  {
    "--c": "#0b3a8c",
    "--s": "52vmax",
    "--x": "-3vw",
    "--y": "-2vh",
    "--d": "560ms",
    "--r": "-28deg",
  },
];

function Wordmark({ className = "w-23 sm:w-27" }: { className?: string }) {
  return (
    <a href="https://www.olostep.com">
      <Image
        src="/olostep-wordmark-navy.svg"
        alt="Olostep"
        width={341}
        height={102}
        className={className}
      />
    </a>
  );
}

function Arrow({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  );
}

function Globe({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="12" cy="12" r="10" />
      <ellipse cx="12" cy="12" rx="4.5" ry="10" />
      <path d="M2 12h20" />
    </svg>
  );
}

function subscribeToMotion(notify: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function StoryPreview({ domain }: { domain: string }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState<boolean | null>(null);
  const reduced = useSyncExternalStore(
    subscribeToMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
  const playing = !(paused ?? reduced);
  const slide = SLIDES[index] ?? "intro";

  function step(direction: number) {
    setIndex((i) => (i + direction + SLIDES.length) % SLIDES.length);
  }

  return (
    <section className="preview" aria-label="Story preview">
      <div className="deck">
        <div aria-hidden className="poster poster-back">
          <RibbonArt />
        </div>
        <div aria-hidden className="poster poster-middle">
          <Burst />
        </div>
        <div className="poster poster-front">
          <div className="absolute inset-x-[7%] top-[4%] z-10">
            <div className="flex gap-1">
              {SLIDES.map((name, i) => (
                <div
                  key={name}
                  className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
                >
                  {i <= index && (
                    <div
                      key={index}
                      className={
                        i === index
                          ? "story-fill h-full bg-white"
                          : "h-full bg-white"
                      }
                      style={{
                        animationDuration: STORY_MS + "ms",
                        animationPlayState: playing ? "running" : "paused",
                      }}
                      onAnimationEnd={i === index ? () => step(1) : undefined}
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="mt-[5%] flex items-center justify-between">
              <Image
                src="/olostep-wordmark-white.svg"
                width={341}
                height={102}
                alt="Olostep"
                className="w-[27%]"
              />
              <button
                type="button"
                className="-m-2.5 grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/15"
                aria-label={playing ? "Pause story" : "Play story"}
                onClick={() => setPaused(playing)}
              >
                <svg
                  aria-hidden
                  className="size-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    d={
                      playing
                        ? "M5 3h3.5v14H5zm7 0h3.5v14H12z"
                        : "M5 2l12 8-12 8z"
                    }
                  />
                </svg>
              </button>
            </div>
          </div>

          <SlideView key={slide} slide={slide} />
          <p className="absolute inset-x-[8%] bottom-[5%] flex items-center gap-2 text-[5cqw]">
            <Globe className="size-[5.5cqw] shrink-0" />
            <span className="truncate">{domain}</span>
          </p>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            className="absolute inset-y-[16%] left-0 w-1/3 cursor-w-resize"
            onClick={() => step(-1)}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            className="absolute inset-y-[16%] right-0 w-2/3 cursor-e-resize"
            onClick={() => step(1)}
          />
        </div>
      </div>
      <div className="mt-8 flex h-9 items-center justify-center gap-3 text-sm text-secondary">
        <button
          type="button"
          aria-label="Previous story"
          className="story-button"
          onClick={() => step(-1)}
        >
          <Arrow className="size-4.5 rotate-180" />
        </button>
        Sample story
        <button
          type="button"
          aria-label="Next story"
          className="story-button"
          onClick={() => step(1)}
        >
          <Arrow className="size-4.5" />
        </button>
      </div>
    </section>
  );
}

// A sheaf of parallel curves folds over itself like a piece of ribbon.
function RibbonArt() {
  return (
    <svg
      viewBox="0 0 320 245"
      className="w-full"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      {Array.from({ length: 32 }, (_, i) => {
        const t = i / 31;
        return (
          <path
            key={i}
            d={`M -10 ${120 + 130 * t}
                C 100 ${-25 + 190 * t}, ${270 - 100 * t} ${15 + 30 * t}, ${220 - 115 * t} ${125 + 20 * t}
                S 280 ${265 - 100 * t}, 350 ${95 - 80 * t}`}
          />
        );
      })}
    </svg>
  );
}

function Burst() {
  return (
    <svg
      viewBox="-50 -50 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      aria-hidden
    >
      {Array.from({ length: 16 }, (_, i) => (
        <path key={i} transform={`rotate(${i * 22.5})`} d="M0 0V-50" />
      ))}
    </svg>
  );
}

function SlideView({ slide }: { slide: Slide }) {
  switch (slide) {
    case "intro":
      return (
        <>
          <div className="absolute top-[16%] left-[7%] font-display leading-[0.93]">
            <p className="text-[35cqw] tracking-[-0.075em]">2026</p>
            <p className="ml-[1.5%] text-[15cqw] tracking-[-0.055em]">
              Wrapped
            </p>
          </div>
          <div className="absolute top-[47%] w-full origin-top scale-y-[0.82]">
            <RibbonArt />
          </div>
        </>
      );
    case "team":
      return (
        <div className="story-body">
          <p>Your team grew</p>
          <p className="stat">4.2×</p>
          <div
            className="my-[6%] flex h-[29cqw] items-end gap-[1.5cqw]"
            aria-hidden
          >
            {[14, 18, 22, 30, 38, 44, 58, 70, 82, 100].map((h, i) => (
              <span
                key={h}
                className="bar-grow flex-1 bg-white"
                style={{
                  height: h + "%",
                  opacity: 0.4 + i * 0.065,
                  animationDelay: i * 60 + "ms",
                }}
              />
            ))}
          </div>
          <p className="caption">
            From 9 to 38 people. Lunch now takes a spreadsheet.
          </p>
        </div>
      );
    case "shipped":
      return (
        <div className="story-body">
          <p>You shipped</p>
          <p className="stat">31</p>
          <p>new features.</p>
          <div className="absolute top-[15%] -right-[36%] w-[95%] text-white/25">
            <Burst />
          </div>
          <ul className="mt-[10%] text-[6cqw] tracking-tight">
            {["Dark mode", "Mobile app", "Single sign-on"].map((item) => (
              <li
                key={item}
                className="flex justify-between border-t border-white/40 py-[3%]"
              >
                {item}
                <span>↗</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "site":
      return (
        <div className="story-body">
          <p>
            Your website,
            <br />
            then and now.
          </p>
          <div className="relative mt-[12%] h-[75cqw]">
            {["January", "December"].map((month, i) => (
              <div
                key={month}
                className={`absolute w-4/5 overflow-hidden rounded-lg bg-white shadow-lg ${i ? "right-0 bottom-0 rotate-6" : "top-0 -rotate-6"}`}
              >
                <div className="flex items-center gap-1 bg-beige p-[4%] text-[4cqw] tracking-normal text-secondary">
                  ••• {month}
                </div>
                <div className="relative h-[32cqw] p-[7%] text-brand">
                  <div className="h-[3cqw] w-1/2 bg-current" />
                  <div className="mt-[4%] h-[3cqw] w-1/3 bg-current" />
                  <div className="mt-[7%] h-[5cqw] w-1/4 rounded-sm bg-current opacity-50" />
                  {i === 1 && (
                    <div className="absolute top-[8%] -right-[10%] w-1/2">
                      <Burst />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case "share":
      return (
        <div className="story-body">
          <p>2026 in numbers</p>
          <dl className="mt-[11%]">
            {[
              ["Team growth", "4.2×"],
              ["Features", "31"],
              ["Posts", "212"],
            ].map(([name, value]) => (
              <div
                key={name}
                className="flex items-baseline justify-between border-t border-white/40 py-[4%]"
              >
                <dt className="caption">{name}</dt>
                <dd className="text-[17cqw]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      );
  }
}

function Bands() {
  const topics = [
    "Product launches",
    "New hires",
    "Milestones",
    "Funding",
    "Partnerships",
    "Website changes",
  ];
  return (
    <div className="bands" aria-hidden>
      <div className="band band-back">
        <div className="marquee">
          {[0, 1].map((copy) => (
            <div className="band-row" key={copy}>
              {Array.from({ length: 8 }, (_, i) => (
                <span key={i} className="band-item">
                  <Globe className="size-[1em]" />
                  2026 Wrapped
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="band band-front">
        <div className="marquee">
          {[0, 1].map((copy) => (
            <div className="band-row" key={copy}>
              {topics.map((topic) => (
                <span key={topic} className="band-item">
                  <span className="w-[1em]">
                    <Burst />
                  </span>
                  {topic}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WhatsInside() {
  const chapters = [
    [
      "Who joined",
      "See how your team grew, from the first hire of the year to the newest face on LinkedIn.",
    ],
    [
      "What shipped",
      "Look back at the launches and quiet releases buried in your changelog.",
    ],
    [
      "What you said",
      "Revisit the posts your team shared on X and LinkedIn, including the predictions that didn’t age well.",
    ],
    [
      "How your site changed",
      "Compare archived snapshots of your homepage from January and December, side by side.",
    ],
  ];
  return (
    <section
      id="inside"
      className="page-width grid gap-10 py-18 md:grid-cols-2 md:py-28"
    >
      <div>
        <h2 className="max-w-[9em] font-display text-[clamp(2.6rem,4.5vw,4.5rem)] leading-[1.02] tracking-[-0.055em]">
          What’s in your Wrapped?
        </h2>
        <button
          type="button"
          className="mt-7 flex cursor-pointer items-center gap-2 text-brand hover:underline"
          onClick={() => {
            document.getElementById("domain")?.focus({ preventScroll: true });
            window.scrollTo({ top: 0 });
          }}
        >
          Wrap my year <Arrow className="size-5 -rotate-90" />
        </button>
      </div>
      <ol>
        {chapters.map(([title, body], i) => (
          <li
            key={title}
            className="flex gap-6 border-t border-black/15 py-6 sm:gap-10"
          >
            <span className="mt-1 text-sm text-brand">0{i + 1}</span>
            <div>
              <h3 className="font-display text-2xl tracking-tight">{title}</h3>
              <p className="mt-2 max-w-md leading-relaxed text-secondary">
                {body}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
