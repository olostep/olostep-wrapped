"use client";

// Experiment "Holo Pack": the company's year as a collectible card set. The
// company gets a holographic card, and submitting rips open a booster pack:
// each research task is a face-down card that flips when it finishes, and the
// findings come out as rare pulls.
import {
  type CSSProperties,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { JetBrains_Mono, Manrope, Syne } from "next/font/google";
import Image from "next/image";

import { type DnsResult, isDomain, normalizeDomain } from "../lib/domain";

import { type Run, useResearchRun } from "./research";

const syne = Syne({ subsets: ["latin"], variable: "--font-syne" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });
const jbmono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jbmono",
});

type Rarity = "common" | "rare" | "epic" | "legendary";

const RARITY: Record<
  Rarity,
  { label: string; frame: string; ink: string; stars: number }
> = {
  common: {
    label: "Common",
    frame: "linear-gradient(150deg,#8b90a6,#3a3d4d 55%,#6b7088)",
    ink: "#b9bdd0",
    stars: 1,
  },
  rare: {
    label: "Rare",
    frame: "linear-gradient(150deg,#7fa2ff,#2747c9 55%,#5ef3ff)",
    ink: "#8fb0ff",
    stars: 2,
  },
  epic: {
    label: "Epic",
    frame: "linear-gradient(150deg,#ff5ec4,#6a2bd9 55%,#b77bff)",
    ink: "#d39bff",
    stars: 3,
  },
  legendary: {
    label: "Legendary",
    frame: "linear-gradient(150deg,#fff1b0,#ffb020 40%,#ff7a2e 70%,#ffe27a)",
    ink: "#ffd65e",
    stars: 4,
  },
};

// Art colors for the company card, picked from the domain.
const SKIES = [
  ["#ff5ec4", "#5b2bff"],
  ["#5ef3ff", "#2747c9"],
  ["#c6ff5e", "#0f8f6b"],
  ["#ffd65e", "#ff5a3c"],
  ["#b77bff", "#ff5ec4"],
] as const;

function hash(value: string) {
  let h = 11;
  for (const char of value) h = (h * 33 + char.charCodeAt(0)) >>> 0;
  return h;
}

function delay(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

// Tilt and foil follow the pointer. Writes CSS variables, so it never re-renders.
function tiltHandlers(strength = 1) {
  return {
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "touch") return;
      const el = event.currentTarget;
      const box = el.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      el.classList.add("hp-live");
      el.style.setProperty("--rx", `${(0.5 - y) * 24 * strength}deg`);
      el.style.setProperty("--ry", `${(x - 0.5) * 28 * strength}deg`);
      el.style.setProperty("--px", `${x * 100}%`);
      el.style.setProperty("--py", `${y * 100}%`);
    },
    onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
      const el = event.currentTarget;
      el.classList.remove("hp-live");
      for (const name of ["--rx", "--ry", "--px", "--py"])
        el.style.removeProperty(name);
    },
  };
}

export default function HoloPack({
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
    setTimeout(() => {
      document
        .getElementById("hp-session")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 350);
  }

  const hint = error
    ? { text: error, tone: "text-[#ff6b6b]" }
    : reading
      ? {
          text: `Ripping the ${reading} pack. Pulls below ↓`,
          tone: "text-hp-gold",
        }
      : dnsState === "checking"
        ? { text: `Looking up ${preview}…`, tone: "text-white/45" }
        : dnsState === "ok"
          ? {
              text: `${preview} is live. Your card is ready.`,
              tone: "text-[#9dffb0]",
            }
          : dnsState === "fail"
            ? { text: `Can't find ${preview}. Typo?`, tone: "text-[#ff6b6b]" }
            : {
                text: "Free. No sign-up. One pack per domain.",
                tone: "text-white/45",
              };

  return (
    <div
      className={`${syne.variable} ${manrope.variable} ${jbmono.variable} relative min-h-dvh overflow-x-clip bg-[#07060d] font-holo-body text-white selection:bg-hp-gold selection:text-black`}
    >
      <Table />

      <header className="relative z-20">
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
            <span className="border-l border-white/20 pl-3 font-holo-mono text-xs tracking-[0.16em] text-white/65 uppercase">
              Holo Pack
            </span>
          </div>
          <a
            href="#hp-rarity"
            className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 font-holo-mono text-xs text-white/75 backdrop-blur transition-colors hover:border-hp-gold hover:text-hp-gold"
          >
            Rarity guide
          </a>
        </div>
      </header>

      <main className="relative z-10">
        <section className="mx-auto grid max-w-[1240px] items-center gap-16 px-5 pt-8 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:pt-12">
          <div className="min-w-0">
            <p
              className="hp-in inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1.5 font-holo-mono text-[11px] tracking-[0.14em] text-white/70 uppercase"
              style={delay(0)}
            >
              <Spark className="size-3 text-hp-gold" /> Series 2026 · Now
              opening
            </p>
            <h1 className="mt-6 font-holo-display text-[clamp(2.6rem,4.9vw,4.7rem)] leading-[0.95] font-extrabold tracking-[-0.03em]">
              <span className="hp-in block" style={delay(100)}>
                Pull your startup&apos;s
              </span>
              <span className="hp-in block" style={delay(220)}>
                <span className="hp-holo-text">2026</span> card.
              </span>
            </h1>
            <p
              className="hp-in mt-6 max-w-[31rem] text-lg leading-snug text-white/70"
              style={delay(420)}
            >
              Drop your domain. We read a year of launches, hires and posts,
              then mint it into a pack of cards worth flexing. Some pulls are
              rare. Some are roasts.
            </p>

            <form
              onSubmit={onSubmit}
              className="hp-in mt-9 max-w-[33rem]"
              style={delay(540)}
            >
              <label htmlFor="hp-domain" className="sr-only">
                Company domain
              </label>
              <div className="hp-plate rounded-[20px] p-[1.5px]">
                <div className="flex items-center gap-2 rounded-[19px] bg-[#0e0c18]/95 p-2 pl-5 backdrop-blur">
                  <input
                    id="hp-domain"
                    value={raw}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    inputMode="url"
                    spellCheck={false}
                    placeholder="yourcompany.com"
                    aria-describedby="hp-hint"
                    aria-invalid={!!error}
                    onChange={(event) => {
                      setTyped(event.target.value);
                      if (error) setError("");
                      if (reading) {
                        history.replaceState(null, "", "/?exp=pack");
                        setSubmitted(null);
                      }
                    }}
                    className="min-w-0 flex-1 bg-transparent py-3 font-holo-display text-xl font-bold outline-none placeholder:text-white/25 sm:text-2xl"
                  />
                  <span
                    aria-hidden
                    className={`size-2 shrink-0 rounded-full ${
                      dnsState === "ok"
                        ? "bg-[#9dffb0] shadow-[0_0_10px_#9dffb0]"
                        : dnsState === "fail"
                          ? "bg-[#ff6b6b]"
                          : dnsState === "checking"
                            ? "animate-pulse bg-white/40"
                            : "bg-transparent"
                    }`}
                  />
                  <button
                    type="submit"
                    className="group relative shrink-0 cursor-pointer overflow-hidden rounded-[14px] bg-[linear-gradient(135deg,#fff1b0,#ffb020_45%,#ff7a2e)] px-5 py-3.5 font-holo-display text-base font-extrabold text-black transition-transform hover:scale-[1.03] active:scale-95 sm:px-6"
                  >
                    <span className="relative z-10 flex items-center gap-2">
                      Rip the pack
                      <Spark className="size-4 transition-transform duration-500 group-hover:rotate-180" />
                    </span>
                    <span className="hp-sweep absolute inset-0" />
                  </button>
                </div>
              </div>
              <p
                id="hp-hint"
                aria-live="polite"
                className={`mt-3.5 pl-2 font-holo-mono text-xs wrap-anywhere ${hint.tone}`}
              >
                {hint.text}
              </p>
            </form>
          </div>

          <HeroStack domain={domain} />
        </section>

        <section
          id="hp-session"
          className="mx-auto max-w-[1240px] scroll-mt-4 px-5 pb-24 sm:px-8"
        >
          {reading ? (
            <Opening
              key={reading + attempt}
              domain={reading}
              resume={submitted === undefined ? resume : ""}
            />
          ) : (
            <SampleSet />
          )}
        </section>

        <RarityGuide />
      </main>

      <footer className="relative z-10 border-t border-white/8">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-8 font-holo-mono text-xs text-white/45 sm:px-8">
          <Image
            src="/olostep-wordmark-white.svg"
            alt="Olostep"
            width={341}
            height={102}
            className="w-24 opacity-80"
          />
          <p>Olostep Set 2026 · Minted from the public web · © 2026 Olostep</p>
        </div>
      </footer>
    </div>
  );
}

/* ---------- Background: a dark table with cards lying around ---------- */

function Table() {
  const strays = [
    { left: "4%", top: "62%", r: -24, d: 0 },
    { left: "38%", top: "88%", r: 14, d: 1.5 },
    { left: "86%", top: "70%", r: 32, d: 3 },
    { left: "58%", top: "-6%", r: -12, d: 2 },
    { left: "-3%", top: "8%", r: 18, d: 4 },
  ];
  const sparks = Array.from({ length: 18 }, (_, i) => ({
    left: `${(i * 53) % 100}%`,
    top: `${(i * 37 + 11) % 100}%`,
    size: 6 + ((i * 7) % 10),
    d: (i * 0.37) % 3,
  }));
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_70%_20%,#241a4a_0%,transparent_60%),radial-gradient(ellipse_60%_50%_at_10%_90%,#3a1430_0%,transparent_60%)]" />
      {strays.map((s, i) => (
        <div
          key={i}
          className="hp-drift absolute w-40 opacity-25 blur-[1.5px] sm:w-52"
          style={
            {
              left: s.left,
              top: s.top,
              "--r": `${s.r}deg`,
              animationDelay: `${s.d}s`,
            } as CSSProperties
          }
        >
          <CardBack />
        </div>
      ))}
      {sparks.map((s, i) => (
        <Spark
          key={i}
          className="hp-twinkle absolute text-white"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            animationDelay: `${s.d}s`,
          }}
        />
      ))}
    </div>
  );
}

function Spark({
  className = "",
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} aria-hidden>
      <path
        fill="currentColor"
        d="M12 0c.6 6.4 5 11.4 12 12-7 .6-11.4 5.6-12 12-.6-6.4-5-11.4-12-12 7-.6 11.4-5.6 12-12z"
      />
    </svg>
  );
}

/* ---------- Cards ---------- */

function Frame({
  rarity,
  foil = false,
  className = "",
  children,
}: {
  rarity: Rarity;
  foil?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`relative aspect-[5/7] rounded-[6.5%/4.6%] p-[2.6%] shadow-[0_30px_60px_-25px_rgba(0,0,0,0.9)] ${className}`}
      style={{ background: RARITY[rarity].frame }}
    >
      <div className="relative size-full overflow-hidden rounded-[5%/3.6%] bg-[#100e1b] [container-type:inline-size]">
        {children}
        {foil && (
          <>
            <span className="hp-foil pointer-events-none absolute inset-0 z-10" />
            <span className="hp-glare pointer-events-none absolute inset-0 z-10" />
          </>
        )}
      </div>
    </div>
  );
}

function CardBack() {
  return (
    <div className="relative aspect-[5/7] rounded-[6.5%/4.6%] bg-[linear-gradient(150deg,#3b2a8f,#14102e)] p-[2.6%] shadow-[0_20px_40px_-20px_rgba(0,0,0,0.9)]">
      <div className="hp-back-pattern relative grid size-full place-items-center overflow-hidden rounded-[5%/3.6%] [container-type:inline-size]">
        <div className="grid size-[46cqw] rotate-45 place-items-center rounded-[18%] border-[1.5cqw] border-white/70 bg-[#14102e]">
          <span className="-rotate-45 font-holo-display text-[13cqw] font-extrabold text-white">
            O
          </span>
        </div>
        <span className="absolute bottom-[6%] font-holo-mono text-[5cqw] tracking-[0.3em] text-white/60">
          2026
        </span>
      </div>
    </div>
  );
}

function Stars({ count, color }: { count: number; color: string }) {
  return (
    <span
      className="flex gap-[1cqw]"
      style={{ color }}
      aria-label={`${count} stars`}
    >
      {Array.from({ length: count }, (_, i) => (
        <Spark key={i} className="size-[4.4cqw]" />
      ))}
    </span>
  );
}

function HeroStack({ domain }: { domain: string }) {
  const tilt = tiltHandlers();
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="relative mx-auto w-full max-w-[22rem] [perspective:1200px] sm:max-w-[24rem]">
      <div
        className="hp-deal absolute inset-0 -translate-x-[22%] translate-y-[3%] -rotate-[13deg] opacity-80"
        style={delay(150)}
      >
        <Frame rarity="epic">
          <SampleFace
            rarity="epic"
            title="SOC 2 Type II"
            source="Changelog"
            line="Six months of screenshots. Worth it."
          />
        </Frame>
      </div>
      <div
        className="hp-deal absolute inset-0 translate-x-[22%] translate-y-[4%] rotate-[11deg] opacity-80"
        style={delay(280)}
      >
        <CardBack />
      </div>
      <div className="hp-deal relative" style={delay(420)}>
        <div
          onPointerMove={tilt.onPointerMove}
          onPointerLeave={tilt.onPointerLeave}
          className="hp-tilt hp-idle relative"
        >
          <button
            type="button"
            aria-label={flipped ? "Show the card front" : "Flip the card"}
            onClick={() => setFlipped((f) => !f)}
            className={`hp-flip block w-full cursor-pointer text-left ${flipped ? "hp-flipped" : ""}`}
          >
            <div className="hp-face">
              <Frame rarity="legendary" foil>
                <CompanyFace domain={domain} />
              </Frame>
            </div>
            <div className="hp-face hp-face-back absolute inset-0">
              <CardBack />
            </div>
          </button>
        </div>
      </div>
      <p className="relative z-10 mt-14 text-center font-holo-mono text-[11px] tracking-[0.14em] text-white/40 uppercase">
        Sample card · tilt it, click to flip
      </p>
    </div>
  );
}

function CompanyFace({ domain }: { domain: string }) {
  const h = hash(domain);
  const [a, b] = SKIES[h % SKIES.length] ?? SKIES[0];
  const sides = 3 + (h % 5);
  const letter = (domain[0] ?? "y").toUpperCase();
  const poly = (r: number, turn: number) =>
    Array.from({ length: sides }, (_, i) => {
      const t = (i / sides) * Math.PI * 2 + turn;
      return `${50 + r * Math.cos(t)},${50 + r * Math.sin(t)}`;
    }).join(" ");
  const stats: [string, number][] = [
    ["Ship", 92],
    ["Hire", 88],
    ["Hype", 97],
    ["Pivot", 41],
  ];
  return (
    <div className="flex size-full flex-col p-[5.5cqw] text-white">
      <div className="flex items-start justify-between gap-[3cqw]">
        <p
          className="min-w-0 truncate font-holo-display leading-none font-extrabold"
          style={{
            fontSize:
              domain.length > 16
                ? "5cqw"
                : domain.length > 10
                  ? "6.2cqw"
                  : "8.4cqw",
          }}
        >
          {domain}
        </p>
        <span className="shrink-0 rounded-full bg-white/12 px-[2.4cqw] py-[0.8cqw] font-holo-mono text-[3.6cqw]">
          2026
        </span>
      </div>
      <div className="mt-[2cqw] flex items-center justify-between font-holo-mono text-[3.4cqw] tracking-[0.12em] text-hp-gold uppercase">
        <span>Legendary · Startup</span>
        <Stars count={4} color="#ffd65e" />
      </div>

      <div
        className="relative mt-[3cqw] aspect-[4/3] overflow-hidden rounded-[2.4cqw] border border-white/15"
        style={{
          background: `radial-gradient(circle at 30% 20%, ${a}, ${b} 70%, #100e1b)`,
        }}
      >
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 size-full"
          aria-hidden
        >
          <g className="hp-turn">
            <polygon
              points={poly(44, 0)}
              fill="none"
              stroke="white"
              strokeOpacity="0.35"
              strokeWidth="0.8"
            />
            <polygon
              points={poly(34, Math.PI / sides)}
              fill="none"
              stroke="white"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
          </g>
          <g className="hp-turn-rev">
            <polygon
              points={poly(24, 0)}
              fill="white"
              fillOpacity="0.12"
              stroke="white"
              strokeWidth="1.2"
            />
          </g>
        </svg>
        <span className="absolute inset-0 grid place-items-center font-holo-display text-[30cqw] leading-none font-extrabold text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
          {letter}
        </span>
      </div>

      <div className="mt-[3.5cqw] space-y-[2.4cqw]">
        <Move
          name="Ship it"
          value="31"
          text="31 releases. The changelog needs a nap."
        />
        <Move
          name="Hiring spree"
          value="4.2×"
          text="9 → 38 people. Lunch is a spreadsheet now."
        />
      </div>

      <div className="mt-auto grid grid-cols-2 gap-x-[4cqw] gap-y-[1.6cqw] pt-[3cqw]">
        {stats.map(([name, value]) => (
          <div
            key={name}
            className="font-holo-mono text-[3.2cqw] text-white/70 uppercase"
          >
            <div className="flex justify-between">
              <span>{name}</span>
              <span className="text-white">{value}</span>
            </div>
            <div className="mt-[0.8cqw] h-[1cqw] overflow-hidden rounded-full bg-white/10">
              <div
                className="hp-bar h-full rounded-full bg-[linear-gradient(90deg,#ffd65e,#ff7a2e)]"
                style={{ width: `${value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-[3cqw] flex justify-between font-holo-mono text-[2.8cqw] text-white/40 uppercase">
        <span>Olostep set 2026</span>
        <span>#001 · sample</span>
      </p>
    </div>
  );
}

function Move({
  name,
  value,
  text,
}: {
  name: string;
  value: string;
  text: string;
}) {
  return (
    <div className="border-t border-white/12 pt-[2cqw]">
      <div className="flex items-baseline justify-between">
        <span className="font-holo-display text-[5cqw] font-bold">{name}</span>
        <span className="font-holo-display text-[6cqw] font-extrabold text-hp-gold">
          {value}
        </span>
      </div>
      <p className="text-[3.4cqw] leading-snug text-white/60">{text}</p>
    </div>
  );
}

function SampleFace({
  rarity,
  title,
  source,
  line,
}: {
  rarity: Rarity;
  title: string;
  source: string;
  line: string;
}) {
  const r = RARITY[rarity];
  return (
    <div className="flex size-full flex-col p-[7cqw]">
      <div
        className="flex items-center justify-between font-holo-mono text-[4cqw] tracking-[0.12em] uppercase"
        style={{ color: r.ink }}
      >
        <span>{r.label}</span>
        <Stars count={r.stars} color={r.ink} />
      </div>
      <div
        className="relative mt-[5cqw] grid aspect-square place-items-center overflow-hidden rounded-[3cqw]"
        style={{ background: r.frame }}
      >
        <Spark className="hp-turn size-[40%] text-white/90" />
      </div>
      <p className="mt-[6cqw] font-holo-display text-[9.5cqw] leading-[0.95] font-extrabold">
        {title}
      </p>
      <p className="mt-[3cqw] text-[4.2cqw] leading-snug text-white/60">
        {line}
      </p>
      <p className="mt-auto font-holo-mono text-[3.6cqw] text-white/40 uppercase">
        Source · {source}
      </p>
    </div>
  );
}

/* ---------- Sample set (before a domain is submitted) ---------- */

const SAMPLES: {
  rarity: Rarity;
  title: string;
  source: string;
  line: string;
}[] = [
  {
    rarity: "common",
    title: "First Hire Named Alex",
    source: "LinkedIn",
    line: "There are now three Alexes. Use last names.",
  },
  {
    rarity: "rare",
    title: "Dark Mode, Finally",
    source: "Changelog",
    line: "Most-requested feature since 2023. You did it.",
  },
  {
    rarity: "epic",
    title: "The Quiet Pivot",
    source: "Posts on X",
    line: "Same logo, new market. Nobody noticed. Respect.",
  },
  {
    rarity: "legendary",
    title: "Homepage Glow-Up",
    source: "Web archive, Jan vs Dec",
    line: "January: stock photos. December: a whole vibe.",
  },
];

function SampleSet() {
  return (
    <div>
      <SectionHead
        kicker="The 2026 set"
        title="Four of the cards you could pull"
        note="Every card in your pack is written from what your company actually posted, shipped and changed this year."
      />
      <div className="mt-14 grid grid-cols-2 gap-5 md:flex md:justify-center md:gap-0">
        {SAMPLES.map((card, i) => (
          <FanCard key={card.title} index={i} count={SAMPLES.length}>
            <Frame rarity={card.rarity} foil={card.rarity !== "common"}>
              <SampleFace {...card} />
            </Frame>
          </FanCard>
        ))}
      </div>
    </div>
  );
}

function FanCard({
  index,
  count,
  children,
}: {
  index: number;
  count: number;
  children: ReactNode;
}) {
  const tilt = tiltHandlers(0.7);
  const spread = index - (count - 1) / 2;
  return (
    <div
      className="hp-fan md:-mx-4 md:w-60 lg:w-64"
      style={
        {
          "--fan-r": `${spread * 7}deg`,
          "--fan-y": `${Math.abs(spread) * 14}px`,
          zIndex: index,
        } as CSSProperties
      }
    >
      <div
        onPointerMove={tilt.onPointerMove}
        onPointerLeave={tilt.onPointerLeave}
        className="hp-tilt"
      >
        {children}
      </div>
    </div>
  );
}

function SectionHead({
  kicker,
  title,
  note,
}: {
  kicker: string;
  title: ReactNode;
  note: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="min-w-0">
        <p className="font-holo-mono text-xs tracking-[0.18em] text-hp-gold uppercase">
          {kicker}
        </p>
        <h2 className="mt-3 max-w-[16ch] font-holo-display text-[clamp(2.2rem,4.6vw,3.8rem)] leading-[0.95] font-extrabold tracking-[-0.02em] break-words">
          {title}
        </h2>
      </div>
      <p className="max-w-sm text-white/60">{note}</p>
    </div>
  );
}

/* ---------- Live research, as opening the pack ---------- */

const STAGES: Record<string, string> = {
  queued: "Shuffling the deck",
  resolve: "Finding your company",
  dispatch: "Pulling cards",
  "review-gaps": "Chasing rare pulls",
  verify: "Grading the cards",
  write: "Sleeving your set",
  done: "Set complete",
  failed: "Pack jammed",
};

function rarityOf(findings: number): Rarity {
  if (findings >= 12) return "legendary";
  if (findings >= 7) return "epic";
  if (findings >= 3) return "rare";
  return "common";
}

function hostname(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function Opening({ domain, resume }: { domain: string; resume: string }) {
  const { run, error, retry } = useResearchRun(domain, resume, { exp: "pack" });
  const tasks = run?.tasks ?? [];
  const pulled = tasks.filter(
    (t) => t.status === "done" || t.status === "failed",
  ).length;
  const findings = tasks.reduce((sum, t) => sum + t.findings, 0);
  const complete = run?.result === "complete";
  const title = error
    ? "Pack jammed"
    : complete
      ? `${run.company}, the 2026 set`
      : run?.result === "insufficient-evidence"
        ? "Not enough cards"
        : (STAGES[run?.stage ?? "queued"] ?? "Pulling cards");

  return (
    <div>
      <div className="grid items-center gap-12 lg:grid-cols-[240px_minmax(0,1fr)]">
        <Pack domain={domain} />
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-holo-mono text-xs tracking-[0.16em] text-hp-gold uppercase">
            {complete ? (
              <>
                <Spark className="size-3.5" /> Set complete
              </>
            ) : (
              <>
                <span className="size-2 animate-pulse rounded-full bg-hp-gold" />
                Opening · {run?.domain ?? domain}
              </>
            )}
          </p>
          <h2
            aria-live="polite"
            className="mt-3 font-holo-display text-[clamp(2.4rem,5.4vw,4.4rem)] leading-[0.95] font-extrabold tracking-[-0.02em] break-words"
          >
            {title}
          </h2>
          {run && (
            <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 font-holo-mono text-xs text-white/55 uppercase">
              <Meta label="Pulled" value={`${pulled}/${tasks.length}`} />
              <Meta label="Findings" value={String(findings)} />
              <Meta label="Pages" value={String(run.pages)} />
              <Meta label="Sites" value={String(run.sites)} />
            </dl>
          )}
          {error && (
            <div className="mt-5 flex items-center gap-4">
              <p className="text-[#ff6b6b]">{error}</p>
              <button
                type="button"
                onClick={retry}
                className="cursor-pointer rounded-xl bg-white px-4 py-2 font-holo-display text-sm font-bold text-black hover:bg-hp-gold"
              >
                Try another pack
              </button>
            </div>
          )}
          {run?.reason && (
            <p className="mt-4 max-w-2xl text-white/60">{run.reason}</p>
          )}
          <Pulls tasks={tasks} loading={!run && !error} />
        </div>
      </div>

      {run && run.cards.length > 0 && (
        <div className="mt-20">
          <p className="font-holo-mono text-xs tracking-[0.18em] text-hp-gold uppercase">
            Your pulls
          </p>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {run.cards.map((card, i) => {
              const rarity: Rarity =
                i === 0 ? "legendary" : i % 3 === 1 ? "epic" : "rare";
              return (
                <div key={i} className="hp-reveal" style={delay(i * 160)}>
                  <ResultCard rarity={rarity} card={card} n={i + 1} />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ResultCard({
  rarity,
  card,
  n,
}: {
  rarity: Rarity;
  card: Run["cards"][number];
  n: number;
}) {
  const tilt = tiltHandlers(0.6);
  const r = RARITY[rarity];
  return (
    <div
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      className="hp-tilt"
    >
      <Frame rarity={rarity} foil className="aspect-auto min-h-[26rem]">
        <div className="flex h-full min-h-[24rem] flex-col p-6">
          <div
            className="flex items-center justify-between font-holo-mono text-xs tracking-[0.12em] uppercase"
            style={{ color: r.ink }}
          >
            <span>
              {r.label} · #{String(n).padStart(3, "0")}
            </span>
            <span className="flex gap-1">
              {Array.from({ length: r.stars }, (_, i) => (
                <Spark key={i} className="size-3.5" />
              ))}
            </span>
          </div>
          <h3 className="mt-6 font-holo-display text-3xl leading-[1] font-extrabold break-words">
            {card.headline}
          </h3>
          <p className="mt-4 text-white/70">{card.copy}</p>
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-6">
            {card.sources.map((url, k) => (
              <a
                key={k}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="relative z-20 font-holo-mono text-xs break-all text-white/45 underline-offset-4 hover:text-hp-gold hover:underline"
              >
                {hostname(url)} ↗
              </a>
            ))}
          </div>
        </div>
      </Frame>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="mt-1 font-holo-display text-3xl font-extrabold text-white normal-case">
        {value}
      </dd>
    </div>
  );
}

function Pack({ domain }: { domain: string }) {
  return (
    <div className="relative mx-auto w-[200px] sm:w-[220px]">
      {/* Cards rising out of the opened pack */}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="hp-rise absolute inset-x-[8%] top-[6%]"
          style={
            {
              "--to-y": `${-38 - i * 10}%`,
              "--to-r": `${(i - 1) * 9}deg`,
              animationDelay: `${700 + i * 160}ms`,
            } as CSSProperties
          }
        >
          <CardBack />
        </div>
      ))}
      <div className="hp-pack-body relative aspect-[5/7.4] overflow-hidden rounded-[10px]">
        <span className="hp-crimp absolute inset-x-0 bottom-0 h-[6%]" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
          <Image
            src="/olostep-wordmark-white.svg"
            alt=""
            width={341}
            height={102}
            className="w-24 drop-shadow"
          />
          <p className="font-holo-display text-4xl leading-none font-extrabold drop-shadow">
            2026
          </p>
          <p className="font-holo-mono text-[10px] tracking-[0.2em] uppercase">
            Booster pack
          </p>
          <p className="mt-2 max-w-full truncate rounded-full bg-black/35 px-3 py-1 font-holo-mono text-[11px]">
            {domain}
          </p>
          <p className="mt-3 font-holo-mono text-[9px] tracking-[0.14em] text-white/80 uppercase">
            Holo guaranteed
          </p>
        </div>
        <span className="hp-foil-static pointer-events-none absolute inset-0" />
      </div>
      {/* The strip that tears off */}
      <div className="hp-tear absolute inset-x-0 top-0 h-[12%] overflow-hidden rounded-t-[10px]">
        <div className="hp-pack-body size-full">
          <span className="hp-crimp absolute inset-x-0 top-0 h-1/2" />
        </div>
      </div>
    </div>
  );
}

// One face-down card per research task. It flips when the task finishes.
function Pulls({ tasks, loading }: { tasks: Run["tasks"]; loading: boolean }) {
  const slots = loading
    ? Array.from({ length: 6 }, (_, i) => ({
        id: `wait-${i}`,
        agent: "",
        status: "queued",
        findings: 0,
        question: null as string | null,
      }))
    : tasks;
  if (slots.length === 0) return null;
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      {slots.map((t, i) => {
        const done = t.status === "done";
        const failed = t.status === "failed";
        const running = t.status === "running";
        const rarity = rarityOf(t.findings);
        const r = RARITY[rarity];
        return (
          <div
            key={t.id}
            title={t.question ?? undefined}
            className="hp-in w-[5.4rem] [perspective:600px] sm:w-24"
            style={delay(i * 60)}
          >
            <div
              className={`hp-flip relative ${done || failed ? "hp-flipped" : ""}`}
            >
              <div className={`hp-face ${running ? "hp-glow" : ""}`}>
                <div className="relative">
                  <CardBack />
                  {running && (
                    <span className="hp-shimmer absolute inset-0 rounded-[6.5%/4.6%]" />
                  )}
                </div>
              </div>
              <div className="hp-face hp-face-back absolute inset-0">
                <Frame
                  rarity={failed ? "common" : rarity}
                  foil={!failed && rarity !== "common"}
                >
                  <div className="flex size-full flex-col items-center justify-center p-[8cqw] text-center">
                    <span
                      className="font-holo-display text-[26cqw] leading-none font-extrabold"
                      style={{ color: failed ? "#ff6b6b" : r.ink }}
                    >
                      {failed ? "×" : t.findings}
                    </span>
                    <span className="mt-[4cqw] w-full truncate font-holo-mono text-[10cqw] text-white/80 uppercase">
                      {t.agent}
                    </span>
                  </div>
                </Frame>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Rarity guide ---------- */

function RarityGuide() {
  const rows: [Rarity, string, string][] = [
    ["common", "Posts on X", "Founders and the team. They're everywhere."],
    ["rare", "LinkedIn", "Launches, hires and the humblebrags."],
    ["epic", "Changelog and launches", "Everything you shipped, counted."],
    [
      "legendary",
      "Your homepage, Jan vs Dec",
      "From the web archive. The card that travels.",
    ],
  ];
  return (
    <section
      id="hp-rarity"
      className="mx-auto max-w-[1240px] scroll-mt-4 px-5 pb-24 sm:px-8"
    >
      <SectionHead
        kicker="Rarity guide"
        title="Where every card comes from"
        note="Four sources, pulled from the public web by Olostep. Nothing is made up, and nothing comes from a template."
      />
      <ul className="mt-12 divide-y divide-white/8 border-y border-white/8">
        {rows.map(([rarity, source, line]) => {
          const r = RARITY[rarity];
          return (
            <li
              key={rarity}
              className="group grid grid-cols-[3rem_1fr] items-center gap-x-5 gap-y-1 py-6 sm:grid-cols-[3.5rem_12rem_1fr_auto]"
            >
              <span
                className="grid size-12 place-items-center rounded-xl transition-transform duration-500 group-hover:rotate-[20deg] group-hover:scale-110 sm:size-14"
                style={{ background: r.frame }}
              >
                <Spark className="size-5 text-white" />
              </span>
              <span
                className="font-holo-mono text-sm tracking-[0.14em] uppercase"
                style={{ color: r.ink }}
              >
                {r.label}
              </span>
              <span className="col-start-2 font-holo-display text-2xl font-bold sm:col-start-auto">
                {source}
              </span>
              <span className="col-start-2 text-white/55 sm:col-start-auto sm:text-right">
                {line}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-14 flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-white/10 bg-white/[0.03] p-8 sm:p-10">
        <p className="font-holo-display text-3xl font-extrabold sm:text-4xl">
          One pack per domain.{" "}
          <span className="hp-holo-text">Go rip yours.</span>
        </p>
        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            document
              .getElementById("hp-domain")
              ?.focus({ preventScroll: true });
          }}
          className="cursor-pointer rounded-2xl bg-white px-6 py-4 font-holo-display font-extrabold text-black transition-colors hover:bg-hp-gold"
        >
          Rip my pack ✦
        </button>
      </div>
    </section>
  );
}
