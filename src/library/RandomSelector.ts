import type { Track } from '../types';

export type RandomMode = 'beginner' | 'intermediate' | 'difficult' | 'chaos';

export const RANDOM_MODES: Array<{ id: RandomMode; label: string; description: string }> = [
  { id: 'beginner', label: 'Beginner', description: 'Clear beats and close tempos' },
  { id: 'intermediate', label: 'Intermediate', description: 'Wider tempo gaps, busier rhythms' },
  { id: 'difficult', label: 'Difficult', description: 'Breaks, sparse percussion, odd intros' },
  { id: 'chaos', label: 'Completely random', description: 'Any two playable records' },
];

export type PairHistory = string[];

const relativeGap = (a: number, b: number) => Math.abs(a - b) / Math.min(a, b);

/** Higher is a better pairing for this mode. Pure, so it can be tested. */
export function scorePair(a: Track, b: Track, mode: RandomMode, recent: PairHistory = []): number {
  const bpmA = a.originalBpm;
  const bpmB = b.originalBpm;
  if (!bpmA || !bpmB) return mode === 'chaos' ? 1 : -Infinity;
  const gap = relativeGap(bpmA, bpmB) * 100;
  const clarity = Math.min(a.rhythmicClarity ?? 0.6, b.rhythmicClarity ?? 0.6);
  const reliability = Math.min(a.beatgridReliability ?? a.analysisConfidence ?? 0.5, b.beatgridReliability ?? b.analysisConfidence ?? 0.5);
  const sharedGenre = a.genres.some((g) => b.genres.includes(g)) ? 1 : 0;
  const repeats = recent.filter((id) => id === a.id || id === b.id).length;

  let score = -repeats * 6;
  switch (mode) {
    case 'beginner':
      if (gap > 4 || clarity < 0.8 || reliability < 0.6) return -Infinity;
      score += 10 - gap * 2 + clarity * 4 + reliability * 3 + sharedGenre;
      break;
    case 'intermediate':
      if (gap > 8 || clarity < 0.6 || reliability < 0.5) return -Infinity;
      score += 8 - Math.abs(gap - 4) + reliability * 2 + (a.difficulty === 'intermediate' || b.difficulty === 'intermediate' ? 2 : 0);
      break;
    case 'difficult':
      if (gap > 16 || reliability < 0.4) return -Infinity;
      score += gap * 0.4 + (1 - clarity) * 8;
      break;
    case 'chaos':
      score += 1;
      break;
  }
  return score;
}

export function selectRandomPair(
  tracks: Track[],
  mode: RandomMode,
  recent: PairHistory = [],
  rng: () => number = Math.random,
): [Track, Track] | null {
  const playable = tracks.filter((t) => t.playable);
  const candidates: Array<{ pair: [Track, Track]; score: number }> = [];
  for (let i = 0; i < playable.length; i++) {
    for (let j = 0; j < playable.length; j++) {
      if (i === j) continue;
      const score = scorePair(playable[i], playable[j], mode, recent);
      if (score > -Infinity) candidates.push({ pair: [playable[i], playable[j]], score });
    }
  }
  if (candidates.length === 0) return null;
  if (mode === 'chaos') return candidates[Math.floor(rng() * candidates.length)].pair;
  candidates.sort((x, y) => y.score - x.score);
  const pool = candidates.slice(0, Math.max(6, Math.ceil(candidates.length / 4)));
  return pool[Math.floor(rng() * pool.length)].pair;
}

/** Most a pair may differ and still leave the pitch fader room to overshoot. */
const MAX_FRESH_GAP = 0.04;

/**
 * Picks a pair close enough to match, avoiding anything in `recent` while
 * unused records remain, so that a learner works through the whole pool.
 */
export function selectFreshPair(pool: Track[], recent: string[], rng: () => number = Math.random): [Track, Track] | null {
  const pairs: Array<[Track, Track]> = [];
  for (const a of pool) {
    for (const b of pool) {
      if (a.id === b.id || !a.originalBpm || !b.originalBpm) continue;
      if (relativeGap(a.originalBpm, b.originalBpm) <= MAX_FRESH_GAP) pairs.push([a, b]);
    }
  }
  if (pairs.length === 0) return null;
  const unused = pairs.filter(([a, b]) => !recent.includes(a.id) && !recent.includes(b.id));
  const choices = unused.length ? unused : pairs;
  return choices[Math.floor(rng() * choices.length)];
}
