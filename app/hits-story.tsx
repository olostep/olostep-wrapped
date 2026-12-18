"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useState,
  useRef,
} from "react";
import { type Track, tracksFor, sampleRun, sampleOpening } from "./album";
import AgentCrew from "./agent-crew";
import type { BrandTheme } from "./brand-theme";
import { Label, Stencil, artFor } from "./record-art";
import { type Run, useResearchRun } from "./research";

const TRACK_MS = 9000;

const STAGES: Record<string, string> = {
  queued: "Warming up the studio",
  resolve: "Finding your starting point",
  scout: "Finding your starting point",
  dispatch: "Recording sessions",
  "review-gaps": "Filling in the gaps",
  verify: "Mixing",
  write: "Mastering",
  done: "Out now",
  failed: "Session cancelled",
};

type Layout = "flood" | "night" | "paper";
function layoutOf(track: Track): Layout {
  if (track.kind === "studio" || track.kind === "comparison") return "night";
  if (track.kind === "card") {
    if (track.card.beat === "setback") return "night";
    if (track.card.beat !== "twist" && track.card.beat !== "comeback")
      return "paper";
  }
  return "flood";
}

type PlayerProps = {
  domain: string;
  theme: BrandTheme | null;
  onExit: () => void;
};
export default function HitsStory({
  sample,
  resume,
  ...props
}: PlayerProps & { sample?: boolean; resume: string }) {
  if (sample)
    return (
      <RecordPlayer
        {...props}
        run={sampleRun}
        opening={sampleOpening}
        error=""
        retry={props.onExit}
      />
    );
  return <LiveStory {...props} resume={resume} />;
}

function LiveStory({ resume, ...props }: PlayerProps & { resume: string }) {
  const research = useResearchRun(props.domain, resume, { exp: "hits" });
  const opening =
    props.theme?.brand.tagline ||
    research.run?.scout?.summary ||
    "What did you set out to build? And where did it take you?";
  return <RecordPlayer {...props} {...research} opening={opening} />;
}

function usePlayback(
  track: Track,
  at: number,
  paused: boolean,
  setIndex: (index: number) => void,
) {
  // Pause the timer along with the progress bar, including while browsing tracks.
  const timer = useRef({ id: "", remaining: TRACK_MS });
  useEffect(() => {
    if (timer.current.id !== track.id)
      timer.current = { id: track.id, remaining: TRACK_MS };
    if (paused || track.kind === "studio" || track.kind === "outro") return;
    const start = performance.now();
    const id = setTimeout(() => setIndex(at + 1), timer.current.remaining);
    return () => {
      clearTimeout(id);
      timer.current.remaining -= performance.now() - start;
    };
  }, [at, track.id, track.kind, paused, setIndex]);
}
function RecordPlayer({
  domain,
  theme,
  onExit,
  run,
  error,
  retry,
  opening,
}: PlayerProps & {
  run: Run | null;
  error: string;
  retry: () => void;
  opening: string;
}) {
  const name =
    theme?.brand.name || run?.scout?.company || run?.company || domain;
  const tracks = tracksFor(name, opening, run);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [list, setList] = useState(false);
  const at = Math.min(index, tracks.length - 1);
  const track = tracks[at] ?? tracks[0]!;
  const layout = layoutOf(track);
  const { palette } = artFor(theme);
  const [sleeve, ink, accent] = palette;

  // The scene we're leaving stays underneath, untouched, while the new one
  // wipes in. It's tracked during render (not in an effect) and keeps its key,
  // so React never unmounts and remounts it: its text doesn't vanish and replay.
  type Shown = { track: Track; layout: Layout; at: number };
  const [shown, setShown] = useState<Shown>({ track, layout, at });
  const [prev, setPrev] = useState<Shown | null>(null);
  if (shown.track.id !== track.id || shown.at !== at) {
    if (shown.track.id !== track.id) setPrev(shown);
    setShown({ track, layout, at });
  }
  const outgoing = prev && prev.track.id !== track.id ? prev : null;
  // Drop it once the wipe is over, even if animations don't run (background tab, reduced motion).
  useEffect(() => {
    if (!prev) return;
    const id = setTimeout(() => setPrev(null), 900);
    return () => clearTimeout(id);
  }, [prev]);

  function go(next: number) {
    setIndex(Math.max(0, Math.min(tracks.length - 1, next)));
  }

  usePlayback(track, at, paused || list, setIndex);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (list) setList(false);
        else onExit();
        return;
      }
      if (list) return;
      if (event.key === "ArrowRight") go(at + 1);
      else if (event.key === "ArrowLeft") go(at - 1);
      else if (
        event.key === " " &&
        !(event.target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
        setPaused((p) => !p);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const style = {
    "--sl": sleeve,
    "--ink": ink,
    "--accent": accent,
  } as CSSProperties;

  return (
    <div
      className="ghs fixed inset-0 z-40 overflow-hidden"
      data-layout={layout}
      style={style}
      onClick={(event) => {
        // Tap like a story: back on the left third, forward elsewhere.
        const target = event.target as HTMLElement;
        if (list || target.closest("a, button, input, .ghs-panel")) return;
        go(event.clientX < window.innerWidth / 3 ? at - 1 : at + 1);
      }}
    >
      {[
        ...(outgoing ? [{ ...outgoing, still: true }] : []),
        { track, layout, at, still: false },
      ].map((s) => (
        <Scene
          key={s.track.id}
          track={s.track}
          layout={s.layout}
          at={s.at}
          domain={domain}
          run={run}
          error={error}
          retry={retry}
          onExit={onExit}
          onReplay={() => {
            setPaused(false);
            go(0);
          }}
          static={s.still}
        />
      ))}

      {/* One disc across every scene: it glides to each layout's spot. */}
      <div className="ghs-disc" aria-hidden>
        <div
          className={`gh-record ghs-spin size-full rounded-full ${paused || list ? "[animation-play-state:paused]" : ""}`}
        >
          <Label domain={domain} theme={theme} id="ghs-label" />
        </div>
        <div className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_20deg,transparent_0deg,rgba(255,255,255,0.13)_25deg,transparent_55deg,transparent_180deg,rgba(255,255,255,0.08)_205deg,transparent_235deg)]" />
      </div>

      <header className="ghs-hud absolute inset-x-0 top-0 z-20 px-4 pt-3 sm:px-8 sm:pt-5">
        <div className="flex gap-1.5">
          {tracks.map((t, i) => (
            <button
              key={t.id}
              type="button"
              aria-label={`Track ${i + 1}`}
              onClick={() => go(i)}
              className="h-3 flex-1 cursor-pointer py-1"
            >
              <span className="block h-full overflow-hidden rounded-full bg-current/25">
                {i < at && <span className="block h-full bg-current" />}
                {i === at &&
                  (t.kind === "outro" ? (
                    <span className="block h-full bg-current" />
                  ) : t.kind === "studio" ? (
                    <span className="ghs-live block h-full w-1/3 bg-current" />
                  ) : (
                    <span
                      key={t.id}
                      className="ghs-fill block h-full bg-current"
                      style={{
                        animationDuration: `${TRACK_MS}ms`,
                        animationPlayState:
                          paused || list ? "paused" : "running",
                      }}
                    />
                  ))}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 font-tape text-[11px] tracking-[0.18em] uppercase sm:text-xs">
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit record"
            className="flex min-w-0 cursor-pointer items-center gap-3 rounded-full py-1 pr-2 hover:opacity-70"
          >
            <span aria-hidden>✕</span>
            {theme?.logo ? (
              <span className="flex items-center">
                <Stencil
                  src={theme.logo}
                  color="currentColor"
                  stencil={theme.stencil}
                  className="h-4 w-20"
                  position="left center"
                />
              </span>
            ) : (
              <span className="truncate">{name}</span>
            )}
          </button>
        </div>
      </header>

      <footer className="ghs-hud absolute inset-x-0 bottom-0 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 pb-4 font-tape text-[11px] tracking-[0.16em] uppercase sm:px-8 sm:pb-6 sm:text-xs">
        <div className="col-start-2 flex items-center gap-1">
          <Transport label="Previous track" onClick={() => go(at - 1)}>
            <path d="M6 5h2v14H6zM20 5v14L9 12z" />
          </Transport>
          <Transport
            label={paused ? "Play" : "Pause"}
            onClick={() => setPaused((p) => !p)}
            big
          >
            <path
              d={paused ? "M7 4.5v15l12.5-7.5z" : "M6 5h4v14H6zm8 0h4v14h-4z"}
            />
          </Transport>
          <Transport label="Next track" onClick={() => go(at + 1)}>
            <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
          </Transport>
        </div>
        <button
          type="button"
          onClick={() => setList((l) => !l)}
          className="grid size-10 cursor-pointer place-items-center justify-self-end rounded-full border border-current/30 hover:bg-current/10"
          aria-expanded={list}
          aria-label="Tracklist"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>
      </footer>

      <AgentCrew run={run} />

      {list && (
        <Tracklist
          tracks={tracks}
          at={at}
          onPick={(i) => {
            go(i);
            setList(false);
          }}
          onClose={() => setList(false)}
        />
      )}
    </div>
  );
}

function Transport({
  label,
  onClick,
  children,
  big,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  big?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid cursor-pointer place-items-center rounded-full transition-transform hover:scale-110 active:scale-95 ${big ? "size-12 bg-current" : "size-10"}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={big ? "ghs-transport-big size-5" : "size-4.5"}
        fill="currentColor"
        aria-hidden
      >
        {children}
      </svg>
    </button>
  );
}

function Tracklist({
  tracks,
  at,
  onPick,
  onClose,
}: {
  tracks: Track[];
  at: number;
  onPick: (i: number) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-30 flex justify-end bg-black/40"
      onClick={onClose}
    >
      <div
        className="ghs-panel h-full w-full max-w-md overflow-y-auto bg-white p-6 text-[#141619] sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between font-tape text-xs tracking-[0.2em] uppercase">
          <span className="text-mute">Tracklist</span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer hover:text-brand"
          >
            Close ✕
          </button>
        </div>
        <ol className="mt-6">
          {tracks.map((t, i) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onPick(i)}
                className={`grid w-full cursor-pointer grid-cols-[2.5rem_1fr] items-baseline gap-2 border-b border-black/10 py-3.5 text-left hover:text-brand ${i === at ? "text-brand" : ""}`}
              >
                <span className="font-tape text-xs">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-display text-xl leading-tight tracking-tight">
                  <small className="mb-1 block text-sm text-mute">
                    {t.label}
                  </small>
                  {t.title}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ---------- Scenes ---------- */

function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function Sources({ card }: { card: Run["cards"][number] }) {
  return (
    <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
      {card.eventDate && (
        <time dateTime={card.eventDate}>{dateLabel(card.eventDate)}, 2026</time>
      )}
      {card.sources.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-current/40 underline-offset-4 hover:decoration-current"
        >
          {hostname(url)} ↗
        </a>
      ))}
    </div>
  );
}

function Scene({
  track,
  layout,
  at,
  domain,
  run,
  error,
  retry,
  onExit,
  onReplay,
  static: still,
}: {
  track: Track;
  layout: Layout;
  at: number;
  domain: string;
  run: Run | null;
  error: string;
  retry: () => void;
  onExit: () => void;
  onReplay: () => void;
  static?: boolean;
}) {
  const number = String(at + 1).padStart(2, "0");
  return (
    <section
      className={`ghs-scene ghs-${layout} ${still ? "" : "ghs-enter"}`}
      inert={still}
      aria-live={still ? undefined : "polite"}
    >
      <div className="ghs-body gh-fade" data-track={track.kind}>
        <p className="font-tape text-xs tracking-[.12em] uppercase opacity-80">
          {number} / {track.label}
        </p>
        {track.kind === "studio" ? (
          <Studio run={run} error={error} retry={retry} />
        ) : (
          <h2 className="ghs-title">{track.title}</h2>
        )}
        {track.kind === "intro" && <p className="ghs-copy">{track.body}</p>}
        {track.kind === "card" && (
          <>
            <p className="ghs-copy">{track.card.copy}</p>
            <Sources card={track.card} />
          </>
        )}
        {track.kind === "comparison" && (
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {[track.then, track.now].map((card, i) => (
              <div key={i} className="border-t border-current/30 pt-3">
                <span className="font-tape text-sm">
                  {i === 0 ? "Then" : "Now"}
                </span>
                <p className="mt-2 text-xl leading-tight tracking-tight sm:text-2xl">
                  {card.contrast}
                </p>
                <Sources card={card} />
              </div>
            ))}
          </div>
        )}
        {track.kind === "outro" && (
          <Outro
            track={track}
            name={run?.company || domain}
            reason={run?.reason}
            onExit={onExit}
            onReplay={onReplay}
          />
        )}
      </div>
    </section>
  );
}

function Studio({
  run,
  error,
  retry,
}: {
  run: Run | null;
  error: string;
  retry: () => void;
}) {
  const tasks = run?.tasks ?? [];
  const recording = tasks.filter((t) => t.status === "running" && t.question);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 3200);
    return () => clearInterval(id);
  }, []);
  const now = recording.length ? recording[tick % recording.length] : null;
  const title = error
    ? "Studio's down"
    : (STAGES[run?.stage ?? "queued"] ?? "Recording");
  return (
    <>
      <h2 className="ghs-title">{title}</h2>
      {error ? (
        <div className="relative z-20 mt-6 flex items-center gap-4">
          <p>{error}</p>
          <button
            type="button"
            onClick={retry}
            className="cursor-pointer rounded-full bg-white px-4 py-2 text-[#0a2540]"
          >
            Take two
          </button>
        </div>
      ) : (
        // Fixed height (label + 3 lines) so the rotating question never
        // resizes the centred scene and makes everything jump.
        <p
          className="ghs-copy gh-fade h-[calc(4.35em+1.25rem)] overflow-hidden"
          style={{ animationDelay: "300ms" }}
        >
          {now ? (
            <span key={now.id + tick} className="gh-fade block">
              <span className="block font-tape text-xs leading-5 tracking-[0.18em] text-blue-200 uppercase">
                Now recording · {now.agent}
              </span>
              <span className="line-clamp-3">“{now.question}”</span>
            </span>
          ) : null}
        </p>
      )}
      <Desk tasks={tasks} loading={!run && !error} />
    </>
  );
}

function Outro({
  track,
  name,
  reason,
  onExit,
  onReplay,
}: {
  track: Extract<Track, { kind: "outro" }>;
  name: string;
  reason?: string;
  onExit: () => void;
  onReplay: () => void;
}) {
  const [share, setShare] = useState("Copy link");
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      setShare("Link copied");
    } catch {
      setShare("Copy the URL above");
    }
  }
  if (!track.highlights.length)
    return (
      <>
        <p className="ghs-copy">
          {reason ||
            "We couldn’t verify enough distinct events to press a record."}
        </p>
        <button type="button" className="ghs-cta mt-6" onClick={onExit}>
          Try another company
        </button>
      </>
    );
  return (
    <>
      <p className="mt-4 text-lg">{name} · Greatest Hits, 2026</p>
      <ol className="mt-5 max-w-xl border-t border-current/30">
        {track.highlights.map((card, i) => (
          <li
            key={i}
            className="flex items-baseline gap-4 border-b border-current/30 py-2"
          >
            <span className="font-tape text-xs">0{i + 1}</span>
            <a
              href={card.sources[0]}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              {card.headline}
            </a>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" className="ghs-cta" onClick={copy}>
          {share}
        </button>
        <button
          type="button"
          className="ghs-cta ghs-cta-ghost"
          onClick={onReplay}
        >
          Replay
        </button>
        <button
          type="button"
          className="cursor-pointer text-sm hover:underline"
          onClick={onExit}
        >
          Press another
        </button>
      </div>
    </>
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
    <div className="relative z-20 mt-8 max-w-full overflow-x-auto pb-2">
      <div className="flex w-max gap-2 rounded-3xl border border-cream/10 bg-black/35 p-3 backdrop-blur-sm">
        {strips.map((t, i) => {
          const running = t.status === "running";
          const done = t.status === "done";
          const failed = t.status === "failed";
          const level = done ? Math.min(100, 22 + t.findings * 7) : 6;
          return (
            <div
              key={t.id}
              title={t.question ?? undefined}
              className="gh-fade flex w-[3.9rem] flex-col items-center gap-2 rounded-2xl bg-black/30 p-2"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <span
                className={`size-2 rounded-full ${failed ? "bg-tomato" : done ? "bg-blue-300" : running ? "bg-sun gh-blink" : "bg-cream/15"}`}
              />
              <div className="relative h-16 w-2.5 overflow-hidden rounded-full bg-black">
                <span
                  className={`absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-brand to-blue-200 transition-[height] duration-700 ${running ? "gh-meter" : ""}`}
                  style={{
                    height: running ? undefined : `${level}%`,
                    animationDelay: `${i * -230}ms`,
                  }}
                />
              </div>
              <span className="w-full truncate text-center font-tape text-[9px] tracking-[0.08em] text-cream/70 uppercase">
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

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
