"use client";

// 10 Aurora: a soft light of brand blues rises over the page like dawn, drifting and folding.
// The domain pulls into focus as its letters close up, a glint runs across it, then the light sets.
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

import {
  fit,
  NOISE,
  shader,
  type SplashProps,
  Stage,
  swing,
  useScene,
} from "./kit";

gsap.registerPlugin(SplitText);

const FRAGMENT = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uRes;
uniform float uRise;
varying vec2 vUv;
${NOISE}

vec3 blob(vec3 col, vec3 tint, vec2 p, vec2 at, float r, float k) {
  return mix(col, tint, exp(-dot(p - at, p - at) / (r * r)) * k);
}

void main() {
  float asp = uRes.x / uRes.y;
  float t = uTime * 0.55;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  // A gentle warp makes the colours fold into each other instead of sitting as round spots.
  p += (vec2(fbm(p * 1.4 + t * 0.3), fbm(p * 1.4 + 4.0 - t * 0.25)) - 0.5) * 0.45;

  vec3 col = vec3(1.0);
  col = blob(col, vec3(0.82, 0.89, 1.0), p, vec2(asp * (0.5 + 0.3 * sin(t * 0.7)), 0.75 + 0.1 * cos(t * 0.6)), 0.65, 0.9);
  col = blob(col, vec3(0.3, 0.58, 1.0), p, vec2(asp * (0.15 + 0.1 * cos(t * 0.8)), 0.2 + 0.12 * sin(t * 0.9)), 0.5, 0.95);
  col = blob(col, vec3(0.075, 0.412, 0.902), p, vec2(asp * (0.85 + 0.08 * sin(t * 0.5)), 0.12 + 0.1 * cos(t * 0.7)), 0.45, 1.0);
  col = blob(col, vec3(0.039, 0.145, 0.251), p, vec2(asp * (0.62 + 0.15 * cos(t * 0.45)), -0.12), 0.3, 0.8);
  col = blob(col, vec3(0.55, 0.78, 1.0), p, vec2(asp * (0.92 + 0.05 * cos(t)), 0.85 + 0.08 * sin(t * 1.2)), 0.4, 0.8);
  // Keep the middle bright so the navy words read.
  vec2 q = vec2((vUv.x - 0.5) * asp, vUv.y - 0.52);
  col = mix(col, vec3(0.97, 0.98, 1.0), exp(-dot(q, q) / 0.09) * 0.75);

  // The light rises from the bottom behind a slow, rolling horizon.
  float x = vUv.x * asp;
  float horizon = uRise * 1.5 - 0.25 + 0.06 * sin(x * 2.7 + uTime * 1.3) + 0.03 * sin(x * 6.1 - uTime * 1.9);
  float a = smoothstep(horizon + 0.04, horizon - 0.04, vUv.y);
  // A faint brighter rim on the horizon.
  col += vec3(0.25, 0.35, 0.5) * exp(-pow((vUv.y - horizon) / 0.03, 2.0)) * 0.35;
  // Grain hides gradient banding.
  col += (hash(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.025;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * a, a);
}
`;

export default function Aurora({ domain, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const u = { uRise: { value: 0 } };
    const stop = shader(root, FRAGMENT, u, 1);
    const tag = SplitText.create(".sl-tag", { type: "words" });

    gsap
      .timeline({ onComplete: onDone })
      .to(u.uRise, { value: 1, duration: 1.7, ease: "power2.inOut" }, 0)
      .from(
        ".sl-name",
        {
          opacity: 0,
          letterSpacing: "0.35em",
          filter: "blur(16px)",
          duration: 1.4,
          ease: "expo.out",
        },
        0.85,
      )
      .from(
        tag.words,
        {
          opacity: 0,
          y: 18,
          filter: "blur(8px)",
          duration: 1,
          ease: "expo.out",
          stagger: swing(0.14),
        },
        1.35,
      )
      .fromTo(
        ".sl-name",
        { backgroundPosition: "120% 0" },
        { backgroundPosition: "-20% 0", duration: 1.2, ease: "power2.inOut" },
        2.0,
      )
      .to(
        ".sl-words",
        {
          opacity: 0,
          y: -24,
          filter: "blur(10px)",
          duration: 0.55,
          ease: "power2.in",
        },
        3.2,
      )
      .to(u.uRise, { value: 0, duration: 1.3, ease: "power2.inOut" }, 3.3);
    return stop;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-words relative text-center font-display">
        {/* The glint is a light band in the text's own gradient fill, swept across once. */}
        <p
          className="sl-name bg-[linear-gradient(100deg,#0a2540_42%,#7fb4ff_50%,#0a2540_58%)] bg-[length:300%_100%] bg-clip-text leading-[1.1] tracking-[-0.045em] text-transparent"
          style={{ fontSize: fit(domain) }}
        >
          {domain}
        </p>
        <p className="sl-tag mt-[0.45em] text-[clamp(1.4rem,3.2vw,2.6rem)] tracking-[-0.02em] text-brand">
          2026, wrapped.
        </p>
      </div>
    </Stage>
  );
}
