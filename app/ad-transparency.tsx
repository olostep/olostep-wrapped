"use client";

import { type FormEvent, useState } from "react";

import type { AdPlatformId, PlatformAds } from "../lib/ads";
import { isDomain, normalizeDomain } from "../lib/domain";

type State =
  | { status: "idle" }
  | { status: "loading"; domain: string }
  | { status: "done"; domain: string; platforms: PlatformAds[] }
  | { status: "error"; message: string };

const day = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "?";

/** Concept: every ad a company runs on Google, read from the Ads Transparency Center. */
export default function AdTransparency({
  initialDomain,
}: {
  initialDomain: string;
}) {
  const [input, setInput] = useState(initialDomain);
  const [state, setState] = useState<State>({ status: "idle" });
  const [platform, setPlatform] = useState<AdPlatformId>("SEARCH");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const domain = normalizeDomain(input);
    if (!isDomain(domain)) {
      setState({
        status: "error",
        message: "That needs to be a domain, like hubspot.com",
      });
      return;
    }
    setState({ status: "loading", domain });
    try {
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain }),
      });
      const body = (await res.json()) as {
        error?: string;
        platforms?: PlatformAds[];
      };
      if (!res.ok || !body.platforms) throw new Error(body.error);
      const platforms = body.platforms;
      setState({ status: "done", domain, platforms });
      // Open the platform with the most ads.
      const top = platforms.reduce((a, b) => (b.total > a.total ? b : a));
      setPlatform(top.platform);
    } catch (error) {
      setState({
        status: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Couldn't load the ads. Try again.",
      });
    }
  }

  const shown =
    state.status === "done"
      ? state.platforms.find((p) => p.platform === platform)
      : undefined;

  return (
    <main className="flex-1 py-10">
      <h1 className="font-display text-[2.4rem] leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-[3.6rem]">
        Every ad they run on Google.
      </h1>
      <p className="mt-4 max-w-xl text-mute">
        Search, YouTube, Maps, Play and Shopping, from Google&apos;s public Ads
        Transparency Center. US region.
      </p>

      <form
        onSubmit={onSubmit}
        className="mt-8 flex max-w-xl flex-wrap gap-3 sm:flex-nowrap"
      >
        <label htmlFor="ads-domain" className="sr-only">
          Company domain
        </label>
        <input
          id="ads-domain"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="hubspot.com"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 px-5 py-3 font-mono text-chalk outline-none placeholder:text-mute focus:border-lime"
        />
        <button
          type="submit"
          disabled={state.status === "loading"}
          className="rounded-full bg-lime px-6 py-3 font-bold text-void transition-opacity disabled:opacity-60"
        >
          {state.status === "loading" ? "Looking…" : "Find ads"}
        </button>
      </form>

      <p className="mt-3 min-h-6 text-sm text-mute" role="status">
        {state.status === "loading" &&
          `Checking 5 Google platforms for ${state.domain}. About 10 seconds.`}
        {state.status === "error" && (
          <span className="text-pink">{state.message}</span>
        )}
        {state.status === "done" &&
          `${state.platforms.reduce((n, p) => n + p.total, 0).toLocaleString("en-US")} ads found for ${state.domain}.`}
      </p>

      {state.status === "done" && (
        <>
          <div className="mt-6 flex flex-wrap gap-2">
            {state.platforms.map((p) => (
              <button
                key={p.platform}
                type="button"
                aria-pressed={p.platform === platform}
                onClick={() => setPlatform(p.platform)}
                className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                  p.platform === platform
                    ? "border-lime bg-lime/10 text-chalk"
                    : "border-white/10 bg-white/5 text-chalk/70 hover:text-chalk"
                }`}
              >
                {p.name}{" "}
                <span className="font-mono text-mute">
                  {p.error ? "!" : p.total.toLocaleString("en-US")}
                </span>
              </button>
            ))}
          </div>

          {shown && (
            <section className="mt-6" aria-label={`${shown.name} ads`}>
              {shown.error ? (
                <p className="text-pink">{shown.error}</p>
              ) : shown.ads.length === 0 ? (
                <p className="text-mute">
                  No ads found on {shown.name}. Google sometimes answers empty,
                  so try again if that looks wrong.
                </p>
              ) : (
                <>
                  {shown.total > shown.ads.length && (
                    <p className="mb-4 text-sm text-mute">
                      Showing the latest {shown.ads.length} of{" "}
                      {shown.total.toLocaleString("en-US")}.
                    </p>
                  )}
                  <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {shown.ads.map((ad) => (
                      <li
                        key={ad.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-night"
                      >
                        <div className="h-56 overflow-hidden bg-white">
                          {ad.image ? (
                            // Google's ad archive images: arbitrary sizes, not worth next/image config for a concept.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={ad.image}
                              alt={`${ad.format} ad by ${ad.advertiser}`}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full"
                            />
                          ) : (
                            <span className="grid h-full place-items-center font-mono text-xs tracking-[0.14em] text-void/60 uppercase">
                              {ad.format} ad, no preview
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col gap-1 p-4 text-sm">
                          <p className="font-bold">{ad.advertiser}</p>
                          <p className="text-mute">
                            <span className="font-mono text-xs uppercase">
                              {ad.format}
                            </span>
                            {ad.days !== null && ` · ${ad.days} days`} ·{" "}
                            {day(ad.firstShown)} – {day(ad.lastShown)}
                          </p>
                          {ad.details && (
                            <a
                              href={ad.details}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-auto pt-2 text-lime hover:underline"
                            >
                              View on Google ↗
                            </a>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
