"use client";

// 07 Unfold: the card you pressed lifts off the page and opens out to fill the screen in brand
// blue, deals the year's chapters out like a hand of cards, then folds back into the card.
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { SplitText } from "gsap/SplitText";

import { fit, type SplashProps, Stage, swing, useScene } from "./kit";

gsap.registerPlugin(Flip, SplitText);

const CHAPTERS = [
  { name: "Launches", tone: "bg-white text-[#0a2540]" },
  { name: "New hires", tone: "bg-[#0a2540] text-white" },
  { name: "Milestones", tone: "bg-white text-[#0a2540]" },
  { name: "Posts", tone: "bg-[#cfe2ff] text-[#0a2540]" },
  { name: "Website", tone: "bg-white text-[#0a2540]" },
];

export default function Unfold({ domain, origin, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const sheet = root.querySelector<HTMLElement>(".sl-sheet")!;
    const card = {
      left: origin.x - origin.w / 2,
      top: origin.y - origin.h / 2,
      width: origin.w,
      height: origin.h,
    };
    gsap.set(sheet, card);
    // Flip records the card's box, the sheet takes the whole screen, and Flip animates between.
    const state = Flip.getState(sheet);
    gsap.set(sheet, { left: 0, top: 0, width: "100%", height: "100%" });
    const open = Flip.from(state, {
      duration: 1.1,
      ease: "expo.inOut",
      scale: false,
    });

    const tiles = gsap.utils.toArray<HTMLElement>(".sl-tile", root);
    const name = SplitText.create(".sl-name", { type: "chars", mask: "chars" });
    const tag = SplitText.create(".sl-tag", { type: "words", mask: "words" });

    gsap
      .timeline({ onComplete: onDone })
      .add(open, 0)
      .to(
        sheet,
        {
          backgroundColor: "#1369e6",
          borderRadius: 0,
          borderColor: "#1369e6",
          duration: 0.9,
          ease: "power2.inOut",
        },
        0.1,
      )
      .from(
        tiles,
        {
          x: (i) => origin.x - innerWidth / 2 - (i - 2) * innerWidth * 0.15,
          y: origin.y - innerHeight,
          rotate: 0,
          scale: 0.2,
          opacity: 0,
          duration: 1.1,
          ease: "back.out(1.3)",
          stagger: swing(0.12),
        },
        0.75,
      )
      .from(
        name.chars,
        {
          yPercent: 110,
          duration: 0.9,
          ease: "expo.out",
          stagger: swing(0.05),
        },
        1.0,
      )
      .from(
        tag.words,
        {
          yPercent: 110,
          duration: 0.8,
          ease: "expo.out",
          stagger: swing(0.12),
        },
        1.4,
      )
      .to(
        tiles,
        {
          y: "+=8",
          duration: 0.35,
          ease: "sine.inOut",
          yoyo: true,
          repeat: 3,
          stagger: swing(0.08),
        },
        2.0,
      )
      .to(
        tiles,
        {
          y: "+=60vh",
          rotate: 0,
          opacity: 0,
          duration: 0.6,
          ease: "power3.in",
          stagger: 0.05,
        },
        3.2,
      )
      .to(
        name.chars,
        {
          yPercent: -110,
          duration: 0.45,
          ease: "power3.in",
          stagger: swing(0.02),
        },
        3.25,
      )
      .to(tag.words, { yPercent: -110, duration: 0.45, ease: "power3.in" }, 3.3)
      .to(
        sheet,
        {
          ...card,
          backgroundColor: "#ffffff",
          borderRadius: 16,
          borderColor: "#0a25401a",
          duration: 0.95,
          ease: "expo.inOut",
        },
        3.55,
      )
      .to(sheet, { opacity: 0, duration: 0.2 }, 4.45);
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-sheet fixed overflow-hidden rounded-2xl border border-[#0a25401a] bg-white shadow-[0_30px_80px_-20px_#0a254066]" />
      <div className="relative -mt-[22vh] text-center font-display text-white">
        <p
          className="sl-name leading-none tracking-[-0.045em]"
          style={{ fontSize: fit(domain) }}
        >
          {domain}
        </p>
        <p className="sl-tag mt-[0.55em] text-[clamp(1.4rem,3.2vw,2.6rem)] tracking-[-0.02em] text-[#dce9ff]">
          2026, wrapped.
        </p>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-center">
        {CHAPTERS.map((chapter, i) => (
          <div
            key={chapter.name}
            className={`sl-tile -mx-[1vw] mb-[-7.5vw] flex aspect-[3/4] w-[clamp(7rem,15vw,14rem)] origin-bottom flex-col gap-[0.6vw] rounded-[1.2vw] p-[1.3vw] text-left font-display shadow-[0_20px_50px_-18px_#0a2540aa] ${chapter.tone}`}
            style={{
              rotate: `${(i - 2) * 7}deg`,
              translate: `0 ${Math.abs(i - 2) ** 1.6 * 1.1}vw`,
            }}
          >
            <span className="font-mono text-[clamp(0.6rem,0.9vw,0.8rem)] opacity-60">
              0{i + 1}
            </span>
            <span className="text-[clamp(1rem,2vw,1.8rem)] leading-none tracking-[-0.03em]">
              {chapter.name}
            </span>
          </div>
        ))}
      </div>
    </Stage>
  );
}
