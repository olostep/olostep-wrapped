"use client";

// 04 Scat: type only. A giant 2026 drops in digit by digit on a swing beat and bobs once,
// then glides down into its place in the tagline while the domain flips up above it.
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

import { fit, type SplashProps, Stage, swing, useScene } from "./kit";

gsap.registerPlugin(SplitText);

export default function Scat({ domain, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const big = root.querySelector<HTMLElement>(".sl-big")!;
    const slot = root.querySelector<HTMLElement>(".sl-slot")!;
    const digits = SplitText.create(big, { type: "chars" }).chars;
    // Two outlined echoes trail the digits in, like a delay on the drop.
    const echoes = gsap.utils
      .toArray<HTMLElement>(".sl-echo")
      .map((el) => SplitText.create(el, { type: "chars" }).chars);
    const name = SplitText.create(".sl-name", { type: "chars", mask: "chars" });
    // Where the big 2026 has to land: the slot's centre, at the slot's width.
    const a = big.getBoundingClientRect();
    const b = slot.getBoundingClientRect();
    const land = {
      x: b.left + b.width / 2 - (a.left + a.width / 2),
      y: b.top + b.height / 2 - (a.top + a.height / 2),
      scale: b.width / a.width,
    };

    gsap
      .timeline({ onComplete: onDone })
      .from(".sl-paper", { opacity: 0, duration: 0.45, ease: "power1.out" }, 0)
      .from(
        digits,
        {
          yPercent: -130,
          rotate: -14,
          opacity: 0,
          duration: 0.85,
          ease: "back.out(1.7)",
          stagger: swing(0.11),
        },
        0.15,
      )
      .from(
        echoes[0]!,
        {
          yPercent: -130,
          rotate: -14,
          opacity: 0,
          duration: 0.85,
          ease: "back.out(1.7)",
          stagger: swing(0.11),
        },
        0.24,
      )
      .from(
        echoes[1]!,
        {
          yPercent: -130,
          rotate: -14,
          opacity: 0,
          duration: 0.85,
          ease: "back.out(1.7)",
          stagger: swing(0.11),
        },
        0.33,
      )
      .to(
        ".sl-echo",
        {
          opacity: 0,
          scale: 1.06,
          duration: 0.6,
          ease: "power2.out",
          stagger: 0.06,
        },
        1.25,
      )
      .to(
        digits,
        {
          yPercent: -7,
          duration: 0.2,
          ease: "sine.out",
          yoyo: true,
          repeat: 1,
          stagger: swing(0.08),
        },
        1.05,
      )
      .to(big, { ...land, duration: 1.05, ease: "expo.inOut" }, 1.45)
      .from(
        name.chars,
        {
          yPercent: 105,
          rotationX: -80,
          duration: 0.95,
          ease: "expo.out",
          stagger: swing(0.045),
        },
        1.85,
      )
      .from(".sl-comma", { opacity: 0, duration: 0.3 }, 2.4)
      .from(".sl-bar", { scaleX: 0, duration: 0.7, ease: "expo.inOut" }, 2.15)
      .from(
        ".sl-rest",
        { yPercent: 100, opacity: 0, duration: 0.6, ease: "expo.out" },
        2.45,
      )
      .to(
        name.chars,
        {
          yPercent: -105,
          duration: 0.5,
          ease: "power3.in",
          stagger: swing(0.025),
        },
        3.4,
      )
      .to(
        [big, ".sl-tagline"],
        {
          y: "-=30",
          opacity: 0,
          duration: 0.45,
          ease: "power3.in",
          stagger: 0.05,
        },
        3.5,
      )
      .to(".sl-paper", { opacity: 0, duration: 0.5, ease: "power1.in" }, 3.85);
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-paper absolute inset-0 bg-white" />
      <div className="relative text-center font-display text-[#0a2540]">
        <p
          className="sl-name leading-[1.05] tracking-[-0.045em] [perspective:900px]"
          style={{ fontSize: fit(domain) }}
        >
          {domain}
        </p>
        <p className="sl-tagline mt-[0.4em] text-[clamp(2rem,4.6vw,3.8rem)] leading-none tracking-[-0.03em]">
          <span className="sl-slot invisible">2026</span>
          <span className="sl-comma">,</span>
          <span className="relative ml-[0.2em] inline-block overflow-hidden rounded-full px-[0.45em] pt-[0.06em] pb-[0.12em] align-middle">
            <span className="sl-bar absolute inset-0 origin-left rounded-full bg-brand" />
            <span className="sl-rest relative inline-block text-white">
              wrapped.
            </span>
          </span>
        </p>
      </div>
      <div className="absolute inset-0 grid place-items-center font-display text-[clamp(10rem,34vw,30rem)] leading-none tracking-[-0.03em] *:[grid-area:1/1]">
        <p className="sl-echo text-transparent [-webkit-text-stroke:2px_#9cc3ff]">
          2026
        </p>
        <p className="sl-echo text-transparent [-webkit-text-stroke:2px_#1369e6]">
          2026
        </p>
        <p className="sl-big text-[#0a2540]">2026</p>
      </div>
    </Stage>
  );
}
