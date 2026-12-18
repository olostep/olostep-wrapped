"use client";

// 01 Ink: a drop of brand ink lands where you clicked and blooms through the page in marbled,
// domain-warped swirls. The words rise out of it on a swing; then the ink draws back.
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
uniform vec2 uOrigin;
uniform float uInk;
uniform float uClear;
varying vec2 vUv;
${NOISE}
void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  float t = uTime * 0.18;
  // Two rounds of domain warping (Inigo Quilez) give the marbled, folding ink.
  vec2 s = p * 1.7;
  vec2 q = vec2(fbm(s + vec2(0.0, t)), fbm(s + vec2(5.2, 1.3 - t)));
  vec2 r = vec2(fbm(s + 3.2 * q + vec2(1.7, 9.2) + 0.7 * t), fbm(s + 3.2 * q + vec2(8.3, 2.8) - 0.5 * t));
  float n = fbm(s + 3.0 * r);

  // Each front just clears the farthest corner at 1, wherever it starts.
  vec2 o = vec2(uOrigin.x * asp, uOrigin.y);
  float far = length(max(o, vec2(asp, 1.0) - o)) + 0.45;
  float wob = (n - 0.5) * 0.6 + (q.x - 0.5) * 0.25;
  float front = uInk * far - length(p - o) + wob;
  float back = uClear * (length(vec2(asp, 1.0)) * 0.5 + 0.45) - length(p - vec2(0.5 * asp, 0.5)) + wob;
  float edge = min(front, -back);

  vec3 navy = vec3(0.039, 0.145, 0.251);
  vec3 blue = vec3(0.075, 0.412, 0.902);
  vec3 light = vec3(0.302, 0.58, 1.0);
  vec3 col = mix(light, blue, smoothstep(0.2, 0.75, n * n * 3.0));
  col = mix(col, navy, smoothstep(0.35, 0.95, length(q) * 0.85) * 0.85);
  col = mix(col, vec3(0.62, 0.78, 1.0), smoothstep(0.55, 0.9, r.y) * 0.35);
  // Pigment pools darker at the wet edge, like a watercolour bloom.
  col = mix(col, navy, (1.0 - smoothstep(0.0, 0.07, edge)) * 0.55);

  float a = smoothstep(0.0, 0.01, edge);
  // A faint wash runs just ahead of the front.
  float halo = smoothstep(-0.08, 0.0, edge) * (1.0 - a) * 0.18;
  vec3 haloCol = light;
  gl_FragColor = vec4(col * a + haloCol * halo, a + halo);
}
`;

export default function Ink({ domain, origin, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const u = {
      uOrigin: { value: [origin.x / innerWidth, 1 - origin.y / innerHeight] },
      uInk: { value: 0 },
      uClear: { value: 0 },
    };
    const stop = shader(root, FRAGMENT, u);
    const name = SplitText.create(".sl-name", { type: "chars", mask: "chars" });
    const tag = SplitText.create(".sl-tag", { type: "words", mask: "words" });

    gsap
      .timeline({ onComplete: onDone })
      .to(u.uInk, { value: 1, duration: 2.1, ease: "power2.out" }, 0)
      .from(
        name.chars,
        {
          yPercent: 110,
          rotate: 12,
          duration: 1,
          ease: "expo.out",
          stagger: swing(0.07),
        },
        0.75,
      )
      .from(
        tag.words,
        {
          yPercent: 110,
          duration: 0.9,
          ease: "expo.out",
          stagger: swing(0.12),
        },
        1.35,
      )
      .to(
        name.chars,
        {
          yPercent: -110,
          duration: 0.55,
          ease: "power3.in",
          stagger: swing(0.035),
        },
        3.05,
      )
      .to(
        tag.words,
        { yPercent: -110, duration: 0.5, ease: "power3.in", stagger: 0.06 },
        3.15,
      )
      .to(u.uClear, { value: 1, duration: 1.4, ease: "power2.in" }, 3.2);
    return stop;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="relative text-center text-white">
        <p
          className="sl-name font-display leading-none tracking-[-0.045em]"
          style={{ fontSize: fit(domain) }}
        >
          {domain}
        </p>
        <p className="sl-tag mt-[0.6em] font-display text-[clamp(1.4rem,3.2vw,2.6rem)] tracking-[-0.02em] text-[#d9e8ff]">
          2026, wrapped.
        </p>
      </div>
    </Stage>
  );
}
