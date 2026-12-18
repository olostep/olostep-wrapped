"use client";

// 06 Bloom: three soft blobs, pale, light and brand blue, grow out of the card you pressed,
// wheel to the centre and keep changing shape like they're breathing to a slow groove.
// The words sit on the blue one; then all three fold back into the card.
import gsap from "gsap";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { SplitText } from "gsap/SplitText";

import { fit, type SplashProps, Stage, swing, useScene } from "./kit";

gsap.registerPlugin(MorphSVGPlugin, SplitText);

// A smooth closed blob around (0, 0), radius about 100, from a seeded wobble per point.
function blob(seed: number, points = 9, wobble = 0.3) {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 233280 + 49297) % 2147483647) / 2147483647) % 1;
  const p = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    const r = 100 * (1 + wobble * (rand() - 0.5));
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  });
  const at = (i: number) => p[(i + points) % points]!;
  // Catmull-Rom through the points, written as cubic Béziers.
  let d = `M${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}`;
  for (let i = 0; i < points; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1.map((v) => v.toFixed(1)).join(" ")} ${c2.map((v) => v.toFixed(1)).join(" ")} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

// Each layer is lit from the top left: a lighter and a deeper stop of its colour.
const LAYERS = [
  {
    id: "pale",
    from: "#eef5ff",
    to: "#c6dbff",
    size: 1.08,
    wobble: 0.36,
    spin: 28,
  },
  {
    id: "light",
    from: "#7cb3ff",
    to: "#3a86f7",
    size: 0.94,
    wobble: 0.32,
    spin: -22,
  },
  {
    id: "blue",
    from: "#2a7cf2",
    to: "#0b52c4",
    size: 0.8,
    wobble: 0.24,
    spin: 14,
  },
];
const SHAPES = LAYERS.map((layer, i) =>
  [1, 2, 3, 4, 5, 6].map((n) => blob(n * 7 + i, 9, layer.wobble)),
);

export default function Bloom({ domain, origin, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const groups = gsap.utils.toArray<SVGGElement>(".sl-blob", root);
    const paths = groups.map((g) => g.querySelector("path")!);
    const name = SplitText.create(".sl-name", { type: "chars", mask: "chars" });
    const tag = SplitText.create(".sl-tag", { type: "words", mask: "words" });
    const W = innerWidth;
    const H = innerHeight;
    const tl = gsap.timeline({ onComplete: onDone });

    groups.forEach((g, i) => {
      const layer = LAYERS[i]!;
      // Driven through a proxy: one transform attribute is simpler than GSAP's SVG origin maths.
      const at = { x: origin.x, y: origin.y, sx: 0, sy: 0, r: 0 };
      const draw = () =>
        g.setAttribute(
          "transform",
          `translate(${at.x} ${at.y}) rotate(${at.r}) scale(${at.sx} ${at.sy})`,
        );
      draw();
      const lag = i * 0.14;
      tl.to(
        at,
        {
          sx: 0.5,
          sy: 0.5,
          duration: 0.5,
          ease: "back.out(2)",
          onUpdate: draw,
        },
        lag,
      )
        .to(
          at,
          {
            x: W / 2,
            y: H / 2,
            sx: (W / 200) * layer.size,
            sy: (H / 200) * layer.size * 1.05,
            duration: 1.3,
            ease: "expo.inOut",
            onUpdate: draw,
          },
          0.3 + lag,
        )
        .to(
          at,
          { r: layer.spin, duration: 4.6, ease: "sine.inOut", onUpdate: draw },
          0,
        )
        .to(
          at,
          {
            x: origin.x,
            y: origin.y,
            sx: 0,
            sy: 0,
            duration: 0.9,
            ease: "power3.in",
            onUpdate: draw,
          },
          3.25 + (2 - i) * 0.12,
        );
      // The shape keeps flowing, one new form per beat and a half.
      SHAPES[i]!.forEach((shape, j) => {
        tl.to(
          paths[i]!,
          { morphSVG: shape, duration: 0.75, ease: "sine.inOut" },
          j * 0.7 + lag,
        );
      });
    });

    tl.from(
      name.chars,
      { yPercent: 110, duration: 0.9, ease: "expo.out", stagger: swing(0.05) },
      1.35,
    )
      .from(
        tag.words,
        {
          yPercent: 110,
          duration: 0.8,
          ease: "expo.out",
          stagger: swing(0.12),
        },
        1.75,
      )
      .to(
        name.chars,
        {
          yPercent: -110,
          duration: 0.45,
          ease: "power3.in",
          stagger: swing(0.02),
        },
        3.0,
      )
      .to(
        tag.words,
        { yPercent: -110, duration: 0.45, ease: "power3.in" },
        3.05,
      );
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <svg className="absolute inset-0 size-full">
        <defs>
          {LAYERS.map((layer) => (
            <linearGradient
              key={layer.id}
              id={`sl-${layer.id}`}
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0" stopColor={layer.from} />
              <stop offset="1" stopColor={layer.to} />
            </linearGradient>
          ))}
        </defs>
        {LAYERS.map((layer, i) => (
          <g key={layer.id} className="sl-blob">
            <path d={SHAPES[i]![5]} fill={`url(#sl-${layer.id})`} />
          </g>
        ))}
      </svg>
      <div className="relative text-center font-display text-white">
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
    </Stage>
  );
}
