"use client";

import { FormEvent, useState } from "react";

const SOURCES = [
  "X posts",
  "LinkedIn",
  "the team",
  "the changelog",
  "the site",
];

function normalizeDomain(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split(/[/?#]/)[0]
      ?.replace(/\.$/, "") ?? ""
  );
}

function isDomain(value: string) {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    value,
  );
}

export default function Home() {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState<string | null>(null);

  const typed = normalizeDomain(raw);
  const preview = isDomain(typed) ? typed : "";
  const masthead = reading ?? (preview || "yourcompany.com");
  const ghost = !reading && !preview;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const domain = normalizeDomain(raw);
    if (!isDomain(domain)) {
      setError("That needs to be a domain, like northwind.com.");
      setReading(null);
      return;
    }
    setError("");
    setReading(domain);
  }

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <p
        aria-hidden
        className="pointer-events-none absolute -top-6 -left-3 font-serif text-[22vw] leading-[0.8] font-normal tracking-[-0.04em] text-transparent italic"
        style={{ WebkitTextStroke: "1px rgba(28,25,22,0.14)" }}
      >
        2026
      </p>

      <div className="relative z-10 mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-5 sm:px-8">
        <header className="flex items-end justify-between gap-6 border-b border-ink pb-3">
          <div>
            <p className="font-serif text-2xl leading-none tracking-[-0.03em] italic">
              Olostep Wrapped
            </p>
            <p className="mt-1 font-mono text-[11px] tracking-[0.14em] text-pencil uppercase">
              Vol. 01 · The public record
            </p>
          </div>
          <p className="hidden text-right font-mono text-[11px] tracking-[0.12em] text-pencil uppercase sm:block">
            New York · San Francisco
            <br />
            Seed through Series D
          </p>
        </header>

        <main className="grid flex-1 items-center gap-12 py-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16 lg:py-6">
          <section>
            <h1 className="max-w-xl font-serif text-[3.4rem] leading-[0.9] font-normal tracking-[-0.035em] sm:text-7xl">
              Post the year
              <span className="italic text-red"> you actually had.</span>
            </h1>
            <p className="mt-6 max-w-md text-[17px] leading-snug text-ink/80">
              Type the domain. We read what the company, the founders, and the
              team put on the public internet this year, then hand you a recap
              worth posting.
            </p>

            <form onSubmit={onSubmit} className="mt-10 max-w-lg">
              <label
                htmlFor="domain"
                className="font-mono text-[11px] tracking-[0.16em] text-pencil uppercase"
              >
                Company domain
              </label>
              <input
                id="domain"
                name="domain"
                value={raw}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="northwind.com"
                onChange={(event) => {
                  setRaw(event.target.value);
                  if (error) setError("");
                  if (reading) setReading(null);
                }}
                style={{ fontSize: raw.length > 22 ? "1.75rem" : undefined }}
                className="mt-2 w-full border-b border-ink bg-transparent py-2 font-serif text-4xl tracking-[-0.03em] italic outline-none placeholder:text-pencil/50 focus:border-red sm:text-5xl"
              />
              <button
                type="submit"
                className="mt-4 bg-red px-4 py-3 font-mono text-[11px] tracking-[0.16em] text-paper uppercase transition-colors hover:bg-ink"
              >
                Read 2026
              </button>
              {error ? (
                <p className="mt-3 font-mono text-xs text-red">{error}</p>
              ) : (
                <p className="mt-3 font-mono text-xs text-pencil">
                  A light roast. Still on your side.
                </p>
              )}
            </form>
          </section>

          <StoryCard
            domain={masthead}
            ghost={ghost}
            reading={Boolean(reading)}
          />
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-rule py-4 font-mono text-[11px] tracking-[0.14em] text-pencil uppercase">
          <p>{SOURCES.join("  ·  ")}</p>
          <p>via olostep.com</p>
        </footer>
      </div>
    </div>
  );
}

function StoryCard({
  domain,
  ghost,
  reading,
}: {
  domain: string;
  ghost: boolean;
  reading: boolean;
}) {
  return (
    <aside className="relative mx-auto w-full max-w-[340px] lg:mx-0">
      <span className="absolute -top-3 -left-3 size-4 border-t border-l border-ink" />
      <span className="absolute -top-3 -right-3 size-4 border-t border-r border-ink" />
      <span className="absolute -bottom-3 -left-3 size-4 border-b border-l border-ink" />
      <span className="absolute -right-3 -bottom-3 size-4 border-r border-b border-ink" />

      <div className="border border-ink bg-[#f7f3ea] px-6 py-7">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.16em] text-pencil uppercase">
          <span>Story</span>
          <span>01 / 2026</span>
        </div>
        <p
          className={`mt-8 font-serif text-[2rem] leading-[0.95] tracking-[-0.03em] break-words italic ${ghost ? "text-pencil/40" : "text-ink"}`}
        >
          {domain}
        </p>
        <p className="mt-3 font-mono text-[11px] tracking-[0.14em] text-pencil uppercase">
          {reading ? "Reading the public record" : "Waiting on a domain"}
        </p>

        <div className="mt-8 space-y-4 border-t border-ink pt-5">
          {reading ? (
            SOURCES.map((source) => (
              <p
                key={source}
                className="flex items-baseline justify-between gap-4"
              >
                <span className="font-mono text-[11px] tracking-[0.14em] uppercase">
                  {source}
                </span>
                <span className="font-serif text-lg italic text-red">
                  reading
                </span>
              </p>
            ))
          ) : (
            <>
              <Stat label="Team" value="—" />
              <Stat label="Shipped" value="—" />
              <Stat label="The site" value="Jan → Dec" />
            </>
          )}
        </div>

        <p className="mt-8 font-serif text-xl leading-tight italic">
          {reading
            ? "hey — this is the year, from everything you already posted."
            : "hey, we’ve done this and this."}
        </p>
      </div>
    </aside>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex items-baseline justify-between gap-4">
      <span className="font-mono text-[11px] tracking-[0.14em] text-pencil uppercase">
        {label}
      </span>
      <span className="font-serif text-lg italic">{value}</span>
    </p>
  );
}
