"use client";

// The intro's soundtrack, synthesised on the spot (no audio files): surface
// crackle, a tape-start whoosh, kicks on the beat, and a warm chord in the
// record's key when the needle drops.

const NOTE = {
  C: 0,
  "C♯": 1,
  D: 2,
  "E♭": 3,
  E: 4,
  F: 5,
  "F♯": 6,
  G: 7,
  "A♭": 8,
  A: 9,
  "B♭": 10,
  B: 11,
};

export type Deck = ReturnType<typeof createDeck>;

let shared: AudioContext | null = null;

/** Call inside the click/submit handler: browsers only allow audio after a gesture. */
export function unlockAudio() {
  try {
    shared ??= new AudioContext();
    void shared.resume();
    return shared;
  } catch {
    return null;
  }
}

export function soundOn() {
  try {
    return localStorage.getItem("gh-sound") !== "off";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem("gh-sound", on ? "on" : "off");
  } catch {
    // Private mode: fine, it just won't be remembered.
  }
}

export function createDeck(ctx: AudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0.55;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // Vinyl surface: soft hiss plus sparse pops.
  const dust = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = dust.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    d[i] = (Math.random() * 2 - 1) * 0.04;
    if (Math.random() < 0.0004)
      d[i] = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6);
  }

  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

  const live: AudioScheduledSourceNode[] = [];
  let crackleGain: GainNode | null = null;

  function at(offset: number) {
    return ctx.currentTime + Math.max(0, offset);
  }

  return {
    crackle(offset = 0) {
      const src = ctx.createBufferSource();
      src.buffer = dust;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 5200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at(offset));
      g.gain.linearRampToValueAtTime(0.9, at(offset) + 0.3);
      src.connect(lp).connect(g).connect(master);
      src.start(at(offset));
      live.push(src);
      crackleGain = g;
    },
    whoosh(offset: number, length: number) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(180, at(offset));
      bp.frequency.exponentialRampToValueAtTime(5200, at(offset) + length);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at(offset));
      g.gain.exponentialRampToValueAtTime(0.35, at(offset) + length * 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, at(offset) + length);
      src.connect(bp).connect(g).connect(master);
      src.start(at(offset));
      src.stop(at(offset) + length + 0.05);
    },
    kick(offset: number, strength = 1) {
      const t = at(offset);
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1.1 * strength, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.5);
      // Beater click.
      const click = ctx.createBufferSource();
      click.buffer = noise;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 3000;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.25 * strength, t);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
      click.connect(hp).connect(cg).connect(master);
      click.start(t);
      click.stop(t + 0.03);
    },
    hat(offset: number) {
      const t = at(offset);
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 7500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      src.connect(hp).connect(g).connect(master);
      src.start(t);
      src.stop(t + 0.08);
    },
    /** The needle lands: a thud, then a chord in the record's key that swells and fades. */
    drop(offset: number, length: number, key: string) {
      const [name = "C", mode = "minor"] = key.split(" ");
      const root = 48 + (NOTE[name as keyof typeof NOTE] ?? 0); // around C3
      const t = at(offset);
      const third = mode === "minor" ? 3 : 4;
      const notes = [
        root - 12,
        root,
        root + third,
        root + 7,
        root + 12 + third,
      ];
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.exponentialRampToValueAtTime(2400, t + length * 0.5);
      lp.frequency.exponentialRampToValueAtTime(500, t + length);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.25);
      g.gain.setValueAtTime(0.22, t + length * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      lp.connect(g).connect(master);
      for (const [i, n] of notes.entries()) {
        for (const detune of [-7, 7]) {
          const osc = ctx.createOscillator();
          osc.type = i === 0 ? "triangle" : "sawtooth";
          osc.frequency.value = hz(n);
          osc.detune.value = detune;
          const v = ctx.createGain();
          v.gain.value = i === 0 ? 0.5 : 0.16;
          osc.connect(v).connect(lp);
          osc.start(t);
          osc.stop(t + length + 0.1);
          live.push(osc);
        }
      }
      this.kick(offset, 0.8);
    },
    /** Fade everything out over a moment and free the nodes. */
    stop(fade = 0.6) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + fade);
      crackleGain?.gain.setValueAtTime(crackleGain.gain.value, t);
      setTimeout(
        () => {
          for (const node of live) {
            try {
              node.stop();
            } catch {
              // Already stopped.
            }
          }
          master.disconnect();
        },
        fade * 1000 + 100,
      );
    },
  };
}
