"use client";

// 09 Halftone: a field of dots switches on from the click, swells in ripples on a swing beat,
// and the dots inside the domain grow until the name prints itself in brand blue.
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
uniform float uShow;
uniform float uText;
uniform float uOut;
uniform vec3 uRings;
const float CELL = 12.0;

void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 c = (floor(p / CELL) + 0.5) * CELL;
  float far = length(max(uOrigin, uView - uOrigin)) + 200.0;
  float d = length(c - uOrigin);
  float m = texture2D(uMask, c / uView).a * uText;

  // Ripples: each ring is a swell travelling out from the click (uRings: three radii, 0 to 1).
  float ring = 0.0;
  for (int i = 0; i < 3; i++) {
    float r = uRings[i] * far;
    ring = max(ring, exp(-pow((d - r) / 90.0, 2.0)) * (1.0 - uRings[i] * 0.6) * step(0.001, uRings[i]));
  }
  float shimmer = 0.22 + 0.08 * sin(c.x * 0.018 + c.y * 0.013 + uTime * 1.7);
  // A slow diagonal swell keeps rolling through the field while the name holds.
  float swell = 0.5 * pow(0.5 + 0.5 * sin(dot(c, vec2(0.0055, 0.0035)) - uTime * 2.1), 8.0);
  ring = max(ring, swell * uText);
  float size = max(max(shimmer, ring * 0.85), m);
  size *= smoothstep(0.0, 120.0, uShow * far - d);
  // Out: dots shrink away from the centre outwards.
  size *= 1.0 - smoothstep(-80.0, 80.0, uOut * (length(uView) * 0.6 + 160.0) - length(c - uView * 0.5));

  float radius = size * CELL * 0.56;
  float dot_ = 1.0 - smoothstep(radius - 0.75, radius + 0.75, length(p - c));
  vec3 pale = vec3(0.72, 0.82, 0.96);
  vec3 blue = vec3(0.075, 0.412, 0.902);
  vec3 col = mix(pale, blue, clamp(m * 1.2 + ring * 0.9, 0.0, 1.0));
  gl_FragColor = vec4(col * dot_, dot_);
}
`;

export default function Halftone({ domain, origin, onDone }: SplashProps) {
  const size = Math.min(150, (innerWidth * 0.85) / (domain.length * 0.56));
  const ref = useScene((root) => {
    const view = glCanvas(root, 2);
    const { gl } = view;
    const sharp = textMask(domain, 1, false);
    const soft = Object.assign(document.createElement("canvas"), {
      width: sharp.width,
      height: sharp.height,
    });
    const ctx = soft.getContext("2d")!;
    ctx.filter = "blur(3px)";
    ctx.drawImage(sharp, 0, 0);
    const rings = [0, 0, 0];
    const u = {
      uMask: {
        value: new Texture(gl, {
          image: soft,
          flipY: false,
          generateMipmaps: false,
        }),
      },
      uView: { value: [innerWidth, innerHeight] },
      uDpr: { value: gl.drawingBufferWidth / innerWidth },
      uTime: { value: 0 },
      uOrigin: { value: [origin.x, origin.y] },
      uShow: { value: 0 },
      uText: { value: 0 },
      uOut: { value: 0 },
      uRings: { value: rings },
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

    // Three swells: a long gap then a short one, the swing's long-short.
    const ring = (i: number, at: number) =>
      tl.fromTo(
        rings,
        { [i]: 0 },
        { [i]: 1, duration: 1.8, ease: "power1.out" },
        at,
      );
    const tl = gsap.timeline({ onComplete: onDone });
    tl.from(".sl-veil", { opacity: 0, duration: 0.4, ease: "power1.out" }, 0)
      .to(u.uShow, { value: 1, duration: 1.1, ease: "power2.out" }, 0)
      .to(u.uText, { value: 1, duration: 1.0, ease: "power2.inOut" }, 1.1);
    ring(0, 0.1);
    ring(1, 0.75);
    ring(2, 1.0);
    tl.from(
      ".sl-tag",
      { opacity: 0, y: 12, duration: 0.8, ease: "power3.out" },
      1.7,
    )
      .to(".sl-tag", { opacity: 0, duration: 0.4, ease: "power1.in" }, 3.25)
      .to(u.uOut, { value: 1, duration: 1.1, ease: "power2.in" }, 3.3)
      .to(".sl-veil", { opacity: 0, duration: 0.4, ease: "power1.in" }, 4.1);
    return view.destroy;
  });

  return (
    <Stage sceneRef={ref} domain={domain}>
      <div className="sl-veil absolute inset-0 -z-10 bg-white" />
      <p
        className="sl-tag absolute inset-x-0 text-center font-display font-bold tracking-[-0.01em] text-[#0a2540]"
        style={{ top: `calc(46% + ${size * 0.72}px)`, fontSize: size * 0.36 }}
      >
        2026, wrapped.
      </p>
    </Stage>
  );
}
