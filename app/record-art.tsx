"use client";

// The record itself, shared by the turntable and the full-screen pressing intro:
// the sleeve (a generated pattern, or the company's own branding) and the disc.
import type { CSSProperties, ReactNode } from "react";

import type { BrandTheme } from "./brand-theme";

// [sleeve, ink on the sleeve, accent]
const PALETTES = [
  ["#ff4f2e", "#f3ead8", "#121110"],
  ["#d7ff3a", "#121110", "#3a5bff"],
  ["#3a5bff", "#f3ead8", "#ff7ad9"],
  ["#ff7ad9", "#121110", "#ffc52e"],
  ["#ffc52e", "#121110", "#ff4f2e"],
] as const;
const PATTERNS = ["sun", "stripes", "dots", "rings"] as const;
type Pattern = (typeof PATTERNS)[number];

export function hash(value: string) {
  let h = 7;
  for (const char of value) h = (h * 31 + char.charCodeAt(0)) >>> 0;
  return h;
}

export function artFor(domain: string, theme: BrandTheme | null) {
  const h = hash(domain);
  const pattern = PATTERNS[(h >>> 3) % PATTERNS.length] ?? "sun";
  if (theme)
    return {
      palette: [theme.sleeve, theme.ink, theme.accent] as const,
      pattern,
    };
  return { palette: PALETTES[h % PALETTES.length] ?? PALETTES[0], pattern };
}

/** A logo cut as a stencil in any colour, or the image itself when it has a background. */
export function Stencil({
  src,
  color,
  stencil = true,
  className = "",
  style,
  position = "center",
}: {
  src: string;
  color: string;
  stencil?: boolean;
  className?: string;
  style?: CSSProperties;
  position?: string;
}) {
  if (!stencil)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote brand art, sized by CSS
      <img
        src={src}
        alt=""
        aria-hidden
        className={`object-contain ${className}`}
        style={{ objectPosition: position, ...style }}
      />
    );
  const url = `url("${src}")`;
  return (
    <span
      aria-hidden
      className={`block ${className}`}
      style={{
        background: color,
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: position,
        maskPosition: position,
        ...style,
      }}
    />
  );
}

function titleSize(text: string) {
  // Long names wrap to two lines, so they can stay big.
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length));
  return text.length > 26 || longest > 13
    ? "7cqw"
    : text.length > 10
      ? "9cqw"
      : "13cqw";
}

export function Cover({
  domain,
  theme,
  className = "",
}: {
  domain: string;
  theme: BrandTheme | null;
  className?: string;
}) {
  const { palette, pattern } = artFor(domain, theme);
  const [bg, ink, accent] = palette;
  const title = theme?.brand.name ?? domain;
  return (
    <div
      className={`relative size-full overflow-hidden rounded-[6px] [container-type:inline-size] ${className}`}
      style={{ background: bg, color: ink }}
    >
      {theme ? (
        <BrandArt theme={theme} domain={domain} />
      ) : (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-x-0 top-0 h-[74%] w-full"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden
        >
          <Art pattern={pattern} ink={ink} accent={accent} />
        </svg>
      )}
      <div className="absolute inset-x-[6%] top-[5%] flex items-start justify-between font-tape text-[3.4cqw] tracking-[0.18em] uppercase">
        <span className="rounded-sm px-1" style={{ background: bg }}>
          Greatest Hits
        </span>
        <span className="rounded-sm px-1" style={{ background: bg }}>
          Vol. 2026
        </span>
      </div>
      <div
        className="absolute right-[6%] bottom-[29%] border-[0.5cqw] px-[1.2cqw] py-[0.6cqw] font-tape text-[2.4cqw] leading-tight tracking-[0.08em] uppercase"
        style={{ background: ink, color: bg, borderColor: ink }}
      >
        Founder advisory
        <br />
        Explicit growth
      </div>
      {/* Title band */}
      <div
        className="absolute inset-x-0 bottom-0 flex h-[26%] items-center justify-between gap-[3cqw] px-[6%]"
        style={{ background: ink, color: bg }}
      >
        <p
          className="line-clamp-2 min-w-0 font-poster leading-[0.92] uppercase"
          style={{ fontSize: titleSize(title) }}
        >
          {title}
        </p>
        {theme && (
          <p className="shrink-0 text-right font-tape text-[2.6cqw] leading-snug tracking-[0.12em] uppercase opacity-70">
            {domain}
            <br />
            {theme.key} · {theme.bpm} bpm
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Brand artwork: the logo as an oversized stencil cut off the edge, over rings in
 * the brand's second colour; or the share image as a duotone print when there's no logo.
 */
function BrandArt({ theme, domain }: { theme: BrandTheme; domain: string }) {
  const variant = hash(domain) % 2;
  if (!theme.logo && !theme.iconArt && theme.image)
    return <Duotone theme={theme} />;
  return (
    <div className="absolute inset-x-0 top-0 h-[74%] overflow-hidden">
      <svg
        viewBox="0 0 100 74"
        className="absolute inset-0 size-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
      >
        {variant === 0 ? (
          <g>
            {[58, 48, 38, 28, 18].map((r, i) => (
              <circle
                key={r}
                cx="78"
                cy="62"
                r={r}
                fill="none"
                stroke={theme.accent}
                strokeWidth={i % 2 ? 1.2 : 5}
                opacity={0.9}
                strokeDasharray={i % 2 ? "2 2" : undefined}
                className={i % 2 ? "gh-spin-svg" : "gh-spin-svg-rev"}
              />
            ))}
          </g>
        ) : (
          <g transform="rotate(-24 50 37)">
            <g className="gh-stripes">
              {Array.from({ length: 12 }, (_, i) => (
                <rect
                  key={i}
                  x="-60"
                  y={-50 + i * 14}
                  width="220"
                  height="5"
                  fill={theme.accent}
                  opacity={i % 3 === 0 ? 1 : 0.55}
                />
              ))}
            </g>
          </g>
        )}
      </svg>
      <Mark theme={theme} />
    </div>
  );
}

/** The brand's mark on the sleeve, drawn so it stays crisp and readable. */
function Mark({ theme }: { theme: BrandTheme }) {
  if (theme.logo && theme.stencil)
    return (
      <Stencil
        src={theme.logo}
        color={theme.ink}
        position="left center"
        className="absolute top-[22%] -left-[4%] h-[48%] w-[118%] -rotate-[7deg]"
      />
    );
  if (theme.logo)
    return (
      <Card>
        <Stencil
          src={theme.logo}
          color={theme.ink}
          stencil={false}
          className="size-full"
        />
      </Card>
    );
  if (theme.icon && theme.iconArt === "stencil")
    return (
      <Stencil
        src={theme.icon}
        color={theme.ink}
        className="absolute top-[10%] left-[6%] h-[78%] w-[60%] -rotate-[6deg]"
        position="left center"
      />
    );
  if (theme.icon && theme.iconArt === "card")
    return (
      <Card square>
        <Stencil
          src={theme.icon}
          color={theme.ink}
          stencil={false}
          className="size-full"
        />
      </Card>
    );
  // No usable mark: the name itself is the artwork.
  return (
    <p
      className="absolute top-[14%] -left-[2%] w-[130%] -rotate-[7deg] font-poster text-[30cqw] leading-[0.8] break-words uppercase"
      style={{ color: theme.ink }}
    >
      {theme.brand.name}
    </p>
  );
}

function Card({ children, square }: { children: ReactNode; square?: boolean }) {
  return (
    <div
      className={`absolute top-[16%] left-[7%] -rotate-[5deg] bg-[#fbf8f1] shadow-[0_2cqw_5cqw_-1cqw_rgba(0,0,0,0.45)] ${square ? "size-[48%] rounded-[12%] p-[5%]" : "h-[38%] w-[64%] rounded-[3cqw] px-[6%] py-[5%]"}`}
    >
      {children}
    </div>
  );
}

function Duotone({ theme }: { theme: BrandTheme }) {
  return (
    <div className="absolute inset-x-0 top-0 h-[74%] overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote brand art */}
      <img
        src={theme.image ?? ""}
        alt=""
        aria-hidden
        className="absolute inset-0 size-full object-cover contrast-[1.35] grayscale"
      />
      <span
        className="absolute inset-0 mix-blend-multiply"
        style={{ background: theme.sleeve }}
      />
      <span
        className="absolute inset-0 mix-blend-screen"
        style={{ background: theme.bg }}
      />
      <span
        className="absolute inset-0 opacity-25 mix-blend-overlay"
        style={{
          backgroundImage:
            "radial-gradient(circle, #000 0.7px, transparent 0.8px)",
          backgroundSize: "1.6cqw 1.6cqw",
        }}
      />
    </div>
  );
}

function Art({
  pattern,
  ink,
  accent,
}: {
  pattern: Pattern;
  ink: string;
  accent: string;
}) {
  switch (pattern) {
    case "sun":
      return (
        <g className="gh-bob">
          {[46, 38, 30, 22, 14, 7].map((r, i) => (
            <circle
              key={r}
              cx="62"
              cy="56"
              r={r}
              fill={i % 2 ? accent : ink}
              opacity={i % 2 ? 1 : 0.9}
            />
          ))}
        </g>
      );
    case "stripes":
      return (
        <g transform="rotate(-28 50 50)">
          <g className="gh-stripes">
            {Array.from({ length: 14 }, (_, i) => (
              <rect
                key={i}
                x="-60"
                y={-40 + i * 14}
                width="220"
                height="6"
                fill={i % 3 === 0 ? accent : ink}
              />
            ))}
          </g>
        </g>
      );
    case "dots":
      return (
        <g>
          {Array.from({ length: 36 }, (_, i) => {
            const x = 18 + (i % 6) * 13;
            const y = 24 + Math.floor(i / 6) * 10;
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={1.5 + ((i * 7) % 5) * 0.9}
                fill={i % 5 === 0 ? accent : ink}
                className="gh-pulse"
                style={{
                  animationDelay: `${(i % 6) * 120 + Math.floor(i / 6) * 90}ms`,
                }}
              />
            );
          })}
        </g>
      );
    case "rings":
      return (
        <g>
          {[40, 32, 24, 16, 8].map((r, i) => (
            <circle
              key={r}
              cx="58"
              cy="48"
              r={r}
              fill="none"
              stroke={i % 2 ? accent : ink}
              strokeWidth="4.5"
              strokeDasharray={i % 2 ? "6 4" : "40 8"}
              className={i % 2 ? "gh-spin-svg" : "gh-spin-svg-rev"}
            />
          ))}
        </g>
      );
  }
}

/** The disc's centre label: brand colour, the icon, the name running round the edge. */
export function Label({
  domain,
  theme,
  id,
}: {
  domain: string;
  theme: BrandTheme | null;
  id: string;
}) {
  const { palette } = artFor(domain, theme);
  const [sleeve, ink, accent] = palette;
  const fill = theme ? sleeve : accent === "#121110" ? sleeve : accent;
  const name = (theme?.brand.name ?? domain).toUpperCase();
  const text = `${name} • GREATEST HITS • 2026 • SIDE A • ${theme ? `${theme.bpm} BPM` : "33⅓ RPM"} • `;
  return (
    <div
      className="absolute inset-[33%] rounded-full"
      style={{ background: fill }}
    >
      {theme?.icon && (
        // eslint-disable-next-line @next/next/no-img-element -- remote brand icon
        <img
          src={theme.icon}
          alt=""
          aria-hidden
          className="absolute inset-[27%] size-[46%] rounded-[24%] object-cover"
        />
      )}
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 size-full"
        aria-hidden
      >
        <defs>
          <path
            id={id}
            d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0"
          />
        </defs>
        <text
          fontSize="8.5"
          letterSpacing="1"
          fill={theme ? ink : "#121110"}
          style={{ fontFamily: "var(--font-dmmono)" }}
        >
          <textPath
            href={`#${id}`}
            textLength="236"
            lengthAdjust="spacingAndGlyphs"
          >
            {text}
          </textPath>
        </text>
      </svg>
      <span className="absolute inset-[46.5%] rounded-full bg-[#0d0c0b]" />
    </div>
  );
}

/** Grooves in the brand's coloured vinyl (classic black without a brand). */
export function Grooves({ className = "" }: { className?: string }) {
  return (
    <div className={`gh-record relative size-full rounded-full ${className}`} />
  );
}
