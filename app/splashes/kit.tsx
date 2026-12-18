"use client";

// Shared kit for the Splash Lab animations (app/splash-lab.tsx).
import gsap from "gsap";
import { Mesh, Program, Renderer, Triangle } from "ogl";
import { type ReactNode, useEffect, useRef } from "react";

export type SplashProps = {
  domain: string;
  /** Centre (x, y) and size (w, h) of the card that was pressed, in viewport px. */
  origin: { x: number; y: number; w: number; h: number };
  onDone: () => void;
};

// Jazz swing: each pair of beats splits long-short (2:1), so staggers lilt instead of march.
export const swing = (beat: number) => (i: number) =>
  Math.floor(i / 2) * beat + (i % 2) * beat * (2 / 3);

// Font size that keeps the domain on one line at about 85% of the screen width.
export const fit = (domain: string, max = "9rem") =>
  `min(${max}, ${(150 / Math.max(domain.length, 6)).toFixed(2)}vw)`;

export const BRAND = {
  blue: [0.075, 0.412, 0.902],
  navy: [0.039, 0.145, 0.251],
  light: [0.302, 0.58, 1],
  pale: [0.85, 0.91, 1],
};

/** Value noise and fbm for the fragment shaders. */
export const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}
`;

const VERTEX = /* glsl */ `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position, 0.0, 1.0); }
`;

type Uniforms = Record<string, { value: unknown }>;

/**
 * A WebGL canvas prepended to parent, drawn on GSAP's ticker so it stays in step with the
 * timeline that tweens its uniforms. dpr is capped: soft fields look the same at 1.
 * shortcut: size is read once, so resizing mid-splash stretches it; fine for a 5 s splash.
 */
export function glCanvas(parent: HTMLElement, maxDpr = 1) {
  // A fresh canvas per mount: a lost context can't be reused (React remounts in dev).
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 size-full";
  parent.prepend(canvas);
  const renderer = new Renderer({
    canvas,
    dpr: Math.min(devicePixelRatio, maxDpr),
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
  });
  renderer.setSize(innerWidth, innerHeight);
  const gl = renderer.gl;
  let tick: ((time: number) => void) | undefined;
  return {
    renderer,
    gl,
    /** Calls draw(seconds since start) every frame, starting now. */
    loop: (draw: (t: number) => void) => {
      const start = gsap.ticker.time;
      tick = (time) => draw(time - start);
      tick(start);
      gsap.ticker.add(tick);
    },
    destroy: () => {
      if (tick) gsap.ticker.remove(tick);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

/**
 * A full-screen fragment shader on a glCanvas. The shader writes premultiplied colour;
 * uTime (s) and uRes (drawing-buffer px) are filled in. Returns the cleanup.
 */
export function shader(
  parent: HTMLElement,
  fragment: string,
  uniforms: Uniforms,
  maxDpr = 1,
) {
  const view = glCanvas(parent, maxDpr);
  const gl = view.gl;
  const all: Uniforms = {
    uTime: { value: 0 },
    uRes: { value: [gl.drawingBufferWidth, gl.drawingBufferHeight] },
    ...uniforms,
  };
  const program = new Program(gl, {
    vertex: VERTEX,
    fragment,
    uniforms: all,
    depthTest: false,
  });
  const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });
  view.loop((t) => {
    all.uTime!.value = t;
    view.renderer.render({ scene: mesh });
  });
  return view.destroy;
}

/**
 * The domain, with "2026, wrapped." under it unless tag is false, drawn white on a transparent viewport-sized
 * canvas: a mask for effects that build the words out of something else.
 */
export function textMask(domain: string, scale = 1, tag = true) {
  const w = Math.round(innerWidth * scale);
  const h = Math.round(innerHeight * scale);
  const canvas = Object.assign(document.createElement("canvas"), {
    width: w,
    height: h,
  });
  const ctx = canvas.getContext("2d")!;
  const size = Math.min(150 * scale, (w * 0.85) / (domain.length * 0.56));
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
  ctx.fillText(domain, w / 2, h * 0.46);
  if (tag) {
    ctx.font = `bold ${size * 0.36}px Arial, Helvetica, sans-serif`;
    ctx.fillText("2026, wrapped.", w / 2, h * 0.46 + size * 0.95);
  }
  return canvas;
}

/** Runs a GSAP setup scoped to the root element and reverts it (SplitText included) on unmount. */
export function useScene(setup: (root: HTMLDivElement) => (() => void) | void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let cleanup: (() => void) | void;
    const ctx = gsap.context(() => {
      cleanup = setup(root);
    }, root);
    return () => {
      cleanup?.();
      ctx.revert();
    };
    // The scene plays once per mount; the parent remounts it to replay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

export function Stage({
  sceneRef,
  domain,
  className = "",
  children,
}: {
  sceneRef: React.Ref<HTMLDivElement>;
  domain: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div ref={sceneRef} className={`sl ${className}`} role="status">
      <span className="sr-only">{domain}, 2026, wrapped.</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  );
}

/** Reduced motion: the words fade in on white, rest, and fade out. Nothing moves. */
export default function Calm({ domain, onDone }: SplashProps) {
  const ref = useScene((root) => {
    gsap
      .timeline({ onComplete: onDone })
      .from(root, { opacity: 0, duration: 0.5, ease: "none" })
      .from(".sl-calm", { opacity: 0, duration: 0.6, ease: "none" })
      .to(root, { opacity: 0, duration: 0.6, ease: "none" }, "+=1.4");
  });
  return (
    <Stage sceneRef={ref} domain={domain} className="bg-white">
      <p
        className="sl-calm font-display text-[#0a2540]"
        style={{ fontSize: fit(domain, "6rem") }}
      >
        {domain}
        <span className="mt-[0.5em] block text-[0.4em] tracking-[-0.02em] text-brand">
          2026, wrapped.
        </span>
      </p>
    </Stage>
  );
}
