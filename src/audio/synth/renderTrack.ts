import { arrangement, totalBars } from './recipes';
import type { Recipe } from './recipes';
import { acidNote, clap, crash, hat, kick, mulberry32, pad, rim, stab, subBass } from './voices';

export type RenderedTrack = { left: Float32Array; right: Float32Array; sampleRate: number };

const TAIL_SECONDS = 2;

export function parseSteps(pattern: string): Array<number | null> {
  // Digits are semitones, 'a' is 10, and '-2' is two below the root.
  const steps: Array<number | null> = [];
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '.') steps.push(null);
    else if (c === 'x') steps.push(0);
    else if (c === 'a') steps.push(10);
    else if (c === '-') {
      steps.push(-Number(pattern[i + 1]));
      i++;
    } else steps.push(Number(c));
  }
  while (steps.length < 16) steps.push(null);
  return steps;
}

/** Deterministic: the same recipe always renders the same samples. */
export function renderTrack(recipe: Recipe, sampleRate = 44100, maxBars?: number): RenderedTrack {
  const sr = sampleRate;
  const rng = mulberry32(recipe.seed);
  const beat = 60 / recipe.bpm;
  const step = beat / 4;
  const bars = maxBars ?? totalBars(recipe);
  const seconds = recipe.leadIn + bars * 4 * beat + TAIL_SECONDS;
  const length = Math.ceil(seconds * sr);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const sendL = new Float32Array(length);
  const sendR = new Float32Array(length);

  const place = (hit: Float32Array, time: number, gain: number, pan = 0, send = 0) => {
    const start = Math.round(time * sr);
    const gl = gain * Math.min(1, 1 - pan);
    const gr = gain * Math.min(1, 1 + pan);
    const end = Math.min(length, start + hit.length);
    for (let i = start; i < end; i++) {
      const s = hit[i - start];
      left[i] += s * gl;
      right[i] += s * gr;
    }
    if (send > 0) {
      for (let i = start; i < end; i++) {
        const s = hit[i - start] * send;
        sendL[i] += s * gl;
        sendR[i] += s * gr;
      }
    }
  };

  const kickHit = kick(sr, recipe.kick);
  const hatHit = hat(sr, rng, 0.022);
  const openHit = hat(sr, rng, 0.09, 0.8);
  const clapHit = clap(sr, rng);
  const percHit = rim(sr, 840 + recipe.root * 12);
  const polyHit = rim(sr, 1250, 0.016);
  const crashHit = crash(sr, rng);
  const chordNotes = recipe.chord.map((c) => recipe.root + 24 + c);
  const stabHit = stab(sr, chordNotes, 0.5, recipe.stabCutoff, rng);
  const barLength = beat * 4;
  const padHit = pad(sr, chordNotes, barLength * 2.1);

  const bassCache = new Map<number, Float32Array>();
  const bassNote = (semi: number) => {
    let h = bassCache.get(semi);
    if (!h) {
      h = subBass(sr, recipe.root + 12 + semi, step * 1.9, 0.25);
      bassCache.set(semi, h);
    }
    return h;
  };

  const patterns = {
    kick: parseSteps(recipe.patterns.kick),
    clap: parseSteps(recipe.patterns.clap ?? ''),
    hat: parseSteps(recipe.patterns.hat ?? ''),
    openHat: parseSteps(recipe.patterns.openHat ?? ''),
    perc: parseSteps(recipe.patterns.perc ?? ''),
    bass: parseSteps(recipe.patterns.bass ?? ''),
    stab: parseSteps(recipe.patterns.stab ?? ''),
    acid: parseSteps(recipe.patterns.acid ?? ''),
  };

  let bar = 0;
  for (const section of arrangement(recipe)) {
    for (let b = 0; b < section.bars && bar < bars; b++, bar++) {
      const barStart = recipe.leadIn + bar * barLength;
      const phraseStart = bar % recipe.phraseBars === 0;
      const lastOfPhrase = bar % recipe.phraseBars === recipe.phraseBars - 1;
      if (phraseStart && bar > 0) place(crashHit, barStart, 0.5, 0, 0.1);
      if (section.pad && bar % 2 === 0) place(padHit, barStart, 0.32, 0, 0.3);

      const acidCutoff = 260 + 900 * (0.5 + 0.5 * Math.sin((bar / 12) * Math.PI));
      for (let s = 0; s < 16; s++) {
        const swing = s % 2 === 1 ? recipe.swing * step : 0;
        const t = barStart + s * step + swing;
        const human = 0.9 + 0.1 * rng();
        if (section.kick && patterns.kick[s] !== null) place(kickHit, barStart + s * step, recipe.kick.level);
        if (section.drums) {
          if (patterns.clap[s] !== null && !(lastOfPhrase && s === 12)) place(clapHit, t, 0.34, -0.05, 0.08);
          if (patterns.hat[s] !== null) place(hatHit, t, 0.3 * human, 0.12);
          if (patterns.openHat[s] !== null) place(openHit, t, 0.26, -0.12);
          if (patterns.perc[s] !== null) place(percHit, t, 0.24 * human, s % 4 === 3 ? 0.35 : -0.3, 0.2);
          if (recipe.polyStep && (bar * 16 + s) % recipe.polyStep === 0) place(polyHit, t, 0.2, 0.3, 0.25);
          if (lastOfPhrase && s >= 12) place(hatHit, t, 0.26, -0.2);
        }
        if (section.bass && patterns.bass[s] !== null) place(bassNote(patterns.bass[s] as number), t, 0.46);
        if (section.bass && patterns.acid[s] !== null) {
          const accent = s % 3 === 0;
          const note = recipe.root + 12 + (patterns.acid[s] as number);
          place(acidNote(sr, note, step * 0.95, acidCutoff, accent), t, 0.5, 0, 0.12);
        }
        if (section.music && patterns.stab[s] !== null) {
          place(stabHit, t, 0.42, s % 2 ? 0.2 : -0.2, recipe.stabDelay);
        }
      }
    }
  }

  // Ping-pong delay send, three sixteenths long.
  const delay = Math.round(step * 3 * sr);
  const feedback = 0.52;
  for (let i = delay; i < length; i++) {
    sendL[i] += sendR[i - delay] * feedback;
    sendR[i] += sendL[i - delay] * feedback;
  }
  for (let i = 0; i < length; i++) {
    left[i] += sendR[i] * 0.55;
    right[i] += sendL[i] * 0.55;
  }

  // Gentle saturation, then normalise.
  let peak = 0;
  for (let i = 0; i < length; i++) {
    left[i] = Math.tanh(left[i] * 0.9);
    right[i] = Math.tanh(right[i] * 0.9);
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const gain = peak > 0 ? 0.8 / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] *= gain;
    right[i] *= gain;
  }
  return { left, right, sampleRate: sr };
}
