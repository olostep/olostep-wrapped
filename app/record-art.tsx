"use client";

// The record itself, shared by the turntable and the full-screen pressing intro:
// the sleeve (a generated pattern, or the company's own branding) and the disc.
import { type CSSProperties, type ReactNode, useState } from "react";

import type { BrandTheme } from "./brand-theme";

import Image from "next/image";
import { RibbonArt } from "./wrapped-brand";

export function hash(value: string) {
  let h = 7;
  for (const char of value) h = (h * 31 + char.charCodeAt(0)) >>> 0;
  return h;
}

export function artFor(theme: BrandTheme | null) {
  return {
    palette: theme
      ? ([theme.sleeve, theme.ink, theme.accent] as const)
      : (["#1369e6", "#ffffff", "#dcecff"] as const),
  };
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
  const [bg, ink] = artFor(theme).palette;
  if (!theme)
    return (
      <div
        className={`relative size-full overflow-hidden rounded-[5px] bg-brand font-display text-white [container-type:inline-size] ${className}`}
      >
        <div className="absolute inset-x-[6%] top-[6%] flex items-center justify-between gap-2">
          {domain === "yourcompany.com" ? (
            <Image
              src="/olostep-wordmark-white.svg"
              alt="Olostep"
              width={341}
              height={102}
              className="w-[28%]"
            />
          ) : (
            <span className="truncate text-[6cqw] tracking-tight">
              {domain}
            </span>
          )}
          <span className="shrink-0 font-tape text-[3cqw] tracking-widest">
            33⅓ RPM
          </span>
        </div>
        <div className="absolute top-[9%] -left-[6%] w-[112%] -rotate-[8deg] scale-y-[.83]">
          <RibbonArt />
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-baseline justify-between border-t border-white/60 bg-brand px-[6%] pt-[4%] pb-[5%] text-[9.25cqw] leading-none tracking-[-.06em]">
          <span>Greatest Hits</span>
          <span>2026</span>
        </div>
      </div>
    );
  const title = theme?.brand.name ?? domain;
  return (
    <div
      className={`relative size-full overflow-hidden rounded-[6px] [container-type:inline-size] ${className}`}
      style={{ background: bg, color: ink }}
    >
      <BrandArt theme={theme} domain={domain} />
      <div className="absolute inset-x-[6%] top-[5%] flex items-start justify-between font-tape text-[3.4cqw] tracking-[0.18em] uppercase">
        <span className="rounded-sm px-1" style={{ background: bg }}>
          Greatest Hits
        </span>
        <span className="rounded-sm px-1" style={{ background: bg }}>
          2026
        </span>
      </div>
      {/* Title band */}
      <div
        className="absolute inset-x-0 bottom-0 flex h-[26%] items-center justify-between gap-[3cqw] px-[6%]"
        style={{ background: ink, color: bg }}
      >
        <p
          className="line-clamp-2 min-w-0 font-display leading-[0.98] tracking-[-.05em]"
          style={{ fontSize: titleSize(title) }}
        >
          {title}
        </p>
        {theme?.icon && (
          // eslint-disable-next-line @next/next/no-img-element -- remote brand icon
          <img
            src={theme.icon}
            alt=""
            className="size-[13cqw] shrink-0 rounded-[2.5cqw] object-contain"
          />
        )}
      </div>
    </div>
  );
}

/**
 * Brand artwork: the site's share image; without one, the logo as an oversized
 * stencil cut off the edge, over rings in the brand's second colour.
 */
function BrandArt({ theme, domain }: { theme: BrandTheme; domain: string }) {
  const variant = hash(domain) % 2;
  const [broken, setBroken] = useState(false);
  if (theme.image && !broken)
    return <ShareArt src={theme.image} onError={() => setBroken(true)} />;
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

/** The site's share card as the cover art, whole, over a blurred copy of itself. */
function ShareArt({ src, onError }: { src: string; onError: () => void }) {
  return (
    <div className="absolute inset-x-0 top-0 h-[74%] overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote brand art */}
      <img
        src={src}
        alt=""
        aria-hidden
        className="absolute inset-0 size-full scale-125 object-cover opacity-60 blur-xl"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- remote brand art */}
      <img
        src={src}
        alt=""
        aria-hidden
        onError={onError}
        className="absolute inset-0 size-full object-contain pt-[9%]"
      />
    </div>
  );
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
  const { palette } = artFor(theme);
  const [sleeve, ink] = palette;
  const fill = sleeve;
  const name = (
    theme?.brand.name ?? (domain === "yourcompany.com" ? "Olostep" : domain)
  ).toUpperCase();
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
          fill={ink}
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
