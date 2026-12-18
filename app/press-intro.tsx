"use client";

// The pressing: after "play", the sleeve on the page flies to the middle and its
// colour floods the screen. On the beat, the record slides out, the company's
// name lines the walls, the tape slaps across, the sticker lands, the needle
// drops (in the record's own key), and we dive through the spindle hole into the
// re-skinned page.
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";

import type { BrandTheme } from "./brand-theme";
import { createDeck, type Deck, setSoundOn, soundOn } from "./press-sound";
import { Cover, Label, artFor } from "./record-art";

const BLEED_MS = 780;
const DIVE_MS = 950;
const MAX_WAIT_MS = 3500;

export default function PressIntro({
  domain,
  theme,
  ready,
  from,
  audio,
  onCovered,
  onDone,
}: {
  domain: string;
  theme: BrandTheme | null;
  /** The brand lookup has settled (found or not). */
  ready: boolean;
  /** Where the sleeve sat on the page when play was pressed. */
  from: DOMRect | null;
  audio: AudioContext | null;
  /** The colour fills the screen: what's under it can change unseen. */
  onCovered: () => void;
  onDone: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const flood = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const spindle = useRef<HTMLDivElement>(null);
  const deck = useRef<Deck | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const started = useRef(false);
  const [step, setStep] = useState(0);
  const [beat, setBeat] = useState(0);
  const [bled, setBled] = useState(false);
  const [waited, setWaited] = useState(false);
  const [sound, setSound] = useState(soundOn);

  const { palette } = artFor(domain, theme);
  const [sleeve, ink] = palette;
  const name = theme?.brand.name ?? domain;
  const bpm = theme?.bpm ?? 110;
  const beatMs = 60000 / Math.min(124, Math.max(100, bpm));

  function later(ms: number, fn: () => void) {
    timers.current.push(setTimeout(fn, ms));
  }

  // Phase one: fly the sleeve from the page to the middle; its colour floods out.
  useLayoutEffect(() => {
    const el = cover.current;
    const bg = flood.current;
    if (!el || !bg) return;
    const end = el.getBoundingClientRect();
    if (from && end.width) {
      const s = from.width / end.width;
      const dx = from.left + from.width / 2 - (end.left + end.width / 2);
      const dy = from.top + from.height / 2 - (end.top + end.height / 2);
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
          { transform: "translate(0, 0) scale(1)" },
        ],
        {
          duration: BLEED_MS,
          easing: "cubic-bezier(0.7, 0, 0.2, 1)",
          fill: "backwards",
        },
      );
      const w = window.innerWidth;
      const h = window.innerHeight;
      bg.animate(
        [
          {
            clipPath: `inset(${from.top}px ${w - from.right}px ${h - from.bottom}px ${from.left}px round 6px)`,
          },
          { clipPath: "inset(0px 0px 0px 0px round 0px)" },
        ],
        {
          duration: BLEED_MS + 120,
          delay: 90,
          easing: "cubic-bezier(0.75, 0, 0.25, 1)",
          fill: "backwards",
        },
      );
    }
    if (audio && soundOn()) {
      deck.current = createDeck(audio);
      deck.current.crackle(0);
      deck.current.whoosh(0, BLEED_MS / 1000);
    }
    const all = timers.current;
    all.push(
      setTimeout(() => {
        setBled(true);
        onCovered();
      }, BLEED_MS + 220),
    );
    all.push(setTimeout(() => setWaited(true), BLEED_MS + MAX_WAIT_MS));
    return () => {
      for (const t of all) clearTimeout(t);
      deck.current?.stop(0.3);
    };
    // Runs once: the flight starts from where the sleeve was when play was pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function dive() {
    const box = spindle.current?.getBoundingClientRect();
    const el = root.current;
    if (box && el) {
      el.style.setProperty("--cx", `${box.left + box.width / 2}px`);
      el.style.setProperty("--cy", `${box.top + box.height / 2}px`);
    }
    setStep(8);
    deck.current?.stop(1.4);
    later(DIVE_MS, onDone);
  }

  // Phase two, once the brand is in (or we stop waiting): the record, on the beat.
  const go = bled && (ready || waited);
  useEffect(() => {
    if (!go || started.current) return;
    started.current = true;
    const b = beatMs;
    const kick = (n: number, strength = 1) => {
      setBeat((x) => x + 1);
      deck.current?.kick(0, strength);
      later(b / 2, () => deck.current?.hat(0));
      void n;
    };
    setStep(2);
    kick(0);
    later(b, () => {
      setStep(3);
      kick(1);
    });
    later(b * 2, () => {
      setStep(4);
      kick(2);
    });
    later(b * 3, () => {
      setStep(5);
      kick(3, 1.2);
    });
    later(b * 4, () => {
      setStep(6);
      deck.current?.hat(0);
    });
    later(b * 5, () => {
      setStep(7);
      setBeat((x) => x + 1);
      deck.current?.drop(0, (b * 3 + DIVE_MS) / 1000, theme?.key ?? "A minor");
    });
    later(b * 7.5, dive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" || event.key === "Enter") skip();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function skip() {
    if (step >= 8) return;
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
    started.current = true;
    if (step < 2) setStep(2);
    // One frame so the record is in place before we aim the dive at it.
    later(step < 2 ? 260 : 0, dive);
  }

  const classes = ["ghx"];
  for (let i = 1; i <= step; i++) classes.push(`s${i}`);
  if (bled) classes.push("bled");
  if (!go && bled) classes.push("waiting");

  const style = {
    "--sl": sleeve,
    "--ink": ink,
    color: ink,
  } as CSSProperties;

  return (
    <div
      ref={root}
      className={classes.join(" ")}
      style={style}
      role="dialog"
      aria-label={`Pressing ${name}'s greatest hits`}
      onClick={skip}
    >
      <div ref={flood} className="ghx-flood" />
      <div
        className={`ghx-stage ${beat ? (beat % 2 ? "beat-a" : "beat-b") : ""}`}
      >
        <Wall name={name} />

        <div className="ghx-center ghx-disc">
          <div className="ghx-shock" />
          <div className="ghx-shock ghx-shock-2" />
          <div className="ghx-disc-in">
            <div className="ghx-spin gh-record relative size-full rounded-full shadow-[0_40px_90px_-20px_rgba(0,0,0,0.7)]">
              <Label domain={domain} theme={theme} id="ghx-label" />
            </div>
            <div className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_20deg,transparent_0deg,rgba(255,255,255,0.14)_25deg,transparent_55deg,transparent_180deg,rgba(255,255,255,0.09)_205deg,transparent_235deg)]" />
            <div
              ref={spindle}
              className="absolute top-1/2 left-1/2 size-[3%] -translate-1/2"
            />
          </div>
          <div className="ghx-arm">
            <span className="ghx-arm-base" />
            <span className="ghx-arm-rod" />
            <span className="ghx-arm-head" />
          </div>
        </div>

        <div className="ghx-center ghx-cover">
          <div ref={cover} className="size-full">
            <Cover
              domain={domain}
              theme={theme}
              className="shadow-[0_50px_100px_-30px_rgba(0,0,0,0.65)]"
            />
            <span className="ghx-sticker font-poster">
              <span>
                New
                <br />
                2026
                <br />
                edition
              </span>
            </span>
          </div>
        </div>

        <div className="ghx-tape font-poster" aria-hidden>
          <div className="gh-marquee flex w-max">
            {[0, 1, 2].map((copy) => (
              <span key={copy} className="flex shrink-0 items-center">
                {["Greatest hits", name, "2026", "Side A"].map((word, i) => (
                  <span
                    key={i}
                    className="flex items-center gap-[0.35em] pr-[0.35em]"
                  >
                    {word}
                    <span className="text-[0.55em]">✺</span>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </div>

      <Hud
        domain={domain}
        theme={theme}
        sound={sound}
        onSound={(on) => {
          setSound(on);
          setSoundOn(on);
          if (!on) {
            deck.current?.stop(0.2);
            deck.current = null;
          }
        }}
        onSkip={skip}
        waiting={!go && bled}
      />
    </div>
  );
}

function Wall({ name }: { name: string }) {
  const row = `${name} ✺ `.repeat(8);
  return (
    <div className="ghx-wall font-poster" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="ghx-row"
          style={
            {
              "--from": i % 2 ? "40%" : "-40%",
              transitionDelay: `${i * 55}ms`,
            } as CSSProperties
          }
        >
          <div
            className="gh-marquee flex w-max"
            style={{
              animationDirection: i % 2 ? "reverse" : "normal",
              animationDuration: `${26 + i * 5}s`,
            }}
          >
            <span className="pr-[0.3em]">{row}</span>
            <span className="pr-[0.3em]">{row}</span>
            <span className="pr-[0.3em]">{row}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Hud({
  domain,
  theme,
  sound,
  onSound,
  onSkip,
  waiting,
}: {
  domain: string;
  theme: BrandTheme | null;
  sound: boolean;
  onSound: (on: boolean) => void;
  onSkip: () => void;
  waiting: boolean;
}) {
  const ink = artFor(domain, theme).palette[1];
  return (
    <div className="ghx-hud font-tape text-[11px] tracking-[0.18em] uppercase sm:text-xs">
      <div className="absolute top-5 left-5 flex items-center gap-3 sm:top-7 sm:left-8">
        <Image
          src={
            ink === "#121110" || ink === "#111110"
              ? "/olostep-wordmark-navy.svg"
              : "/olostep-wordmark-white.svg"
          }
          alt="Olostep"
          width={341}
          height={102}
          className="w-20 sm:w-24"
          style={
            ink === "#121110" || ink === "#111110"
              ? { filter: "brightness(0)" }
              : undefined
          }
        />
        <span className="border-l border-current/30 pl-3 opacity-75">
          Records
        </span>
      </div>
      <div className="absolute top-4 right-4 flex items-center gap-2 sm:top-6 sm:right-7">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSound(!sound);
          }}
          className="cursor-pointer rounded-full border border-current/30 px-3 py-1.5 hover:bg-current/10"
          aria-pressed={sound}
        >
          {sound ? "♪ Sound on" : "Sound off"}
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSkip();
          }}
          className="cursor-pointer rounded-full border border-current/30 px-3 py-1.5 hover:bg-current/10"
        >
          Skip ›
        </button>
      </div>
      <div className="absolute bottom-5 left-5 max-w-[70vw] sm:bottom-7 sm:left-8">
        <p className="opacity-60">
          {waiting ? (
            <>
              Cutting the lacquer
              <span className="gh-dots" />
            </>
          ) : (
            "Now pressing"
          )}
        </p>
        <p className="mt-1 truncate text-[1.15em]">
          {domain}
          {theme && (
            <span className="opacity-60">
              {" "}
              · {theme.vinylName} vinyl · {theme.key} · {theme.bpm} bpm
            </span>
          )}
        </p>
      </div>
      <Timecode />
    </div>
  );
}

function Timecode() {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      setMs(performance.now() - start);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const s = Math.floor(ms / 1000);
  const cs = Math.floor((ms % 1000) / 10);
  return (
    <p className="absolute right-5 bottom-5 tabular-nums sm:right-8 sm:bottom-7">
      <span className="mr-2 inline-block size-2 rounded-full bg-current align-middle gh-blink" />
      Side A · 00:{String(s).padStart(2, "0")}:{String(cs).padStart(2, "0")}
    </p>
  );
}
