import type { Difficulty } from '../../types';
import { MORE_RECIPES } from './moreRecipes';

/**
 * Practice records. All music here is sequenced by this application's own
 * synth, so tempo, beat positions and phrases are exact by construction.
 * Artists and labels are fictional.
 */

export type Recipe = {
  id: string;
  seed: number;
  bpm: number;
  /** Silence before the first kick, in seconds. */
  leadIn: number;
  title: string;
  artist: string;
  genres: string[];
  difficulty: Difficulty;
  clarity: number;
  phraseBars: 8 | 16;
  root: number;
  swing: number;
  kick: { tune: number; decay: number; drive: number; click: number; level: number };
  patterns: {
    kick: string;
    clap?: string;
    hat?: string;
    openHat?: string;
    perc?: string;
    /** Semitones from root per step. '.' is a rest. */
    bass?: string;
    stab?: string;
    acid?: string;
  };
  chord: number[];
  stabCutoff: number;
  stabDelay: number;
  pad: boolean;
  /** Skip the kick drum in the first section. */
  ambiguousIntro?: boolean;
  /** Length of an extra percussion cycle in steps, for polyrhythm. */
  polyStep?: number;
};

const FOUR = 'x...x...x...x...';
const BACKBEAT = '....x.......x...';
const OFFBEAT = '..x...x...x...x.';

const CORE_RECIPES: Recipe[] = [
  {
    id: 'pp-first-pulse', seed: 1101, bpm: 124, leadIn: 0.4,
    title: 'First Pulse', artist: 'Studio Ruler', genres: ['House'],
    difficulty: 'beginner', clarity: 1, phraseBars: 8, root: 33, swing: 0,
    kick: { tune: 52, decay: 0.09, drive: 2, click: 0.25, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: OFFBEAT, bass: '..0...0...0...3.' },
    chord: [0, 7, 10, 15], stabCutoff: 1800, stabDelay: 0.2, pad: false,
  },
  {
    id: 'pp-second-pulse', seed: 1102, bpm: 124, leadIn: 0.55,
    title: 'Second Pulse', artist: 'Studio Ruler', genres: ['House'],
    difficulty: 'beginner', clarity: 1, phraseBars: 8, root: 36, swing: 0,
    kick: { tune: 58, decay: 0.08, drive: 3, click: 0.35, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.', stab: '...x.....x......' },
    chord: [0, 3, 7, 10], stabCutoff: 2400, stabDelay: 0.25, pad: false,
  },
  {
    id: 'pp-night-bus', seed: 1103, bpm: 122, leadIn: 0.3,
    title: 'Night Bus Home', artist: 'Lodger Nine', genres: ['House'],
    difficulty: 'beginner', clarity: 0.95, phraseBars: 8, root: 34, swing: 0.1,
    kick: { tune: 50, decay: 0.1, drive: 2.5, click: 0.2, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: OFFBEAT, openHat: '..............x.', bass: '0..0..3...0..5..', stab: '..x..x.....x....' },
    chord: [0, 3, 7, 12, 14], stabCutoff: 3200, stabDelay: 0.2, pad: false,
  },
  {
    id: 'pp-low-lamp', seed: 1104, bpm: 120, leadIn: 0.6,
    title: 'Low Lamp', artist: 'Marrow Street', genres: ['Deep House'],
    difficulty: 'beginner', clarity: 0.9, phraseBars: 8, root: 31, swing: 0.28,
    kick: { tune: 48, decay: 0.12, drive: 1.6, click: 0.1, level: 0.95 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: 'x.xxx.xxx.xxx.xx', bass: '0.....0.3.....5.', stab: '...x.....x..x...' },
    chord: [0, 3, 7, 10, 14], stabCutoff: 1400, stabDelay: 0.35, pad: true,
  },
  {
    id: 'pp-warehouse-sway', seed: 1105, bpm: 125, leadIn: 0.35,
    title: 'Warehouse Sway', artist: 'Dry Goods', genres: ['Tech House'],
    difficulty: 'intermediate', clarity: 0.9, phraseBars: 16, root: 33, swing: 0.12,
    kick: { tune: 54, decay: 0.085, drive: 4, click: 0.3, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.', openHat: '..x...x...x...x.', perc: '...x..x....x..x.', bass: '0.0.0.0..3.0.0..' },
    chord: [0, 7, 12], stabCutoff: 1200, stabDelay: 0.1, pad: false,
  },
  {
    id: 'pp-harbour-dub', seed: 1106, bpm: 122, leadIn: 0.5,
    title: 'Harbour Fog', artist: 'Quay Dub Unit', genres: ['Dub Techno'],
    difficulty: 'intermediate', clarity: 0.8, phraseBars: 16, root: 29, swing: 0,
    kick: { tune: 46, decay: 0.11, drive: 1.5, click: 0.05, level: 0.9 },
    patterns: { kick: FOUR, hat: OFFBEAT, perc: '.....x.........x', stab: '...x......x.....' },
    chord: [0, 3, 7, 10], stabCutoff: 900, stabDelay: 0.62, pad: true,
  },
  {
    id: 'pp-eight-mile', seed: 1107, bpm: 130, leadIn: 0.25,
    title: 'Assembly Line Static', artist: 'Grand River', genres: ['Detroit Techno'],
    difficulty: 'intermediate', clarity: 0.9, phraseBars: 16, root: 33, swing: 0,
    kick: { tune: 55, decay: 0.09, drive: 5, click: 0.4, level: 1 },
    patterns: { kick: FOUR, clap: '............x...', hat: 'xxxxxxxxxxxxxxxx', openHat: '..x...x...x...x.', bass: '0..0..0..3..0..5', stab: 'x..x..x...x..x..' },
    chord: [0, 3, 7, 12], stabCutoff: 2600, stabDelay: 0.25, pad: true,
  },
  {
    id: 'pp-click-theory', seed: 1108, bpm: 126, leadIn: 0.45,
    title: 'Click Theory', artist: 'Null Ledger', genres: ['Minimal'],
    difficulty: 'intermediate', clarity: 0.75, phraseBars: 16, root: 35, swing: 0.16,
    kick: { tune: 60, decay: 0.05, drive: 2, click: 0.45, level: 0.9 },
    patterns: { kick: FOUR, hat: '..x...x...x..xx.', perc: 'x..x.x...x..x...', bass: '0.......3.......' },
    chord: [0, 10], stabCutoff: 1000, stabDelay: 0.4, pad: false,
  },
  {
    id: 'pp-rust-808', seed: 1109, bpm: 128, leadIn: 0.3,
    title: 'Rust Belt Bass Machine', artist: 'Telex Ghost', genres: ['Electro'],
    difficulty: 'advanced', clarity: 0.65, phraseBars: 8, root: 33, swing: 0,
    kick: { tune: 50, decay: 0.14, drive: 3, click: 0.3, level: 1 },
    patterns: { kick: 'x.....x...x.....', clap: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.', perc: '.......x.......x', bass: '0..0...3..0.....' },
    chord: [0, 3, 8], stabCutoff: 2000, stabDelay: 0.3, pad: false,
  },
  {
    id: 'pp-squelch-ration', seed: 1110, bpm: 128, leadIn: 0.4,
    title: 'Squelch Ration', artist: 'Dept. of Resonance', genres: ['Acid'],
    difficulty: 'intermediate', clarity: 0.85, phraseBars: 16, root: 33, swing: 0.05,
    kick: { tune: 52, decay: 0.09, drive: 4, click: 0.3, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: OFFBEAT, acid: '0.0307.0.0a.3.05' },
    chord: [0, 7], stabCutoff: 1500, stabDelay: 0.2, pad: false,
  },
  {
    id: 'pp-broken-ferry', seed: 1111, bpm: 134, leadIn: 0.3,
    title: 'Broken Ferry', artist: 'Tidal Syncope', genres: ['Breakbeat'],
    difficulty: 'advanced', clarity: 0.6, phraseBars: 8, root: 36, swing: 0.08,
    kick: { tune: 56, decay: 0.08, drive: 3, click: 0.3, level: 1 },
    patterns: { kick: 'x.x.......x..x..', clap: '....x..x.x..x...', hat: 'x.x.x.xxx.x.x.xx', bass: '0.....3...0...5.', stab: '...x.......x....' },
    chord: [0, 3, 7, 10], stabCutoff: 2200, stabDelay: 0.3, pad: false,
  },
  {
    id: 'pp-slow-tide', seed: 1112, bpm: 96, leadIn: 0.8,
    title: 'Slow Tide', artist: 'Marrow Street', genres: ['Ambient / Downtempo'],
    difficulty: 'advanced', clarity: 0.55, phraseBars: 8, root: 29, swing: 0.2,
    kick: { tune: 46, decay: 0.13, drive: 1.3, click: 0.05, level: 0.85 },
    patterns: { kick: 'x.......x.x.....', clap: BACKBEAT, hat: 'x...x...x...x...', bass: '0.......-2......' },
    chord: [0, 3, 7, 10, 14], stabCutoff: 800, stabDelay: 0.5, pad: true,
  },
  {
    id: 'pp-wrong-room', seed: 1113, bpm: 112, leadIn: 0.5,
    title: 'Wrong Room', artist: 'Fifth Limb', genres: ['Leftfield'],
    difficulty: 'advanced', clarity: 0.5, phraseBars: 8, root: 32, swing: 0.1,
    kick: { tune: 50, decay: 0.08, drive: 2.4, click: 0.2, level: 0.95 },
    patterns: { kick: 'x...x..x..x.x...', clap: '......x.......x.', hat: 'x..x..x..x..x..x', bass: '0..3..7....5....' },
    chord: [0, 5, 10], stabCutoff: 1600, stabDelay: 0.4, pad: false, polyStep: 5,
  },
  {
    id: 'pp-back-room', seed: 1114, bpm: 118, leadIn: 0.7,
    title: 'Back Room Ritual', artist: 'Fifth Limb', genres: ['Experimental Dance'],
    difficulty: 'advanced', clarity: 0.45, phraseBars: 16, root: 30, swing: 0.04,
    kick: { tune: 44, decay: 0.15, drive: 6, click: 0.2, level: 0.9 },
    patterns: { kick: FOUR, perc: 'x....x....x....x', hat: '.....x.......x..', stab: '.......x........' },
    chord: [0, 1, 7], stabCutoff: 1200, stabDelay: 0.6, pad: true, ambiguousIntro: true, polyStep: 7,
  },
];

export const RECIPES: Recipe[] = [...CORE_RECIPES, ...MORE_RECIPES];

export type Section = { bars: number; kick: boolean; drums: boolean; bass: boolean; music: boolean; pad: boolean };

/** Same form for every record: intro and outro stay DJ-friendly. */
export function arrangement(recipe: Recipe): Section[] {
  return [
    { bars: 16, kick: !recipe.ambiguousIntro, drums: true, bass: false, music: false, pad: false },
    { bars: 8, kick: true, drums: true, bass: true, music: false, pad: false },
    { bars: 24, kick: true, drums: true, bass: true, music: true, pad: recipe.pad },
    { bars: 8, kick: false, drums: false, bass: false, music: true, pad: true },
    { bars: 24, kick: true, drums: true, bass: true, music: true, pad: recipe.pad },
    { bars: 16, kick: true, drums: true, bass: false, music: false, pad: false },
  ];
}

export function totalBars(recipe: Recipe): number {
  return arrangement(recipe).reduce((sum, s) => sum + s.bars, 0);
}
