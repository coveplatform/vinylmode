/**
 * Measures what the learner did. It only reads observations and can never
 * change playback, so there is no route by which it could beatmatch for them.
 */

export type DeckObservation = {
  originalBpm: number;
  beats: number[];
  downbeats: number[];
  phraseBars: number;
  /** Audio position in seconds. */
  position: number;
  /** Speed set by the platter. This is what tempo means. */
  rate: number;
  /** Speed under the needle, which differs during a nudge or a hold. */
  recordSpeed: number;
  held: boolean;
};

export type Thresholds = {
  tempoBpm: number;
  phaseMs: number;
  excellentPhaseMs: number;
};

export const DEFAULT_THRESHOLDS: Thresholds = { tempoBpm: 0.15, phaseMs: 50, excellentPhaseMs: 25 };

/** Continuous beat number at a track position, reading through the beatgrid. */
export function fractionalBeat(position: number, beats: number[]): number {
  if (beats.length < 2) return 0;
  if (position <= beats[0]) return (position - beats[0]) / (beats[1] - beats[0]);
  const last = beats.length - 1;
  if (position >= beats[last]) return last + (position - beats[last]) / (beats[last] - beats[last - 1]);
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= position) lo = mid;
    else hi = mid;
  }
  return lo + (position - beats[lo]) / (beats[hi] - beats[lo]);
}

/** Inverse of fractionalBeat. */
export function positionOfBeat(beat: number, beats: number[]): number {
  if (beats.length < 2) return 0;
  const i = Math.max(0, Math.min(beats.length - 2, Math.floor(beat)));
  return beats[i] + (beat - i) * (beats[i + 1] - beats[i]);
}

/** Shortest signed distance on a circle of this size. */
export function wrapSigned(value: number, size: number): number {
  const m = ((value % size) + size) % size;
  return m >= size / 2 ? m - size : m;
}

export const effectiveBpmOf = (d: DeckObservation) => d.originalBpm * d.rate;

export function tempoDifference(reference: DeckObservation, incoming: DeckObservation): number {
  return effectiveBpmOf(incoming) - effectiveBpmOf(reference);
}

/** Positive means the incoming record is ahead of the reference. */
export function phaseOffsetMs(reference: DeckObservation, incoming: DeckObservation): number {
  const difference = fractionalBeat(incoming.position, incoming.beats) - fractionalBeat(reference.position, reference.beats);
  const bpm = effectiveBpmOf(reference) || reference.originalBpm;
  return wrapSigned(difference, 1) * (60000 / bpm);
}

const firstDownbeatIndex = (d: DeckObservation) => (d.downbeats.length ? Math.round(fractionalBeat(d.downbeats[0], d.beats)) : 0);

/** Beats within the bar counted from the bar start. */
export function barBeat(d: DeckObservation): number {
  const beat = fractionalBeat(d.position, d.beats) - firstDownbeatIndex(d);
  return ((beat % 4) + 4) % 4;
}

/** Bar alignment in beats: 0 means the ones line up. */
export function barOffsetBeats(reference: DeckObservation, incoming: DeckObservation): number {
  return wrapSigned(barBeat(incoming) - barBeat(reference), 4);
}

/** Phrase alignment in beats for a phrase of this many bars. */
export function phraseOffsetBeats(reference: DeckObservation, incoming: DeckObservation, phraseBars: number): number {
  const beatsIn = (d: DeckObservation) => fractionalBeat(d.position, d.beats) - firstDownbeatIndex(d);
  return wrapSigned(beatsIn(incoming) - beatsIn(reference), phraseBars * 4);
}

export type MatchKind = 'tempo' | 'phase' | 'matched';

/** Tempo and phase are different faults and need different corrections. */
export function diagnose(tempoDiff: number, phaseMs: number, t: Thresholds = DEFAULT_THRESHOLDS): MatchKind {
  if (Math.abs(tempoDiff) > t.tempoBpm) return 'tempo';
  if (Math.abs(phaseMs) > t.phaseMs) return 'phase';
  return 'matched';
}

export type MatchSample = {
  tempoDiff: number;
  phaseMs: number;
  kind: MatchKind;
  referenceBpm: number;
  incomingBpm: number;
};

export type MatchMetrics = {
  beatsObserved: number;
  alignedBeats: number;
  bestRunBeats: number;
  currentRunBeats: number;
  meanAbsPhaseMs: number;
  meanAbsTempoDiff: number;
  pitchAdjustments: number;
  phaseCorrections: number;
  hintsUsed: number;
};

export type MatchScores = {
  tempo: number;
  phase: number;
  stability: number;
  overall: number;
};

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Follows a pair of decks beat by beat. */
export class BeatmatchEvaluator {
  readonly thresholds: Thresholds;
  private lastBeat: number | null = null;
  private lastRate: number | null = null;
  private lastPitchEvent = -Infinity;
  private wasTouching = false;
  private run = 0;
  private best = 0;
  private aligned = 0;
  private observed = 0;
  private phaseSum = 0;
  private tempoSum = 0;
  private pitchAdjustments = 0;
  private phaseCorrections = 0;
  private hints = 0;
  /** Last signed phase measured on each beat, for the session graph. */
  readonly history: Array<{ time: number; phaseMs: number; tempoDiff: number }> = [];

  constructor(thresholds: Thresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = thresholds;
  }

  noteHint(): void {
    this.hints++;
  }

  observe(reference: DeckObservation, incoming: DeckObservation, now: number): MatchSample {
    const tempoDiff = tempoDifference(reference, incoming);
    const phaseMs = phaseOffsetMs(reference, incoming);
    const sample: MatchSample = {
      tempoDiff,
      phaseMs,
      kind: diagnose(tempoDiff, phaseMs, this.thresholds),
      referenceBpm: effectiveBpmOf(reference),
      incomingBpm: effectiveBpmOf(incoming),
    };

    // Each sweep of the fader counts once, and sweeps are not penalised.
    if (this.lastRate !== null && Math.abs(incoming.rate - this.lastRate) > 0.00005) {
      if (now - this.lastPitchEvent > 0.6) this.pitchAdjustments++;
      this.lastPitchEvent = now;
    }
    this.lastRate = incoming.rate;

    const touching = incoming.held || Math.abs(incoming.recordSpeed - incoming.rate) > 0.01;
    if (touching && !this.wasTouching) this.phaseCorrections++;
    this.wasTouching = touching;

    const running = reference.rate > 0.1 && incoming.rate > 0.1 && !reference.held && !incoming.held;
    const beat = Math.floor(fractionalBeat(reference.position, reference.beats));
    if (this.lastBeat !== null && beat !== this.lastBeat) {
      if (running) {
        this.observed++;
        this.phaseSum += Math.abs(phaseMs);
        this.tempoSum += Math.abs(tempoDiff);
        this.history.push({ time: now, phaseMs, tempoDiff });
        if (sample.kind === 'matched') {
          this.run++;
          this.aligned++;
          this.best = Math.max(this.best, this.run);
        } else {
          this.run = 0;
        }
      } else {
        this.run = 0;
      }
    }
    this.lastBeat = beat;
    return sample;
  }

  metrics(): MatchMetrics {
    const n = Math.max(1, this.observed);
    return {
      beatsObserved: this.observed,
      alignedBeats: this.aligned,
      bestRunBeats: this.best,
      currentRunBeats: this.run,
      meanAbsPhaseMs: this.phaseSum / n,
      meanAbsTempoDiff: this.tempoSum / n,
      pitchAdjustments: this.pitchAdjustments,
      phaseCorrections: this.phaseCorrections,
      hintsUsed: this.hints,
    };
  }

  /** Scores over the last few beats, the part the learner is finishing on. */
  scores(lastBeats = 32): MatchScores {
    const recent = this.history.slice(-lastBeats);
    if (recent.length === 0) return { tempo: 0, phase: 0, stability: 0, overall: 0 };
    const meanPhase = recent.reduce((s, h) => s + Math.abs(h.phaseMs), 0) / recent.length;
    const meanTempo = recent.reduce((s, h) => s + Math.abs(h.tempoDiff), 0) / recent.length;
    const mean = recent.reduce((s, h) => s + h.phaseMs, 0) / recent.length;
    const spread = Math.sqrt(recent.reduce((s, h) => s + (h.phaseMs - mean) ** 2, 0) / recent.length);
    const t = this.thresholds;
    const tempo = clamp(100 - (meanTempo / (t.tempoBpm * 2)) * 60);
    const phase = clamp(100 - Math.max(0, meanPhase - t.excellentPhaseMs / 2) * (60 / t.phaseMs));
    const stability = clamp(100 - spread * 2);
    return {
      tempo: Math.round(tempo),
      phase: Math.round(phase),
      stability: Math.round(stability),
      overall: Math.round(tempo * 0.3 + phase * 0.4 + stability * 0.3),
    };
  }
}

/** Plain-language feedback that explains the outcome, without giving away settings. */
export function describeMatch(metrics: MatchMetrics, scores: MatchScores, t: Thresholds = DEFAULT_THRESHOLDS): string[] {
  const lines: string[] = [];
  if (metrics.beatsObserved === 0) return ['The records never ran together long enough to measure.'];
  const tempoGood = metrics.meanAbsTempoDiff <= t.tempoBpm;
  const phaseGood = metrics.meanAbsPhaseMs <= t.phaseMs;
  if (tempoGood && !phaseGood) {
    lines.push('Your tempos were almost identical, but the kicks were not landing together. Correct that with a nudge, not the pitch fader.');
  } else if (!tempoGood && phaseGood) {
    lines.push('You matched the beats at moments, but the incoming record kept drifting because its speed was still off.');
  } else if (!tempoGood) {
    lines.push('The speed stayed off, so the records kept walking apart. Fix the speed first, then line up the kicks.');
  } else if (metrics.meanAbsPhaseMs <= t.excellentPhaseMs) {
    lines.push('The kicks were locked tightly together.');
  } else {
    lines.push('Tempo and alignment both held within range.');
  }
  if (metrics.bestRunBeats >= 8) {
    lines.push(`Your longest clean run was ${Math.floor(metrics.bestRunBeats / 4)} bars.`);
  }
  if (scores.stability < 55 && metrics.beatsObserved > 8) {
    lines.push('The alignment wandered. Make smaller corrections and let each one settle.');
  }
  if (metrics.phaseCorrections > 12) {
    lines.push('You corrected often, which usually means the pitch needs a small trim rather than more nudges.');
  }
  return lines;
}
