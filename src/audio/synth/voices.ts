/** Small offline synth voices. Every function returns a mono one-shot. */

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const midiToHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

function biquadLowpass(data: Float32Array, sr: number, cutoff: number, q: number, band = false): void {
  const w = (2 * Math.PI * Math.min(cutoff, sr * 0.45)) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  const b0 = band ? alpha / a0 : (1 - cos) / 2 / a0;
  const b1 = band ? 0 : (1 - cos) / a0;
  const b2 = band ? -alpha / a0 : (1 - cos) / 2 / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    data[i] = y;
  }
}

export type KickParams = { tune: number; decay: number; drive: number; click: number };

export function kick(sr: number, p: KickParams): Float32Array {
  const n = Math.floor(sr * Math.min(0.7, p.decay * 5));
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const freq = p.tune + (p.tune * 3.4 - p.tune) * Math.exp(-t / 0.028);
    phase += (2 * Math.PI * freq) / sr;
    const amp = Math.exp(-t / p.decay);
    out[i] = Math.tanh(Math.sin(phase) * amp * p.drive) / Math.tanh(p.drive);
  }
  const clickLen = Math.floor(sr * 0.003);
  for (let i = 0; i < clickLen; i++) out[i] += p.click * (1 - i / clickLen) * (i % 2 ? 1 : -1);
  return out;
}

export function hat(sr: number, rng: Rng, decay: number, tone = 1): Float32Array {
  const n = Math.floor(sr * decay * 5);
  const out = new Float32Array(n);
  let prev = 0;
  let prev2 = 0;
  for (let i = 0; i < n; i++) {
    const x = rng() * 2 - 1;
    const hp = x - 1.7 * prev + 0.72 * prev2;
    prev2 = prev;
    prev = x;
    out[i] = hp * 0.35 * Math.exp(-i / (sr * decay)) * tone;
  }
  return out;
}

export function clap(sr: number, rng: Rng, tone = 1400): Float32Array {
  const n = Math.floor(sr * 0.28);
  const out = new Float32Array(n);
  const bursts = [0, 0.011, 0.022, 0.033];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let env = 0.55 * Math.exp(-Math.max(0, t - 0.033) / 0.07) * (t >= 0.033 ? 1 : 0);
    for (const b of bursts) if (t >= b) env = Math.max(env, Math.exp(-(t - b) / 0.006));
    out[i] = (rng() * 2 - 1) * env;
  }
  biquadLowpass(out, sr, tone, 1.2, true);
  for (let i = 0; i < n; i++) out[i] *= 2.4;
  return out;
}

export function rim(sr: number, freq: number, decay = 0.022): Float32Array {
  const n = Math.floor(sr * decay * 6);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    out[i] = (Math.sin(2 * Math.PI * freq * t) + 0.5 * Math.sin(2 * Math.PI * freq * 2.31 * t)) * Math.exp(-t / decay) * 0.6;
  }
  return out;
}

export function crash(sr: number, rng: Rng, seconds = 1.8): Float32Array {
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const x = rng() * 2 - 1;
    out[i] = (x - prev * 0.92) * 0.18 * Math.exp(-i / (sr * seconds * 0.26));
    prev = x;
  }
  return out;
}

export function subBass(sr: number, note: number, seconds: number, grit = 0.2): Float32Array {
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  const freq = midiToHz(note);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    phase += (2 * Math.PI * freq) / sr;
    const attack = Math.min(1, i / (sr * 0.004));
    const release = Math.min(1, (n - i) / (sr * 0.02));
    const s = Math.sin(phase) + grit * Math.sin(2 * phase) + grit * 0.5 * Math.sin(3 * phase);
    out[i] = Math.tanh(s * 1.3) * attack * release * 0.8;
  }
  return out;
}

export function stab(sr: number, notes: number[], seconds: number, cutoff: number, rng: Rng): Float32Array {
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  for (const note of notes) {
    for (const detune of [-0.07, 0, 0.08]) {
      const inc = midiToHz(note + detune) / sr;
      let p = rng();
      for (let i = 0; i < n; i++) {
        p += inc;
        if (p >= 1) p -= 1;
        out[i] += (2 * p - 1) * 0.11;
      }
    }
  }
  biquadLowpass(out, sr, cutoff, 1.1);
  for (let i = 0; i < n; i++) {
    const attack = Math.min(1, i / (sr * 0.003));
    out[i] *= attack * Math.exp(-i / (sr * seconds * 0.3));
  }
  return out;
}

export function pad(sr: number, notes: number[], seconds: number): Float32Array {
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  for (const note of notes) {
    const freq = midiToHz(note);
    for (const d of [0.997, 1.003]) {
      const w = (2 * Math.PI * freq * d) / sr;
      for (let i = 0; i < n; i++) {
        const v = i * w;
        out[i] += (Math.sin(v) + 0.3 * Math.sin(2 * v) + 0.12 * Math.sin(3 * v)) * 0.075;
      }
    }
  }
  const fade = sr * Math.min(seconds * 0.3, 1.2);
  for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / fade) * Math.min(1, (n - i) / fade);
  return out;
}

/** One step of a resonant acid line. */
export function acidNote(sr: number, note: number, seconds: number, cutoff: number, accent: boolean): Float32Array {
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  const inc = midiToHz(note) / sr;
  let p = 0;
  let low = 0;
  let bandPass = 0;
  const q = accent ? 0.1 : 0.17;
  for (let i = 0; i < n; i++) {
    p += inc;
    if (p >= 1) p -= 1;
    const saw = 2 * p - 1;
    const envelope = Math.exp(-i / (sr * (accent ? 0.11 : 0.07)));
    const fc = cutoff * (1 + (accent ? 5 : 2.6) * envelope);
    const f = Math.min(0.8, 2 * Math.sin((Math.PI * fc) / sr));
    low += f * bandPass;
    const high = saw - low - q * bandPass;
    bandPass += f * high;
    const amp = Math.min(1, i / (sr * 0.002)) * Math.min(1, (n - i) / (sr * 0.004));
    out[i] = Math.tanh(low * 1.6) * amp * (accent ? 0.5 : 0.36);
  }
  return out;
}
