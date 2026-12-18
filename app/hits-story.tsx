"use client";

// The record, played: a full-screen story of the company's year. It opens with
// what we know at once (the brand, its pitch), adds the band and the charts when
// the scout reports, keeps a live studio scene while research runs, and slots in
// each finding as a track the moment the editor writes it.
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import type { BrandTheme } from "./brand-theme";
import { Label, Stencil, artFor, hash } from "./record-art";
import { type Run, useResearchRun } from "./research";

const TRACK_MS = 8000;

type Track =
  | { id: string; kind: "intro"; title: string; body: string }
  | { id: string; kind: "band"; title: string; body: string }
  | {
      id: string;
      kind: "charts";
      title: string;
      rows: { name: string; note: string; you?: boolean }[];
    }
  | {
      id: string;
      kind: "card";
      title: string;
      body: string;
      sources: string[];
    }
  | { id: string; kind: "studio"; title: string }
  | { id: string; kind: "outro"; title: string };

const STAGES: Record<string, string> = {
  queued: "Warming up the studio",
  resolve: "Finding the band",
  scout: "Finding the band",
  dispatch: "Recording sessions",
  "review-gaps": "Overdubs",
  verify: "Mixing",
  write: "Mastering",
  done: "Out now",
  failed: "Session cancelled",
};

function tracksFor(
  domain: string,
  theme: BrandTheme | null,
  run: Run | null,
): Track[] {
  const name = theme?.brand.name ?? run?.scout?.company ?? domain;
  const tracks: Track[] = [
    {
      id: "intro",
      kind: "intro",
      title: name,
      body:
        theme?.brand.tagline ||
        run?.scout?.summary ||
        `A year of ${domain}, pressed to wax.`,
    },
  ];
  if (run?.scout) {
    tracks.push({
      id: "band",
      kind: "band",
      title: "Meet the band",
      body: run.scout.summary,
    });
    if (run.scout.competitors.length >= 2)
      tracks.push({
        id: "charts",
        kind: "charts",
        title: "This year's charts",
        rows: [
          { name, note: "Your record. Obviously.", you: true },
          ...run.scout.competitors
            .slice(0, 5)
            .map((c) => ({ name: c.name, note: c.reason })),
        ],
      });
  }
  for (const [i, card] of (run?.cards ?? []).entries())
    tracks.push({
      id: `card-${i}`,
      kind: "card",
      title: card.headline,
      body: card.copy,
      sources: card.sources,
    });
  if (run?.result)
    tracks.push({ id: "outro", kind: "outro", title: "Out now" });
  else tracks.push({ id: "studio", kind: "studio", title: "In the studio" });
  return tracks;
}

type Layout = "flood" | "night" | "paper";
const LAYOUTS: Layout[] = ["flood", "night", "paper"];

function layoutOf(track: Track, index: number): Layout {
  if (track.kind === "intro" || track.kind === "outro") return "flood";
  if (track.kind === "studio") return "night";
  return LAYOUTS[index % 3] ?? "night";
}

export default function HitsStory({
  domain,
  resume,
  theme,
  onExit,
}: {
  domain: string;
  resume: string;
  theme: BrandTheme | null;
  onExit: () => void;
}) {
  const { run, error, retry } = useResearchRun(domain, resume, { exp: "hits" });
  const tracks = tracksFor(domain, theme, run);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [list, setList] = useState(false);
  const at = Math.min(index, tracks.length - 1);
  const track = tracks[at] ?? tracks[0]!;
  const layout = layoutOf(track, at);
  const live = track.kind === "studio";
  const { palette } = artFor(domain, theme);
  const [sleeve, ink, accent] = palette;

  // The scene we're leaving stays underneath while the new one wipes in.
  const [prev, setPrev] = useState<{
    track: Track;
    layout: Layout;
    at: number;
  } | null>(null);
  const shown = useRef({ track, layout, at });
  useEffect(() => {
    if (shown.current.track.id === track.id) return;
    setPrev(shown.current);
    shown.current = { track, layout, at };
  }, [track, layout, at]);
  // Drop it once the wipe is over, even if animations don't run (background tab, reduced motion).
  useEffect(() => {
    if (!prev) return;
    const id = setTimeout(() => setPrev(null), 900);
    return () => clearTimeout(id);
  }, [prev]);

  function go(next: number) {
    setIndex(Math.max(0, Math.min(tracks.length - 1, next)));
  }

  // Auto-advance like a story; the studio waits for new tracks instead.
  useEffect(() => {
    if (paused || live || list || track.kind === "outro") return;
    const id = setTimeout(() => go(at + 1), TRACK_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, track.id, paused, live, list]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") go(at + 1);
      else if (event.key === "ArrowLeft") go(at - 1);
      else if (event.key === " ") {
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
        if (target.closest("a, button, input, .ghs-panel")) return;
        go(event.clientX < window.innerWidth / 3 ? at - 1 : at + 1);
      }}
    >
      {prev && (
        <Scene
          key={prev.track.id + "-prev"}
          track={prev.track}
          layout={prev.layout}
          at={prev.at}
          total={tracks.length}
          domain={domain}
          theme={theme}
          run={run}
          error={error}
          retry={retry}
          onExit={onExit}
          onReplay={() => go(0)}
          static
        />
      )}
      <Scene
        key={track.id}
        track={track}
        layout={layout}
        at={at}
        total={tracks.length}
        domain={domain}
        theme={theme}
        run={run}
        error={error}
        retry={retry}
        onExit={onExit}
        onReplay={() => go(0)}
      />

      {/* One disc across every scene: it glides to each layout's spot. */}
      <div className="ghs-disc" aria-hidden>
        <div
          className={`gh-record ghs-spin size-full rounded-full ${paused ? "[animation-play-state:paused]" : ""}`}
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
                  (t.kind === "studio" ? (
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
            className="flex cursor-pointer items-center gap-3 rounded-full py-1 pr-2 hover:opacity-70"
          >
            <span aria-hidden>✕</span>
            <span className="max-sm:hidden">Olostep Records</span>
            {theme?.logo ? (
              <span className="flex items-center gap-3 border-l border-current/30 pl-3">
                <Stencil
                  src={theme.logo}
                  color="currentColor"
                  stencil={theme.stencil}
                  className="h-4 w-20"
                  position="left center"
                />
              </span>
            ) : (
              <span className="border-l border-current/30 pl-3">
                {theme?.brand.name ?? domain}
              </span>
            )}
          </button>
          <span className="tabular-nums opacity-70">
            {String(at + 1).padStart(2, "0")} /{" "}
            {String(tracks.length).padStart(2, "0")}
          </span>
        </div>
      </header>

      <footer className="ghs-hud absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 px-4 pb-4 font-tape text-[11px] tracking-[0.16em] uppercase sm:px-8 sm:pb-6 sm:text-xs">
        <div className="flex items-center gap-1">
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
        <p className="min-w-0 truncate opacity-70 max-sm:hidden">
          {run && !run.result ? (
            <>
              <span className="mr-2 inline-block size-2 rounded-full bg-current align-middle gh-blink" />
              {STAGES[run.stage] ?? "Recording"} · {run.pages} pages ·{" "}
              {run.tasks.reduce((s, t) => s + t.findings, 0)} findings
            </>
          ) : theme ? (
            `${theme.vinylName} vinyl · ${theme.key} · ${theme.bpm} bpm`
          ) : (
            domain
          )}
        </p>
        <button
          type="button"
          onClick={() => setList((l) => !l)}
          className="cursor-pointer rounded-full border border-current/30 px-3.5 py-2 hover:bg-current/10"
          aria-expanded={list}
        >
          ≡ Tracklist
        </button>
      </footer>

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
        className="ghs-panel h-full w-full max-w-md overflow-y-auto bg-wax p-6 text-cream sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between font-tape text-xs tracking-[0.2em] uppercase">
          <span className="text-cream/60">Tracklist</span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer hover:text-acid"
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
                className={`grid w-full cursor-pointer grid-cols-[2.5rem_1fr] items-baseline gap-2 border-b border-cream/10 py-3.5 text-left hover:text-acid ${i === at ? "text-acid" : ""}`}
              >
                <span className="font-tape text-xs">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="font-poster text-xl leading-tight tracking-wide uppercase">
                  {t.kind === "studio" ? "In the studio (live)" : t.title}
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

function Words({
  text,
  delayMs = 0,
  step = 70,
}: {
  text: string;
  delayMs?: number;
  step?: number;
}) {
  return (
    <>
      {text.split(/\s+/).map((word, i) => (
        <span
          key={i}
          className="inline-block overflow-hidden pb-[0.06em] align-bottom"
        >
          <span
            className="gh-drop inline-block"
            style={{ animationDelay: `${delayMs + i * step}ms` }}
          >
            {word}&nbsp;
          </span>
        </span>
      ))}
    </>
  );
}

function headlineSize(text: string) {
  const n = text.length;
  return n > 70
    ? "clamp(2rem,4.4vw,4rem)"
    : n > 40
      ? "clamp(2.4rem,5.6vw,5.4rem)"
      : n > 18
        ? "clamp(2.8rem,7.4vw,7.4rem)"
        : "clamp(3.4rem,11vw,11rem)";
}

function Scene({
  track,
  layout,
  at,
  total,
  domain,
  theme,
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
  total: number;
  domain: string;
  theme: BrandTheme | null;
  run: Run | null;
  error: string;
  retry: () => void;
  onExit: () => void;
  onReplay: () => void;
  static?: boolean;
}) {
  const number = String(at + 1).padStart(2, "0");
  const side = total > 5 && at >= Math.ceil(total / 2) ? "B" : "A";
  return (
    <section
      className={`ghs-scene ghs-${layout} ${still ? "" : "ghs-enter"}`}
      aria-live={still ? undefined : "polite"}
    >
      <span aria-hidden className="ghs-number font-poster">
        {number}
      </span>
      <div className="ghs-body">
        <p className="gh-fade font-tape text-xs tracking-[0.24em] uppercase opacity-70">
          {track.kind === "studio" && (
            <span className="mr-2 inline-block size-2 rounded-full bg-tomato align-middle gh-blink" />
          )}
          Side {side} · Track {number} ·{" "}
          {track.kind === "card"
            ? trackTime(track.title)
            : track.kind === "studio"
              ? "live"
              : track.kind === "intro"
                ? "Intro"
                : track.kind === "outro"
                  ? "Outro"
                  : "Interlude"}
        </p>
        {track.kind === "intro" && (
          <Intro track={track} theme={theme} domain={domain} />
        )}
        {track.kind === "band" && (
          <>
            <h2
              className="ghs-title"
              style={{ fontSize: headlineSize(track.title) }}
            >
              <Words text={track.title} />
            </h2>
            <p className="ghs-copy gh-fade" style={{ animationDelay: "380ms" }}>
              {track.body}
            </p>
          </>
        )}
        {track.kind === "charts" && <Charts track={track} />}
        {track.kind === "card" && (
          <>
            <h2
              className="ghs-title"
              style={{ fontSize: headlineSize(track.title) }}
            >
              <Words text={track.title} />
            </h2>
            <p className="ghs-copy gh-fade" style={{ animationDelay: "420ms" }}>
              {track.body}
            </p>
            {track.sources.length > 0 && (
              <p
                className="gh-fade relative z-20 mt-6 flex flex-wrap gap-2"
                style={{ animationDelay: "600ms" }}
              >
                {track.sources.slice(0, 4).map((url, k) => (
                  <a
                    key={k}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-current/30 px-3 py-1 font-tape text-[11px] tracking-[0.08em] hover:bg-current/10"
                  >
                    {hostname(url)} ↗
                  </a>
                ))}
              </p>
            )}
          </>
        )}
        {track.kind === "studio" && (
          <Studio run={run} domain={domain} error={error} retry={retry} />
        )}
        {track.kind === "outro" && (
          <Outro
            run={run}
            theme={theme}
            domain={domain}
            onExit={onExit}
            onReplay={onReplay}
          />
        )}
      </div>
    </section>
  );
}

function Intro({
  track,
  theme,
  domain,
}: {
  track: Extract<Track, { kind: "intro" }>;
  theme: BrandTheme | null;
  domain: string;
}) {
  return (
    <>
      {theme?.logo ? (
        <Stencil
          src={theme.logo}
          color="currentColor"
          stencil={theme.stencil}
          position="left center"
          className="gh-fade mt-8 h-[clamp(3rem,10vw,8rem)] w-full max-w-[38rem]"
          style={{ animationDelay: "120ms" }}
        />
      ) : (
        <h2
          className="ghs-title mt-4"
          style={{ fontSize: headlineSize(track.title) }}
        >
          <Words text={track.title} />
        </h2>
      )}
      <p
        className="ghs-title mt-4 opacity-90"
        style={{ fontSize: "clamp(2.4rem,6vw,6rem)" }}
      >
        <Words text="Greatest hits of 2026" delayMs={300} />
      </p>
      <p className="ghs-copy gh-fade" style={{ animationDelay: "700ms" }}>
        {track.body}
      </p>
      <p
        className="gh-fade mt-6 font-tape text-xs tracking-[0.18em] uppercase opacity-60"
        style={{ animationDelay: "900ms" }}
      >
        {domain}
        {theme && ` · Pressed on ${theme.vinylName} vinyl`}
      </p>
    </>
  );
}

function Charts({ track }: { track: Extract<Track, { kind: "charts" }> }) {
  return (
    <>
      <h2
        className="ghs-title"
        style={{ fontSize: "clamp(2.6rem,7vw,6.6rem)" }}
      >
        <Words text={track.title} />
      </h2>
      <ol className="mt-6 max-w-2xl">
        {track.rows.map((row, i) => (
          <li
            key={row.name + i}
            className={`gh-fade grid grid-cols-[3rem_1fr] items-baseline gap-3 border-t border-current/20 py-2.5 sm:grid-cols-[4rem_1fr] ${row.you ? "ghs-you" : ""}`}
            style={{ animationDelay: `${250 + i * 110}ms` }}
          >
            <span className="font-poster text-3xl leading-none sm:text-4xl">
              #{i + 1}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-poster text-2xl leading-tight tracking-wide uppercase sm:text-3xl">
                {row.name}
                {row.you && (
                  <span className="ml-3 align-middle font-tape text-[11px] tracking-[0.18em]">
                    ▲ new entry
                  </span>
                )}
              </span>
              <span className="block truncate text-sm opacity-65">
                {row.note}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function Studio({
  run,
  domain,
  error,
  retry,
}: {
  run: Run | null;
  domain: string;
  error: string;
  retry: () => void;
}) {
  const tasks = run?.tasks ?? [];
  const findings = tasks.reduce((s, t) => s + t.findings, 0);
  const finished = tasks.filter(
    (t) => t.status === "done" || t.status === "failed",
  ).length;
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
      <h2 className="ghs-title" style={{ fontSize: "clamp(2.8rem,8vw,8rem)" }}>
        <Words text={title} />
      </h2>
      {error ? (
        <div className="relative z-20 mt-6 flex items-center gap-4">
          <p>{error}</p>
          <button
            type="button"
            onClick={retry}
            className="cursor-pointer rounded-full bg-acid px-4 py-2 font-tape text-xs tracking-[0.14em] text-wax uppercase"
          >
            Take two
          </button>
        </div>
      ) : (
        <p className="ghs-copy gh-fade" style={{ animationDelay: "300ms" }}>
          {now ? (
            <span key={now.id + tick} className="gh-fade block">
              <span className="font-tape text-xs tracking-[0.18em] text-acid uppercase">
                Now recording · {now.agent}
              </span>
              <br />“{now.question}”
            </span>
          ) : (
            `The band is laying down ${domain}'s year. New tracks drop into the story the moment they're mastered.`
          )}
        </p>
      )}
      <dl
        className="gh-fade mt-7 flex gap-7 font-tape text-xs tracking-[0.14em] uppercase opacity-80"
        style={{ animationDelay: "450ms" }}
      >
        <Meta label="Sessions" value={`${finished}/${tasks.length || "–"}`} />
        <Meta label="Findings" value={String(findings)} />
        <Meta label="Pages" value={String(run?.pages ?? 0)} />
        <Meta label="Sites" value={String(run?.sites ?? 0)} />
      </dl>
      <Desk tasks={tasks} loading={!run && !error} />
    </>
  );
}

function Outro({
  run,
  theme,
  domain,
  onExit,
  onReplay,
}: {
  run: Run | null;
  theme: BrandTheme | null;
  domain: string;
  onExit: () => void;
  onReplay: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const ok = run?.result === "complete";
  return (
    <>
      <h2
        className="ghs-title"
        style={{ fontSize: "clamp(3.4rem,12vw,12rem)" }}
      >
        <Words text={ok ? "Out now" : "Not enough tape"} />
      </h2>
      <p className="ghs-copy gh-fade" style={{ animationDelay: "350ms" }}>
        {ok
          ? `${theme?.brand.name ?? run?.company ?? domain}: ${run?.cards.length ?? 0} tracks, pressed from ${run?.pages ?? 0} pages across ${run?.sites ?? 0} sites.`
          : (run?.reason ??
            "We couldn't find enough of the public record for a full album.")}
      </p>
      <div
        className="gh-fade relative z-20 mt-8 flex flex-wrap gap-3"
        style={{ animationDelay: "550ms" }}
      >
        <button type="button" onClick={onReplay} className="ghs-cta">
          ▶ Play from the top
        </button>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(location.href)
              .then(() => setCopied(true));
          }}
          className="ghs-cta ghs-cta-ghost"
        >
          {copied ? "Link copied" : "Share the record"}
        </button>
        <button
          type="button"
          onClick={onExit}
          className="ghs-cta ghs-cta-ghost"
        >
          Press another
        </button>
      </div>
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="opacity-70">{label}</dt>
      <dd className="mt-1 font-poster text-3xl tracking-normal">{value}</dd>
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
                className={`size-2 rounded-full ${failed ? "bg-tomato" : done ? "bg-acid" : running ? "bg-sun gh-blink" : "bg-cream/15"}`}
              />
              <div className="relative h-24 w-2.5 overflow-hidden rounded-full bg-black">
                <span
                  className={`absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-acid via-sun to-tomato transition-[height] duration-700 ${running ? "gh-meter" : ""}`}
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

function trackTime(text: string) {
  const h = hash(text);
  return `${2 + (h % 3)}:${String((h >>> 4) % 60).padStart(2, "0")}`;
}

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
