"use client";

import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";

import { type DnsResult, isDomain, normalizeDomain } from "../lib/domain";

const SOURCES = [
  { name: "X posts", detail: "founders and the team" },
  { name: "LinkedIn", detail: "launches, hires, wins" },
  { name: "Headcount", detail: "people and company search" },
  { name: "Changelog", detail: "everything you shipped" },
  { name: "Web archive", detail: "your site, Jan vs Dec" },
];

const STORY_MS = 3800;
const SLIDES = ["intro", "team", "shipped", "site", "share"] as const;
type Slide = (typeof SLIDES)[number];

type DnsStatus = "idle" | "checking" | "ok" | "fail";

function dnsHint(status: DnsStatus, domain: string) {
  switch (status) {
    case "idle":
      return {
        text: "Free. No login. Just the public record.",
        tone: "text-mute",
      };
    case "checking":
      return { text: `Checking ${domain}…`, tone: "text-mute" };
    case "ok":
      return { text: `✓ ${domain} is live`, tone: "text-lime" };
    case "fail":
      return { text: `Can't find ${domain}. Typo?`, tone: "text-pink" };
  }
}

const SPARKS = [
  "--lime",
  "--sky",
  "--violet",
  "--pink",
  "--orange",
  "--lime",
  "--sky",
  "--pink",
];

/** Green when the domain has an A record (with a burst), red when it doesn't. */
function DnsLight({ status }: { status: DnsStatus }) {
  const look = {
    idle: "bg-white/15",
    checking: "animate-pulse bg-mute",
    ok: "dns-burst pop bg-lime shadow-[0_0_12px_var(--lime)]",
    fail: "bg-pink shadow-[0_0_12px_var(--pink)]",
  }[status];
  return (
    <span
      aria-hidden
      className={`relative mr-1 inline-flex size-2.5 shrink-0 rounded-full ${look}`}
    >
      {status === "ok" &&
        SPARKS.map((color, i) => (
          <span
            key={i}
            className="spark"
            style={
              {
                background: `var(${color})`,
                "--a": `${i * 45}deg`,
              } as CSSProperties
            }
          />
        ))}
    </span>
  );
}

// ?domain=acme.com (or a full URL) fills the field and starts, so a link can target a site.
// Read as an external store: "" on the server, the real value once hydrated.
const noSubscribe = () => () => undefined;
function domainParam() {
  return new URLSearchParams(window.location.search).get("domain") ?? "";
}

function delay(ms: number): CSSProperties {
  return { animationDelay: `${ms}ms` };
}

export default function Home() {
  const fromUrl = useSyncExternalStore(noSubscribe, domainParam, () => "");
  const [typed, setRaw] = useState<string | null>(null); // null until they type
  const [error, setError] = useState("");
  // undefined until they type or submit: until then a valid ?domain= starts on its own.
  const [submitted, setReading] = useState<string | null>();
  const urlTarget = normalizeDomain(fromUrl);
  // A full URL in the link shows as its bare domain, next to the "https://" prefix.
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
    ? { text: error, tone: "text-pink" }
    : reading
      ? { text: `Reading the public record for ${reading}…`, tone: "text-mute" }
      : dnsHint(dnsStatus, preview);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = normalizeDomain(raw);
    if (!isDomain(next)) {
      setError("That needs to be a domain, like northwind.com");
      setReading(null);
      return;
    }
    setError("");
    setReading(next);
  }

  return (
    <div className="relative overflow-x-clip">
      {/* Aurora */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-0">
        <div className="blob blob-a -top-40 -left-32 size-[38rem] bg-violet" />
        <div className="blob blob-b top-20 right-[-12rem] size-[34rem] bg-pink" />
        <div className="blob blob-c top-[32rem] left-1/3 size-[28rem] bg-sky opacity-30" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage:
              "radial-gradient(ellipse 70% 60% at 50% 30%, #000 30%, transparent 75%)",
          }}
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-dvh max-w-7xl flex-col px-5 sm:px-8">
        <Header />

        <main className="grid flex-1 grid-cols-[minmax(0,1fr)] items-center gap-14 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-10 lg:py-4">
          <section>
            <p
              className="rise inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] text-chalk/80 uppercase backdrop-blur"
              style={delay(50)}
            >
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-70" />
                <span className="relative inline-flex size-2 rounded-full bg-lime" />
              </span>
              For founders · Seed → Series D
            </p>

            <h1 className="mt-6 font-display text-[2.9rem] leading-[0.88] font-extrabold tracking-[-0.045em] sm:text-[5.4rem] xl:text-[6.4rem]">
              <span className="rise block" style={delay(150)}>
                Your startup&apos;s
              </span>
              <span className="rise block" style={delay(280)}>
                year,{" "}
                <span className="text-flow inline-block pr-2 italic">
                  wrapped.
                </span>
              </span>
            </h1>

            <p
              className="rise mt-6 max-w-lg text-lg leading-snug text-chalk/70"
              style={delay(420)}
            >
              Drop your domain. We read everything your company, founders and
              team put on the public internet in 2026 and turn it into a story
              worth posting.{" "}
              <span className="text-chalk">
                A light roast. Still on your side.
              </span>
            </p>

            <form
              onSubmit={onSubmit}
              className="rise mt-10 max-w-xl"
              style={delay(560)}
            >
              <label htmlFor="domain" className="sr-only">
                Company domain
              </label>
              <div className="group relative">
                <div className="ring-glow absolute -inset-1 rounded-full opacity-0 transition-opacity duration-500 group-focus-within:opacity-50" />
                <div className="ring relative flex items-center gap-2 rounded-full p-1.5 pl-6">
                  <span className="hidden font-mono text-sm text-mute sm:block">
                    https://
                  </span>
                  <input
                    id="domain"
                    name="domain"
                    value={raw}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="northwind.com"
                    onChange={(event) => {
                      setRaw(event.target.value);
                      if (error) setError("");
                      if (reading) setReading(null);
                    }}
                    className="min-w-0 flex-1 bg-transparent py-3 font-display text-xl font-semibold tracking-tight text-chalk outline-none placeholder:text-chalk/25 sm:text-2xl"
                  />
                  <DnsLight status={dnsStatus} />
                  <button
                    type="submit"
                    className="group/btn relative shrink-0 overflow-hidden rounded-full bg-lime px-5 py-3.5 font-display text-base font-bold text-void transition-transform hover:scale-[1.04] active:scale-95 sm:px-7"
                  >
                    <span className="relative z-10 inline-flex items-center gap-2">
                      Wrap it
                      <span className="transition-transform group-hover/btn:translate-x-1">
                        →
                      </span>
                    </span>
                    <span className="shimmer absolute inset-0 opacity-0 transition-opacity group-hover/btn:opacity-100" />
                  </button>
                </div>
              </div>
              <p
                className={`mt-4 pl-6 font-mono text-xs ${hint.tone}`}
                aria-live="polite"
              >
                {hint.text}
              </p>
            </form>

            <div className="rise mt-12 flex flex-wrap gap-2" style={delay(700)}>
              {SOURCES.map((source) => (
                <span
                  key={source.name}
                  className="rounded-full border border-white/10 px-3 py-1 font-mono text-[11px] tracking-[0.12em] text-chalk/60 uppercase"
                >
                  {source.name}
                </span>
              ))}
            </div>
          </section>

          <div
            className="rise flex justify-center lg:justify-end"
            style={delay(350)}
          >
            <Phone
              domain={domain}
              reading={reading}
              ghost={!reading && !preview}
            />
          </div>
        </main>
      </div>

      <Bands />
      <WhatsInside />
      <Closer />
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="flex items-center justify-between py-6">
      <div className="flex items-center gap-3">
        <span className="relative grid size-9 place-items-center">
          <span className="spin-slow absolute inset-0 rounded-[30%] bg-[conic-gradient(from_0deg,var(--lime),var(--violet),var(--pink),var(--orange),var(--lime))]" />
          <span className="relative size-4 rounded-full bg-void" />
        </span>
        <p className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
          <Image
            src="/olostep-wordmark-white.svg"
            alt="Olostep"
            width={341}
            height={102}
            priority
            className="h-[1.3rem] w-auto translate-y-[0.12rem]"
          />
          <span className="text-mute">Wrapped</span>
        </p>
      </div>
      <p className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] text-chalk/70 uppercase backdrop-blur">
        2026 edition
      </p>
    </header>
  );
}

/* ---------- The phone with an autoplaying story ---------- */

function Phone({
  domain,
  reading,
  ghost,
}: {
  domain: string;
  reading: string | null;
  ghost: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || reading) return;
    const id = setTimeout(
      () => setIndex((i) => (i + 1) % SLIDES.length),
      STORY_MS,
    );
    return () => clearTimeout(id);
  }, [index, paused, reading]);

  const slide: Slide = SLIDES[index] ?? "intro";

  return (
    <div
      className="float relative"
      style={{ "--tilt": "2deg" } as CSSProperties}
    >
      {/* Stickers */}
      <span className="pop absolute -top-5 -left-8 z-20 -rotate-12 rounded-full bg-pink px-3 py-1.5 font-display text-sm font-bold text-void shadow-[0_10px_30px_-5px_var(--pink)]">
        it&apos;s giving series B
      </span>
      <span
        className="pop absolute top-1/2 -left-3 z-20 rotate-6 sm:-left-12 rounded-full bg-lime px-3 py-1.5 font-display text-sm font-bold text-void shadow-[0_10px_30px_-5px_var(--lime)]"
        style={delay(300)}
      >
        10x team ✦
      </span>

      <div className="relative h-[600px] w-[320px] rounded-[44px] border border-white/15 bg-black p-2.5 shadow-[0_40px_120px_-20px_rgba(123,92,255,0.55),0_0_0_1px_rgba(255,255,255,0.04)_inset] sm:w-[340px]">
        <div className="relative h-full w-full overflow-hidden rounded-[36px] bg-night">
          {reading ? (
            <Reading domain={reading} />
          ) : (
            <>
              <div key={slide} className="absolute inset-0">
                <SlideView slide={slide} domain={domain} ghost={ghost} />
              </div>

              {/* Tap zones */}
              <button
                type="button"
                aria-label="Previous story"
                className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-w-resize"
                onClick={() =>
                  setIndex((i) => (i - 1 + SLIDES.length) % SLIDES.length)
                }
              />
              <button
                type="button"
                aria-label="Next story"
                className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-e-resize"
                onMouseDown={() => setPaused(true)}
                onMouseUp={() => setPaused(false)}
                onMouseLeave={() => setPaused(false)}
                onClick={() => setIndex((i) => (i + 1) % SLIDES.length)}
              />
            </>
          )}

          {/* Progress bars */}
          <div className="absolute inset-x-4 top-4 z-20 flex gap-1">
            {SLIDES.map((name, i) => (
              <span
                key={name}
                className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
              >
                {reading ? (
                  <span className="shimmer block h-full w-full" />
                ) : (
                  <span
                    key={`${name}-${index}`}
                    className={`block h-full bg-white ${i === index ? "story-fill" : ""}`}
                    style={
                      {
                        width:
                          i < index ? "100%" : i === index ? undefined : "0%",
                        "--story-ms": `${STORY_MS}ms`,
                        animationPlayState: paused ? "paused" : "running",
                      } as CSSProperties
                    }
                  />
                )}
              </span>
            ))}
          </div>
          <div className="absolute inset-x-4 top-7 z-20 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-display text-xs font-bold">
              <span className="size-3 rounded-full bg-[conic-gradient(var(--lime),var(--pink),var(--violet),var(--lime))]" />
              Wrapped
            </span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[9px] tracking-[0.14em] uppercase backdrop-blur">
              {reading ? "Live" : "Preview"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SlideView({
  slide,
  domain,
  ghost,
}: {
  slide: Slide;
  domain: string;
  ghost: boolean;
}) {
  switch (slide) {
    case "intro":
      return <IntroSlide domain={domain} ghost={ghost} />;
    case "team":
      return <TeamSlide />;
    case "shipped":
      return <ShippedSlide />;
    case "site":
      return <SiteSlide domain={domain} />;
    case "share":
      return <ShareSlide domain={domain} />;
  }
}

function SlideText({ children }: { children: ReactNode }) {
  return <div className="absolute inset-x-6 bottom-8 z-10">{children}</div>;
}

function IntroSlide({ domain, ghost }: { domain: string; ghost: boolean }) {
  const colors = [
    "var(--pink)",
    "var(--orange)",
    "#1a0b14",
    "var(--pink)",
    "var(--orange)",
    "#1a0b14",
    "var(--pink)",
    "var(--orange)",
  ];
  return (
    <div className="absolute inset-0 bg-[#120810]">
      <div className="tunnel absolute -top-16 left-1/2 size-[420px] -translate-x-1/2">
        {colors.map((color, i) => (
          <span
            key={i}
            style={
              {
                width: `${100 - i * 11}%`,
                height: `${100 - i * 11}%`,
                background: color,
                "--r": `${i * 9}deg`,
                animationDelay: `${i * -0.35}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <SlideText>
        <p className="pop font-mono text-[11px] tracking-[0.16em] text-chalk/60 uppercase">
          2026 Wrapped
        </p>
        <p
          className={`pop mt-2 font-display leading-[0.9] font-extrabold tracking-[-0.04em] break-words ${ghost ? "text-chalk/40" : "text-chalk"}`}
          style={{
            ...delay(120),
            fontSize:
              domain.length > 13
                ? "1.6rem"
                : domain.length > 10
                  ? "2rem"
                  : "2.4rem",
          }}
        >
          {domain}
        </p>
        <p className="pop mt-3 text-sm text-chalk/70" style={delay(240)}>
          You had a year. Let&apos;s talk about it.
        </p>
      </SlideText>
    </div>
  );
}

function TeamSlide() {
  const bars = [14, 18, 22, 30, 38, 44, 58, 70, 82, 100];
  return (
    <div className="absolute inset-0 bg-lime text-void">
      <div className="absolute inset-x-6 top-20">
        <p className="pop font-display text-xl font-bold">Your team grew</p>
        <p
          className="pop font-display text-[7.5rem] leading-[0.85] font-extrabold tracking-[-0.06em]"
          style={delay(100)}
        >
          <CountUp to={4.2} decimals={1} />×
        </p>
      </div>
      <div className="absolute inset-x-6 bottom-28 flex h-36 items-end gap-1.5">
        {bars.map((h, i) => (
          <span
            key={i}
            className="bar-grow flex-1 rounded-t-md bg-void"
            style={{ height: `${h}%`, animationDelay: `${200 + i * 60}ms` }}
          />
        ))}
      </div>
      <SlideText>
        <p className="text-sm font-medium">
          From 9 to 38 people. The group chat is now a Slack workspace.
        </p>
      </SlideText>
    </div>
  );
}

function ShippedSlide() {
  const items = [
    "Dark mode",
    "SOC 2",
    "v2 API",
    "Mobile app",
    "SSO",
    "Usage billing",
    "Agents",
    "A new logo (again)",
  ];
  return (
    <div className="absolute inset-0 bg-violet">
      <div className="absolute inset-x-6 top-20">
        <p className="pop font-display text-xl font-bold">You shipped</p>
        <p
          className="pop font-display text-[7.5rem] leading-[0.85] font-extrabold tracking-[-0.06em]"
          style={delay(100)}
        >
          <CountUp to={31} />
        </p>
        <p className="pop font-display text-xl font-bold" style={delay(200)}>
          things to prod.
        </p>
      </div>
      <div className="absolute inset-x-6 top-[17.5rem] h-36 overflow-hidden [mask-image:linear-gradient(transparent,#000_25%,#000_75%,transparent)]">
        <div className="ticker space-y-2">
          {[...items, ...items].map((item, i) => (
            <p
              key={i}
              className="flex items-center gap-2 rounded-xl bg-white/12 px-3 py-2 text-sm font-medium backdrop-blur"
            >
              <span className="text-lime">✓</span> {item}
            </p>
          ))}
        </div>
      </div>
      <SlideText>
        <p className="text-sm text-chalk/85">
          Your changelog asked for a day off. We said no.
        </p>
      </SlideText>
    </div>
  );
}

function SiteSlide({ domain }: { domain: string }) {
  return (
    <div className="absolute inset-0 bg-[#0b0a10]">
      <div className="absolute inset-x-6 top-20">
        <p className="pop font-display text-xl font-bold">
          Your site, then vs now
        </p>
      </div>
      <div className="absolute inset-x-5 top-32 h-72">
        <Browser
          className="pop absolute top-0 left-0 w-[78%] -rotate-6"
          label="Jan"
          domain={domain}
          tone="old"
        />
        <Browser
          className="pop absolute right-0 bottom-0 w-[82%] rotate-3"
          style={delay(250)}
          label="Dec"
          domain={domain}
          tone="new"
        />
      </div>
      <SlideText>
        <p className="text-sm text-chalk/75">
          Same domain. Entirely different company energy.
        </p>
      </SlideText>
    </div>
  );
}

function Browser({
  className,
  style,
  label,
  domain,
  tone,
}: {
  className: string;
  style?: CSSProperties;
  label: string;
  domain: string;
  tone: "old" | "new";
}) {
  const isNew = tone === "new";
  return (
    <div
      className={`${className} overflow-hidden rounded-xl border border-white/15 shadow-2xl`}
      style={style}
    >
      <div className="flex items-center gap-1 bg-[#222] px-2 py-1.5">
        <span className="size-1.5 rounded-full bg-pink" />
        <span className="size-1.5 rounded-full bg-orange" />
        <span className="size-1.5 rounded-full bg-lime" />
        <span className="ml-2 truncate font-mono text-[8px] text-white/50">
          {domain}
        </span>
      </div>
      <div
        className={`relative h-32 p-3 ${isNew ? "bg-[linear-gradient(135deg,var(--violet),var(--pink)_60%,var(--orange))]" : "bg-[#d9d6cf]"}`}
      >
        <span
          className={`absolute top-2 right-2 rounded-full px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${isNew ? "bg-lime text-void" : "bg-black/70 text-white"}`}
        >
          {label}
        </span>
        <span
          className={`block h-3 rounded ${isNew ? "w-3/4 bg-white" : "w-1/2 bg-black/25"}`}
        />
        <span
          className={`mt-1.5 block h-3 rounded ${isNew ? "w-1/2 bg-white" : "w-1/3 bg-black/20"}`}
        />
        <span
          className={`mt-3 block h-1.5 rounded ${isNew ? "w-2/3 bg-white/60" : "w-2/3 bg-black/15"}`}
        />
        <span
          className={`mt-1 block h-1.5 rounded ${isNew ? "w-1/2 bg-white/60" : "w-1/2 bg-black/15"}`}
        />
        <span
          className={`mt-3 inline-block h-4 w-14 rounded-full ${isNew ? "bg-void" : "bg-black/30"}`}
        />
      </div>
    </div>
  );
}

function ShareSlide({ domain }: { domain: string }) {
  return (
    <div className="absolute inset-0 bg-[linear-gradient(160deg,var(--pink),var(--orange))] p-5 pt-16 text-void">
      <div className="pop rounded-3xl bg-void p-5 text-chalk shadow-2xl">
        <p className="font-mono text-[10px] tracking-[0.16em] text-chalk/50 uppercase">
          {domain} · 2026
        </p>
        <p className="mt-3 font-display text-2xl leading-tight font-extrabold tracking-tight">
          hey, we did this and this.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Stat label="Team" value="4.2×" color="text-lime" />
          <Stat label="Shipped" value="31" color="text-violet" />
          <Stat label="Posts" value="212" color="text-pink" />
          <Stat label="Site" value="v3" color="text-orange" />
        </div>
      </div>
      <div className="absolute inset-x-5 bottom-8 flex flex-col items-center gap-3">
        <span
          className="pop rounded-full bg-void px-6 py-3 font-display text-sm font-bold text-chalk"
          style={delay(250)}
        >
          Share this story ↗
        </span>
        <span className="text-xs font-medium">olostep.com/wrapped</span>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="rounded-2xl bg-white/6 p-3">
      <p className="font-mono text-[9px] tracking-[0.16em] text-chalk/50 uppercase">
        {label}
      </p>
      <p className={`mt-1 font-display text-3xl font-extrabold ${color}`}>
        {value}
      </p>
    </div>
  );
}

function Reading({ domain }: { domain: string }) {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#2a1a55,var(--night)_60%)] px-6 pt-20">
      <div className="relative mx-auto grid size-28 place-items-center">
        <span className="ring-glow absolute inset-0 rounded-full opacity-70" />
        <span className="absolute inset-1 rounded-full bg-night" />
        <span className="spin-slow absolute inset-3 rounded-full border-2 border-dashed border-lime/60" />
        <span className="relative font-display text-xl font-extrabold">
          2026
        </span>
      </div>
      <p className="mt-6 text-center font-mono text-[11px] tracking-[0.16em] text-chalk/60 uppercase">
        Reading the public record
      </p>
      <p className="mt-1 truncate text-center font-display text-2xl font-extrabold tracking-tight">
        {domain}
      </p>
      <ul className="mt-6 space-y-2">
        {SOURCES.map((source, i) => (
          <li
            key={source.name}
            className="rise relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5"
            style={delay(150 + i * 140)}
          >
            <span
              className="shimmer absolute inset-0"
              style={{ animationDelay: `${i * 200}ms` }}
            />
            <span className="relative flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-semibold">
                  {source.name}
                </span>
                <span className="block text-[11px] text-chalk/50">
                  {source.detail}
                </span>
              </span>
              <span className="size-2 animate-pulse rounded-full bg-lime" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CountUp({ to, decimals = 0 }: { to: number; decimals?: number }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const duration = 1100;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(to * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return <>{value.toFixed(decimals)}</>;
}

/* ---------- Below the fold ---------- */

function Bands() {
  const words = [
    "X posts",
    "LinkedIn",
    "Headcount",
    "Changelog",
    "Web archive",
    "Launches",
    "Hires",
    "Funding",
  ];
  const row = (
    <span className="flex shrink-0 items-center gap-8 pr-8">
      {words.map((word) => (
        <span key={word} className="flex items-center gap-8">
          {word}
          <span aria-hidden>✦</span>
        </span>
      ))}
    </span>
  );
  return (
    <div aria-hidden className="relative z-10 my-16 select-none">
      <div className="-rotate-2 bg-lime py-4 text-void">
        <div className="marquee flex w-max font-display text-3xl font-extrabold tracking-tight uppercase sm:text-4xl">
          {row}
          {row}
        </div>
      </div>
      <div className="-mt-3 rotate-1 border-y border-white/10 bg-void/80 py-4 text-chalk backdrop-blur">
        <div className="marquee-rev flex w-max font-display text-3xl font-extrabold tracking-tight uppercase sm:text-4xl">
          {row}
          {row}
        </div>
      </div>
    </div>
  );
}

function WhatsInside() {
  const cards = [
    {
      n: "01",
      title: "The team glow-up",
      body: "People and company search shows how many joined, from where, and who you poached.",
      className: "bg-lime text-void lg:col-span-2",
      big: "4.2×",
    },
    {
      n: "02",
      title: "Everything you shipped",
      body: "Changelog, launch posts and site updates, counted and ranked.",
      className: "bg-violet text-chalk",
      big: "31",
    },
    {
      n: "03",
      title: "What the founders said",
      body: "The best and the worst of your X and LinkedIn posts, lovingly quoted back.",
      className: "bg-pink text-void",
      big: "“",
    },
    {
      n: "04",
      title: "Your site, Jan vs Dec",
      body: "Web archive screenshots from the start and the end of the year. The part that travels.",
      className:
        "bg-[linear-gradient(135deg,#1c1530,#0f0d14)] text-chalk border border-white/10 lg:col-span-2",
      big: "Jan→Dec",
    },
  ];
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className="max-w-2xl font-display text-5xl leading-[0.9] font-extrabold tracking-[-0.04em] sm:text-6xl">
          What goes in <span className="text-flow pr-2 italic">the wrap</span>
        </h2>
        <p className="max-w-sm text-chalk/60">
          Five sources, one story. Every number comes from the public record for
          your company, never a template.
        </p>
      </div>

      <div className="mt-12 grid gap-4 lg:grid-cols-3">
        {cards.map((card) => (
          <article
            key={card.n}
            className={`group relative min-h-64 overflow-hidden rounded-[28px] p-7 transition-transform duration-500 hover:-translate-y-1.5 hover:-rotate-[0.6deg] ${card.className}`}
          >
            <p className="font-mono text-xs tracking-[0.16em] uppercase opacity-60">
              {card.n}
            </p>
            <h3 className="mt-3 max-w-xs font-display text-3xl leading-none font-extrabold tracking-tight">
              {card.title}
            </h3>
            <p className="mt-3 max-w-sm text-sm opacity-75">{card.body}</p>
            <p className="pointer-events-none absolute -right-2 -bottom-6 font-display text-[7rem] leading-none font-extrabold tracking-[-0.06em] opacity-15 transition-all duration-500 group-hover:-translate-y-2 group-hover:opacity-30">
              {card.big}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Closer() {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-5 py-20 sm:px-8">
      <div className="relative overflow-hidden rounded-[40px] border border-white/10 bg-night px-8 py-16 text-center sm:py-24">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="blob blob-a -top-24 left-10 size-72 bg-pink opacity-40" />
          <div className="blob blob-b -right-10 -bottom-24 size-80 bg-violet opacity-50" />
        </div>
        <p className="relative font-mono text-xs tracking-[0.16em] text-chalk/60 uppercase">
          Takes about a minute
        </p>
        <h2 className="relative mx-auto mt-4 max-w-3xl font-display text-5xl leading-[0.9] font-extrabold tracking-[-0.04em] sm:text-7xl">
          Ready to get{" "}
          <span className="text-flow pr-3 italic">lovingly roasted?</span>
        </h2>
        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: "smooth" });
            document.getElementById("domain")?.focus({ preventScroll: true });
          }}
          className="relative mt-10 rounded-full bg-chalk px-8 py-4 font-display text-lg font-bold text-void transition-transform hover:scale-105 hover:bg-lime active:scale-95"
        >
          Wrap my year →
        </button>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="relative z-10 mt-10 overflow-hidden border-t border-white/10">
      <p
        aria-hidden
        className="text-flow pointer-events-none -mb-[4vw] text-center opacity-25 font-display text-[34vw] leading-[0.8] font-extrabold tracking-[-0.06em] select-none"
      >
        2026
      </p>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-6 font-mono text-[11px] tracking-[0.14em] text-mute uppercase sm:px-8">
        <p>New York · San Francisco</p>
        <a
          href="https://olostep.com"
          className="transition-colors hover:text-lime"
        >
          Scraped by olostep.com ↗
        </a>
      </div>
    </footer>
  );
}
