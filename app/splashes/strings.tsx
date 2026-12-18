"use client";

// 08 Strings: rows of fine lines unspool from the click and get plucked on a swing beat.
// Where they cross the words they thicken and hold still, so the domain is drawn in lines.
import gsap from "gsap";
import { Mesh, Program, Texture, Triangle } from "ogl";

import { glCanvas, type SplashProps, Stage, textMask, useScene } from "./kit";

const VERTEX = /* glsl */ `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uMask;
uniform vec2 uView;
uniform float uDpr;
uniform float uTime;
uniform vec2 uOrigin;
uniform float uIn;
uniform float uOut;
uniform float uText;
uniform float uPluck;
const float GAP = 7.0;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  float row = floor(p.y / GAP);
  float plain = 0.0;
  float word = 0.0;
  float glow = 0.0;
  for (int k = -2; k <= 2; k++) {
    float i = row + float(k);
    float y = (i + 0.5) * GAP;
    float m = texture2D(uMask, vec2(p.x, y) / uView).a * uText;
    // Each row unspools from the click sideways, rows nearer the click first;
    // on the way out, rows leave to the right with odd rows a swung beat behind.
    float lag = abs(y - uOrigin.y) / uView.y * 0.55;
    float reach = (uIn * 1.55 - lag) * uView.x * 1.1;
    float shown = smoothstep(0.0, 40.0, reach - abs(p.x - uOrigin.x));
    float leave = (uOut * 1.5 - mod(i, 2.0) * 0.12 - y / uView.y * 0.3) * uView.x * 1.2;
    shown *= smoothstep(0.0, 40.0, p.x - leave);
    // A plucked string: a standing wave whose harmonic and speed vary by row.
    float n = 1.0 + mod(i * 7.0, 4.0);
    float dy = uPluck * 18.0 * sin(3.1416 * n * p.x / uView.x) * sin(uTime * (8.0 + n * 1.7) + i * 0.9);
    float half_ = mix(0.75, 3.3, m);
    float d = abs(p.y - y - dy * (1.0 - m));
    float a = (1.0 - smoothstep(half_ - 0.6, half_ + 0.6, d)) * shown;
    plain = max(plain, a * (1.0 - m));
    // A string glows blue while it swings.
    glow = max(glow, a * (1.0 - m) * clamp(abs(dy) / 7.0, 0.0, 1.0));
    word = max(word, a * m);
  }
  vec3 line = vec3(0.6, 0.72, 0.92);
  vec3 blue = vec3(0.075, 0.412, 0.902);
  float alpha = max(plain, word);
  vec3 lit = mix(line, blue, clamp(glow / max(plain, 1e-4), 0.0, 1.0) * 0.85);
  vec3 col = (lit * plain + blue * word) / max(plain + word, 1e-4);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export default function Strings({ domain, origin, onDone }: SplashProps) {
  // The domain's size in textMask, so the tagline lines up under it.
  const size = Math.min(150, (innerWidth * 0.85) / (domain.length * 0.56));
  const ref = useScene((root) => {
    const view = glCanvas(root, 2);
    const { gl } = view;
    // A softened mask, so each line swells smoothly through a letter like an engraving.
    const sharp = textMask(domain, 1, false);
    const soft = Object.assign(document.createElement("canvas"), {
      width: sharp.width,
      height: sharp.height,
    });
    const ctx = soft.getContext("2d")!;
    ctx.filter = "blur(2.5px)";
    ctx.drawImage(sharp, 0, 0);
    const mask = new Texture(gl, {
      image: soft,
      flipY: false,
      generateMipmaps: false,
    });
    const u = {
      uMask: { value: mask },
      uView: { value: [innerWidth, innerHeight] },
      uDpr: { value: gl.drawingBufferWidth / innerWidth },
      uTime: { value: 0 },
      uOrigin: { value: [origin.x, origin.y] },
      uIn: { value: 0 },
      uOut: { value: 0 },
      uText: { value: 0 },
      uPluck: { value: 0 },
    };
    const mesh = new Mesh(gl, {
      geometry: new Triangle(gl),
      program: new Program(gl, {
        vertex: VERTEX,
        fragment: FRAGMENT,
        uniforms: u,
        depthTest: false,
      }),
    });
    view.loop((t) => {
      u.uTime.value = t;
      view.renderer.render({ scene: mesh });
    });

    // Plucks: a strong one as the lines arrive, then a swung pair (long, short) while the words hold.
    const pluck = (at: number, force: number) =>
      tl
        .to(u.uPluck, { value: force, duration: 0.07, ease: "power2.out" }, at)
        .to(
          u.uPluck,
          { value: 0.06, duration: 0.9, ease: "power2.out" },
          at + 0.07,
        );
    const tl = gsap.timeline({ onComplete: onDone });
    tl.from(".sl-veil", { opacity: 0, duration: 0.4, ease: "power1.out" }, 0)
      .to(u.uIn, { value: 1, duration: 1.2, ease: "power3.out" }, 0)
      .to(u.uText, { value: 1, duration: 1.0, ease: "power2.inOut" }, 1.25);
    pluck(0.85, 1);
    pluck(2.4, 0.5);
    pluck(2.73, 0.3);
    tl.from(
      ".sl-tag",
      { opacity: 0, y: 12, duration: 0.8, ease: "power3.out" },
      1.7,
    )
      .to(".sl-tag", { opacity: 0, duration: 0.4, ease: "power1.in" }, 3.3)
      .to(u.uOut, { value: 1, duration: 1.2, ease: "power2.in" }, 3.35)
      .to(".sl-veil", { opacity: 0, duration: 0.4, ease: "power1.in" }, 4.2);
    return view.destroy;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-veil absolute inset-0 -z-10 bg-white" />
      {/* Sits where textMask would have drawn the tagline, but crisp. */}
      <p
        className="sl-tag absolute inset-x-0 text-center font-display font-bold tracking-[-0.01em] text-[#0a2540]"
        style={{ top: `calc(46% + ${size * 0.72}px)`, fontSize: size * 0.36 }}
      >
        2026, wrapped.
      </p>
    </Stage>
  );
}
