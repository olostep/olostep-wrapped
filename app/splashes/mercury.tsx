"use client";

// 05 Mercury: glossy drops of blue liquid spill out of the click and dance on a swing pulse,
// run together into one drop that floods the screen, then the whole pool draws back to a point.
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

import { fit, shader, type SplashProps, Stage, swing, useScene } from "./kit";

gsap.registerPlugin(SplitText);

const FRAGMENT = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uSpread;
uniform float uMerge;
uniform float uFlood;
uniform float uDrain;
varying vec2 vUv;

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 p = (vUv - 0.5) * uRes / m;
  vec2 o = (uOrigin - 0.5) * uRes / m;
  float t = uTime;
  // Swing pulse: a strong beat, then a lighter one two thirds of the way to the next.
  float beat = fract(t / 0.9);
  float pulse = exp(-beat * 9.0) + 0.6 * exp(-fract(beat - 0.667) * 9.0);

  float f = 0.0;
  vec2 g = vec2(0.0);
  float shrink = 1.0 - uDrain;
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    vec2 dance = vec2(cos(k * 2.4 + t * (0.6 + 0.09 * k)) * (0.28 + 0.05 * mod(k, 3.0)) * uRes.x / m,
                      sin(k * 1.7 + t * (0.75 + 0.07 * k)) * 0.3);
    vec2 c = mix(mix(o, dance, uSpread), vec2(0.0), uMerge);
    float r = (0.055 + 0.03 * mod(k * 7.0, 4.0) / 3.0) * (1.0 + 0.12 * pulse) * smoothstep(0.0, 0.3, uSpread) * shrink;
    vec2 d = p - c;
    float d2 = dot(d, d) + 1e-5;
    f += r * r / d2;
    g += -2.0 * r * r * d / (d2 * d2);
  }
  // The merged drop swells past the screen corners.
  float R = uFlood * length(uRes / m) * 0.75 * shrink;
  float d2 = dot(p, p) + 1e-5;
  f += R * R / d2;
  g += -2.0 * R * R * p / (d2 * d2);

  // Distance to the surface in screen px, for a crisp anti-aliased edge.
  float px = (f - 1.0) / max(length(g), 1e-4) * m;
  float a = clamp(px + 0.5, 0.0, 1.0);

  // Sphere shading: 1/sqrt(f) is the distance from a drop's centre as a share of its
  // radius, so a lone drop is lit as a true sphere and merged ones blend.
  float q = clamp(inversesqrt(f), 0.0, 0.999);
  vec3 n = vec3(-normalize(g + 1e-6) * q, sqrt(1.0 - q * q));
  // Slow swell across the flooded surface so the pool never sits still.
  n.xy += vec2(sin(p.x * 2.6 + t * 0.9 + sin(p.y * 1.7)), cos(p.y * 3.1 - t * 1.1 + p.x)) * 0.09 * uFlood;
  n = normalize(n);
  vec3 L = normalize(vec3(-0.45, 0.55, 0.7));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 60.0);
  float sheen = pow(clamp(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 6.0);
  float fres = pow(1.0 - n.z, 1.5);

  vec3 navy = vec3(0.039, 0.145, 0.251);
  vec3 blue = vec3(0.075, 0.412, 0.902);
  vec3 light = vec3(0.55, 0.75, 1.0);
  vec3 col = mix(blue * 0.92, blue * 1.08, diff);
  col = mix(col, navy, fres * 0.7);
  // The far rim catches a pale reflection of the room.
  col += light * smoothstep(0.35, 0.9, fres) * clamp(dot(n.xy, vec2(0.5, -0.6)), 0.0, 1.0) * 0.6;
  // The flooded screen keeps only a faint highlight, so the white words stay readable.
  col += (vec3(0.6, 0.78, 1.0) * sheen * 0.22 + vec3(1.0) * spec * 0.9) * (1.0 - 0.8 * uFlood);
  gl_FragColor = vec4(col * a, a);
}
`;

export default function Mercury({ domain, origin, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const u = {
      uOrigin: { value: [origin.x / innerWidth, 1 - origin.y / innerHeight] },
      uSpread: { value: 0 },
      uMerge: { value: 0 },
      uFlood: { value: 0 },
      uDrain: { value: 0 },
    };
    const stop = shader(root, FRAGMENT, u);
    const name = SplitText.create(".sl-name", { type: "chars" });
    const tag = SplitText.create(".sl-tag", { type: "words" });

    gsap
      .timeline({ onComplete: onDone })
      .to(u.uSpread, { value: 1, duration: 1.3, ease: "power3.out" }, 0)
      .to(u.uMerge, { value: 1, duration: 0.9, ease: "power3.in" }, 1.05)
      .to(u.uFlood, { value: 1, duration: 0.8, ease: "power2.in" }, 1.55)
      .from(
        name.chars,
        {
          scale: 0,
          yPercent: 40,
          duration: 0.8,
          ease: "back.out(2.2)",
          stagger: swing(0.05),
        },
        2.05,
      )
      .from(
        tag.words,
        { scale: 0, duration: 0.7, ease: "back.out(2)", stagger: swing(0.12) },
        2.45,
      )
      .to(
        ".sl-words",
        { scale: 0.4, opacity: 0, duration: 0.55, ease: "power3.in" },
        3.55,
      )
      .to(u.uDrain, { value: 1, duration: 0.9, ease: "power3.in" }, 3.6);
    return stop;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-words relative text-center font-display text-white">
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
