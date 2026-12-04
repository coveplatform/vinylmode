/**
 * Offline tempo and beat analysis. It runs in a worker, never on the audio
 * thread, and its results are estimates the listener can correct.
 *
 * Essentia.js was evaluated and left out: it is AGPL-licensed and adds a large
 * WASM download, while constant-tempo dance music is served well by this
 * onset-envelope method. See docs/ARCHITECTURE.md.
 */

export type TempoAnalysis = {
  bpm: number;
  /** Time of the first beat in seconds. */
  firstBeat: number;
  /** Index (0 to 3) of the beat estimated to fall on bar starts. */
  downbeatOffset: number;
  /** 0 to 1. */
  confidence: number;
  /** Half and double-time readings of the same pulse. */
  candidates: number[];
};

const HOP = 128;
const COARSE = 4; // coarse envelope is HOP * COARSE

/** Half-wave rectified energy flux, weighted towards low frequencies. */
export function onsetEnvelope(samples: Float32Array, sampleRate: number): { env: Float32Array; hopSeconds: number } {
  const frames = Math.floor(samples.length / HOP);
  const env = new Float32Array(frames);
  const a = 1 - Math.exp((-2 * Math.PI * 200) / sampleRate);
  let low = 0;
  let previousLow = 0;
  let previousAll = 0;
  let pos = 0;
  for (let f = 0; f < frames; f++) {
    let lowEnergy = 0;
    let allEnergy = 0;
    for (let i = 0; i < HOP; i++, pos++) {
      const s = samples[pos];
      low += (s - low) * a;
      lowEnergy += low * low;
      allEnergy += s * s;
    }
    const lowLevel = Math.sqrt(lowEnergy / HOP);
    const allLevel = Math.sqrt(allEnergy / HOP);
    env[f] = Math.max(0, lowLevel - previousLow) * 2 + Math.max(0, allLevel - previousAll);
    previousLow = lowLevel;
    previousAll = allLevel;
  }
  return { env, hopSeconds: HOP / sampleRate };
}

function coarseEnvelope(env: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(env.length / COARSE));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let j = 0; j < COARSE; j++) sum += env[i * COARSE + j];
    out[i] = sum;
  }
  // Remove the local mean so that autocorrelation sees pulses, not loudness.
  const w = 40;
  const smooth = new Float32Array(out.length);
  let acc = 0;
  for (let i = 0; i < out.length; i++) {
    acc += out[i];
    if (i >= w) acc -= out[i - w];
    smooth[i] = acc / Math.min(i + 1, w);
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, out[i] - smooth[i]);
  return out;
}

/** Prior towards club tempos, so that double readings are not picked by accident. */
function tempoWeight(bpm: number): number {
  const octaves = Math.log2(bpm / 124);
  return Math.exp(-0.5 * (octaves / 0.75) ** 2);
}

function combScore(env: Float32Array, hopSeconds: number, bpm: number): { score: number; phase: number } {
  const period = 60 / bpm / hopSeconds;
  const phases = Math.ceil(period);
  let best = 0;
  let bestPhase = 0;
  for (let p = 0; p < phases; p += 2) {
    let sum = 0;
    let count = 0;
    for (let t = p; t < env.length; t += period) {
      const i = Math.round(t);
      if (i < env.length) {
        sum += env[i] + 0.6 * ((env[i - 1] ?? 0) + (env[i + 1] ?? 0));
        count++;
      }
    }
    const score = count ? sum / count : 0;
    if (score > best) {
      best = score;
      bestPhase = p;
    }
  }
  return { score: best, phase: bestPhase * hopSeconds };
}

export function analyzeTempo(samples: Float32Array, sampleRate: number): TempoAnalysis {
  const { env, hopSeconds } = onsetEnvelope(samples, sampleRate);
  const coarse = coarseEnvelope(env);
  const coarseHop = hopSeconds * COARSE;

  // Autocorrelate from 60 to 200 BPM over the busiest two minutes at most.
  const span = Math.min(coarse.length, Math.round(120 / coarseHop));
  const offset = Math.max(0, Math.floor((coarse.length - span) / 2));
  const window = coarse.subarray(offset, offset + span);
  const minLag = Math.floor(60 / 200 / coarseHop);
  const maxLag = Math.ceil(60 / 60 / coarseHop);
  const peaks: Array<{ bpm: number; value: number }> = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < window.length; i++) sum += window[i] * window[i + lag];
    const bpm = 60 / (lag * coarseHop);
    peaks.push({ bpm, value: (sum / Math.max(1, window.length - lag)) * tempoWeight(bpm) });
  }
  peaks.sort((a, b) => b.value - a.value);
  const coarseBpm = peaks[0]?.bpm ?? 120;

  // Refine against the whole track with a comb.
  let bestBpm = coarseBpm;
  let best = combScore(env, hopSeconds, coarseBpm);
  const scan = (centre: number, radius: number, step: number) => {
    for (let candidate = centre - radius; candidate <= centre + radius; candidate += step) {
      const result = combScore(env, hopSeconds, candidate);
      if (result.score > best.score) {
        best = result;
        bestBpm = candidate;
      }
    }
  };
  scan(coarseBpm, 2.5, 0.05);
  scan(bestBpm, 0.06, 0.01);

  let total = 0;
  for (let i = 0; i < env.length; i++) total += env[i];
  const mean = total / Math.max(1, env.length);
  const contrast = mean > 0 ? best.score / (2.2 * mean) : 0;
  const confidence = Math.max(0, Math.min(1, (contrast - 1) / 6));

  const period = 60 / bestBpm;
  const firstBeat = refineFirstBeat(env, hopSeconds, best.phase, period);
  const downbeatOffset = estimateDownbeat(samples, sampleRate, firstBeat, period);

  return {
    bpm: Math.round(bestBpm * 100) / 100,
    firstBeat,
    downbeatOffset,
    confidence,
    candidates: [bestBpm / 2, bestBpm * 2].map((v) => Math.round(v * 100) / 100),
  };
}

/** Finest available phase, then back up to the earliest beat of the record. */
function refineFirstBeat(env: Float32Array, hop: number, phase: number, period: number): number {
  let best = 0;
  let bestShift = 0;
  for (let shift = -4; shift <= 4; shift++) {
    let sum = 0;
    for (let t = phase / hop + shift; t < env.length; t += period / hop) {
      const i = Math.round(t);
      if (i >= 0 && i < env.length) sum += env[i];
    }
    if (sum > best) {
      best = sum;
      bestShift = shift;
    }
  }
  // The onset rises slightly before the frame in which it is measured.
  const t = phase + (bestShift - 0.5) * hop;
  const threshold = onsetThreshold(env);
  let first = t;
  while (first - period >= 0) first -= period;
  // Skip silent lead-in beats.
  while (first < t && !hasOnset(env, hop, first, threshold)) first += period;
  return Math.max(0, first);
}

function onsetThreshold(env: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < env.length; i++) peak = Math.max(peak, env[i]);
  return peak * 0.15;
}

function hasOnset(env: Float32Array, hop: number, time: number, threshold: number): boolean {
  const c = Math.round(time / hop);
  for (let i = c - 6; i <= c + 6; i++) if ((env[i] ?? 0) > threshold) return true;
  return false;
}

/** The beat position with the most bass across the first bars. */
function estimateDownbeat(samples: Float32Array, sr: number, firstBeat: number, period: number): number {
  const energy = [0, 0, 0, 0];
  const a = 1 - Math.exp((-2 * Math.PI * 120) / sr);
  const beats = Math.floor((samples.length / sr - firstBeat) / period);
  const window = Math.floor(sr * 0.06);
  for (let b = 0; b < beats; b += 1) {
    const start = Math.floor((firstBeat + b * period) * sr);
    let low = 0;
    for (let i = start; i < start + window && i < samples.length; i++) {
      low += (samples[i] - low) * a;
      energy[b % 4] += low * low;
    }
  }
  const strongest = Math.max(...energy);
  const weakest = Math.min(...energy);
  // Four equal kicks give no information, so keep the first beat.
  if (strongest < weakest * 1.25) return 0;
  return energy.indexOf(strongest);
}

export function buildBeatgrid(bpm: number, firstBeat: number, duration: number, downbeatOffset = 0) {
  const period = 60 / bpm;
  const beatPositionsSeconds: number[] = [];
  for (let t = firstBeat; t < duration; t += period) beatPositionsSeconds.push(t);
  const downbeatPositionsSeconds = beatPositionsSeconds.filter((_, i) => i % 4 === downbeatOffset % 4);
  return { beatPositionsSeconds, downbeatPositionsSeconds };
}
