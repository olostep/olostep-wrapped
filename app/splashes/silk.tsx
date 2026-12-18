"use client";

// 03 Silk: a sheet of blue satin is drawn across the screen on a diagonal, its folds rolling
// slowly under a soft light. The words settle onto it out of a blur; then the sheet slides off.
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

import { fit, shader, type SplashProps, Stage, swing, useScene } from "./kit";

gsap.registerPlugin(SplitText);

const FRAGMENT = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uRes;
uniform float uIn;
uniform float uOut;
varying vec2 vUv;

// Folds: crossing waves, each bent by the next, so the cloth drapes instead of corrugating.
float h(vec2 p, float t) {
  p.x += sin(p.y * 1.1 + t * 0.5) * 0.45;
  float v = sin(p.x * 2.6 + sin(p.y * 1.7 + t * 0.6) * 1.3 + t * 0.35);
  v += 0.55 * sin(p.x * 4.1 - p.y * 1.9 + t * 0.8 + sin(p.x * 1.2 - t * 0.3) * 1.8);
  v += 0.25 * sin(p.y * 5.0 + p.x * 1.3 - t * 0.7);
  return v;
}

void main() {
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(vUv.x * asp, vUv.y) * 1.6;
  float t = uTime;
  vec2 e = vec2(0.003, 0.0);
  float c = h(p, t);
  vec3 n = normalize(vec3(-(h(p + e.xy, t) - c) / e.x, -(h(p + e.yx, t) - c) / e.x, 6.0));

  vec3 light = normalize(vec3(-0.5, 0.6, 0.65));
  float diff = clamp(dot(n, light) * 0.5 + 0.5, 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-light, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 18.0);

  vec3 navy = vec3(0.039, 0.145, 0.251);
  vec3 blue = vec3(0.075, 0.412, 0.902);
  vec3 light2 = vec3(0.45, 0.68, 1.0);
  vec3 col = mix(navy, blue, smoothstep(0.1, 0.65, diff));
  col = mix(col, light2, smoothstep(0.65, 1.0, diff) * 0.6);
  col += vec3(0.9, 0.95, 1.0) * spec * 0.35;

  // The sheet's leading and trailing edges run on a diagonal and ripple with the folds.
  float d = vUv.x * 0.8 + (1.0 - vUv.y) * 0.35 + c * 0.03;
  float lead = uIn * 1.5 - 0.15 - d;
  float trail = d - (uOut * 1.5 - 0.15);
  float edge = min(lead, trail);
  float a = smoothstep(0.0, 0.004, edge);
  // A darker hem where the cloth turns under.
  col *= mix(0.55, 1.0, smoothstep(0.0, 0.05, edge));
  gl_FragColor = vec4(col * a, a);
}
`;

export default function Silk({ domain, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const u = { uIn: { value: 0 }, uOut: { value: 0 } };
    const stop = shader(root, FRAGMENT, u);
    const name = SplitText.create(".sl-name", { type: "chars" });
    const tag = SplitText.create(".sl-tag", { type: "words" });
    const blurIn = {
      opacity: 0,
      filter: "blur(14px)",
      x: 36,
      ease: "power3.out",
    };

    gsap
      .timeline({ onComplete: onDone })
      .to(u.uIn, { value: 1, duration: 1.7, ease: "power2.inOut" }, 0)
      .from(name.chars, { ...blurIn, duration: 1.1, stagger: swing(0.06) }, 0.9)
      .from(tag.words, { ...blurIn, duration: 1, stagger: swing(0.14) }, 1.5)
      .to(
        ".sl-words",
        {
          opacity: 0,
          filter: "blur(10px)",
          x: -30,
          duration: 0.5,
          ease: "power2.in",
        },
        3.2,
      )
      .to(u.uOut, { value: 1, duration: 1.5, ease: "power2.inOut" }, 3.3);
    return stop;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-words relative text-center text-white [text-shadow:0_2px_28px_#0a254059]">
        <p
          className="sl-name font-display leading-none tracking-[-0.045em]"
          style={{ fontSize: fit(domain) }}
        >
          {domain}
        </p>
        <p className="sl-tag mt-[0.55em] font-display text-[clamp(1.4rem,3.2vw,2.6rem)] tracking-[-0.02em] text-[#dce9ff]">
          2026, wrapped.
        </p>
      </div>
    </Stage>
  );
}
