import Image from "next/image";
export function Header({
  label,
  inside = true,
}: {
  label: string;
  inside?: boolean;
}) {
  return (
    <header className="sticky top-0 z-20 h-[57px] border-b border-black/8 bg-white/80 backdrop-blur-sm md:h-[66px]">
      <div className="page-width flex h-full items-center justify-between">
        <div className="flex items-center gap-2.5 sm:gap-4">
          <Wordmark className="w-20 max-[350px]:w-17 sm:w-25" />
          <span className="border-l border-black/20 pl-2 font-display text-base tracking-tight sm:pl-3 sm:text-lg">
            {label}
          </span>
        </div>
        {inside && (
          <a
            href="#inside"
            className="inline-flex h-8 items-center rounded-full border border-gray-200 bg-white px-3 text-sm transition-colors hover:bg-beige max-[350px]:px-2 sm:px-4"
          >
            What’s inside
          </a>
        )}
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="border-t border-black/10 bg-beige">
      <div className="page-width flex items-center justify-between gap-4 py-9 text-sm text-secondary">
        <Wordmark />
        <p>© 2026 Olostep</p>
      </div>
    </footer>
  );
}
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

export function Arrow({ className = "size-5" }: { className?: string }) {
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

export function Globe({ className }: { className: string }) {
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

// A sheaf of parallel curves folds over itself like a piece of ribbon.
export function RibbonArt() {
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

export function Burst() {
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

export function Bands({ record = false }: { record?: boolean }) {
  const topics = record
    ? [
        "Opening act",
        "First big move",
        "On repeat",
        "Plot twist",
        "Record scratch",
        "Encore",
        "The crowd goes wild",
        "Then vs. now",
        "Your 2026 cover",
      ]
    : [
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
                  {record ? "Greatest Hits 2026" : "2026 Wrapped"}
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
