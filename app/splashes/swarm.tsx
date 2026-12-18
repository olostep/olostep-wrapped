"use client";

// 02 Swarm: thousands of blue specks burst from the click, circle it like a slow cyclone,
// then swing into the shape of the domain, hang there, and blow away on the wind.
import gsap from "gsap";
import { Geometry, Mesh, Program } from "ogl";

import { glCanvas, type SplashProps, Stage, textMask, useScene } from "./kit";

const VERTEX = /* glsl */ `
attribute vec2 target;
attribute vec4 rand;
attribute vec3 color;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uBurst;
uniform float uGather;
uniform float uScatter;
uniform float uDpr;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float minRes = min(uRes.x, uRes.y);
  // Orbit: three spiral arms wheel round the click, the inner specks faster, like a galaxy.
  float rn = pow(rand.y, 0.8);
  float radius = mix(0.03, 0.85, rn) * minRes * uBurst;
  float arm = floor(rand.x * 3.0) / 3.0 * 6.2832;
  float angle = arm + rn * 3.4 + (rand.z - 0.5) * mix(0.9, 0.35, rn) + uTime * (2.2 - rn * 1.4);
  vec2 orbit = uOrigin + vec2(cos(angle), sin(angle) * 0.72) * radius;
  orbit += vec2(sin(uTime * 1.3 + rand.z * 9.0), cos(uTime * 1.1 + rand.w * 7.0)) * 24.0 * uBurst;

  // Gather: a staggered start, and an arc rather than a straight line.
  float g = clamp((uGather - rand.z * 0.45) / 0.55, 0.0, 1.0);
  g = g * g * (3.0 - 2.0 * g);
  vec2 dir = target - orbit;
  vec2 perp = normalize(vec2(-dir.y, dir.x) + 1e-4);
  vec2 pos = mix(orbit, target, g) + perp * sin(g * 3.1416) * (rand.w - 0.3) * 0.35 * length(dir);
  // Settled specks shimmer a little, so the words feel alive.
  pos += vec2(sin(uTime * 2.4 + rand.x * 40.0), cos(uTime * 2.1 + rand.y * 40.0)) * 0.7 * g;

  // Scatter: the wind takes them off to the upper right, the left edge first.
  float s = clamp((uScatter - (target.x / uRes.x) * 0.35 - rand.w * 0.15) / 0.5, 0.0, 1.0);
  pos += vec2(1.0, -0.45) * s * s * (300.0 + rand.y * 900.0);
  pos.y += sin(s * 5.0 + rand.x * 12.0) * 40.0 * s;

  vColor = color;
  vAlpha = (1.0 - s) * smoothstep(0.0, 0.15, uBurst);
  gl_Position = vec4(pos.x / uRes.x * 2.0 - 1.0, 1.0 - pos.y / uRes.y * 2.0, 0.0, 1.0);
  gl_PointSize = mix(1.8, 3.4, rand.w) * uDpr * (1.0 + (1.0 - g) * 0.5);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.3, d) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}
`;

const COLORS = [
  [0.075, 0.412, 0.902],
  [0.075, 0.412, 0.902],
  [0.302, 0.58, 1],
  [0.039, 0.145, 0.251],
];

// Positions inside the words, one per step px, capped so any domain stays light.
function targets(domain: string) {
  const mask = textMask(domain);
  const { width: w, height: h } = mask;
  const data = mask.getContext("2d")!.getImageData(0, 0, w, h).data;
  let lit = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 128) lit++;
  const step = Math.max(2, Math.ceil(Math.sqrt(lit / 26000)));
  const out: number[] = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step)
      if (data[(y * w + x) * 4 + 3]! > 128) out.push(x, y);
  return out;
}

export default function Swarm({ domain, origin, onDone }: SplashProps) {
  const ref = useScene((root) => {
    const view = glCanvas(root, 2);
    const { gl } = view;
    const target = targets(domain);
    const n = target.length / 2;
    const rand = new Float32Array(n * 4).map(() => Math.random());
    const color = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.set(COLORS[i % COLORS.length]!, i * 3);
    const u = {
      uTime: { value: 0 },
      uRes: { value: [innerWidth, innerHeight] },
      uOrigin: { value: [origin.x, origin.y] },
      uBurst: { value: 0 },
      uGather: { value: 0 },
      uScatter: { value: 0 },
      uDpr: { value: gl.drawingBufferWidth / innerWidth },
    };
    const mesh = new Mesh(gl, {
      mode: gl.POINTS,
      geometry: new Geometry(gl, {
        target: { size: 2, data: new Float32Array(target) },
        rand: { size: 4, data: rand },
        color: { size: 3, data: color },
      }),
      program: new Program(gl, {
        vertex: VERTEX,
        fragment: FRAGMENT,
        uniforms: u,
        transparent: true,
        depthTest: false,
      }),
    });
    view.loop((t) => {
      u.uTime.value = t;
      view.renderer.render({ scene: mesh });
    });

    gsap
      .timeline({ onComplete: onDone })
      .from(".sl-veil", { opacity: 0, duration: 0.5, ease: "power1.out" }, 0)
      .to(u.uBurst, { value: 1, duration: 1.4, ease: "expo.out" }, 0)
      .to(u.uGather, { value: 1, duration: 1.9, ease: "power2.inOut" }, 0.6)
      .to(u.uScatter, { value: 1, duration: 1.2, ease: "power1.in" }, 3.45)
      .to(".sl-veil", { opacity: 0, duration: 0.5, ease: "power1.in" }, 4.2);
    return view.destroy;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-veil absolute inset-0 -z-10 bg-white" />
    </Stage>
  );
}
