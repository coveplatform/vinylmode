import { FIXTURE_TRACKS } from '../../library/fixtures';
import { selectFreshPair, selectRandomPair } from '../../library/RandomSelector';
import type { RandomMode } from '../../library/RandomSelector';
import {
  BracketExercise,
  FullMixExercise,
  IdentifyExercise,
  MatchExercise,
  ReleaseExercise,
  TapExercise,
  TempoExercise,
} from '../exercises';
import type { Exercise, PairProvider, Rng, TrackRef } from '../exercises';

export type Assist = {
  bpm: boolean;
  pitch: boolean;
  phaseMeter: boolean;
  waveform: boolean;
  phrase: boolean;
  hints: boolean;
};

export type EvaluationType =
  | 'beat-tapping'
  | 'identification'
  | 'cue-release'
  | 'phase-alignment'
  | 'tempo-matching'
  | 'bracketing'
  | 'sustained-beatmatch'
  | 'full-mix';

export type Lesson = {
  id: string;
  number?: number;
  title: string;
  description: string;
  difficulty: number;
  objectives: string[];
  requiredSkills: string[];
  explanation: string[];
  evaluation: EvaluationType;
  assist: Assist;
  allowHints: boolean;
  /** Part of the core Phase 5 path. */
  group: 'core' | 'advanced' | 'practice';
  stages: Array<(rng: Rng) => Exercise>;
};

const track = (id: string): TrackRef => {
  const t = FIXTURE_TRACKS.find((f) => f.id === id);
  if (!t?.originalBpm) throw new Error(`Missing practice record ${id}`);
  return { id, bpm: t.originalBpm };
};

const fixedPair = (a: string, b: string): PairProvider => () => ({ reference: track(a), incoming: track(b) });

const randomPair = (mode: RandomMode): PairProvider => (rng) => {
  const pair = selectRandomPair(FIXTURE_TRACKS, mode, [], rng);
  if (!pair) throw new Error('No practice pair available');
  return { reference: track(pair[0].id), incoming: track(pair[1].id) };
};

/** Records with a steady, clear pulse: fit for learning to bracket by ear. */
export const BRACKET_POOL = FIXTURE_TRACKS.filter((t) => t.difficulty !== 'advanced' && (t.rhythmicClarity ?? 0) >= 0.74);

const recentBracketTracks: string[] = [];

/** A new pair every time, working through the pool before records come back. */
const bracketPair: PairProvider = (rng) => {
  const pair = selectFreshPair(BRACKET_POOL, recentBracketTracks, rng);
  if (!pair) throw new Error('No practice pair available');
  recentBracketTracks.push(pair[0].id, pair[1].id);
  recentBracketTracks.splice(0, Math.max(0, recentBracketTracks.length - (BRACKET_POOL.length - 4)));
  return { reference: track(pair[0].id), incoming: track(pair[1].id) };
};

const FIRST = 'pp-first-pulse';
const SECOND = 'pp-second-pulse';
const SIMPLE = fixedPair(FIRST, SECOND);

const OPEN: Assist = { bpm: true, pitch: true, phaseMeter: true, waveform: false, phrase: true, hints: true };
const EARS: Assist = { bpm: false, pitch: true, phaseMeter: false, waveform: false, phrase: false, hints: true };
const BLIND: Assist = { bpm: false, pitch: false, phaseMeter: false, waveform: false, phrase: false, hints: false };

export const LESSONS: Lesson[] = [
  {
    id: 'beat', number: 1, group: 'core', difficulty: 1,
    title: 'Understanding the beat',
    description: 'Find the kick drum and tap along with it.',
    objectives: ['Hear the kick', 'Tap sixteen beats in time'],
    requiredSkills: [],
    explanation: [
      'House and techno usually put a kick drum on every beat. That steady thud is what you lock onto when you mix.',
      'Tap along with the kick using the pad or the space bar. Do not rush: listen for a bar first.',
    ],
    evaluation: 'beat-tapping', assist: { ...OPEN, phaseMeter: false }, allowHints: false,
    stages: [(rng) => new TapExercise(rng, { track: track(FIRST), target: 'beat', count: 16, toleranceMs: 140, maxMeanMs: 70, prompt: 'Tap on every kick drum until the bar fills.' })],
  },
  {
    id: 'bars', number: 2, group: 'core', difficulty: 1,
    title: 'Counting bars',
    description: 'Group beats into bars, then bars into phrases.',
    objectives: ['Find the one of each bar', 'Anticipate a new 8-bar phrase'],
    requiredSkills: ['beat'],
    explanation: [
      'Four beats make a bar, and the clap sits on two and four. Count one, two, three, four.',
      'Bars gather into phrases of 4, 8, 16 or 32. Something changes at the top of a phrase, often a crash or a new sound.',
    ],
    evaluation: 'beat-tapping', assist: OPEN, allowHints: false,
    stages: [
      (rng) => new TapExercise(rng, { track: track(FIRST), target: 'bar', count: 6, toleranceMs: 150, maxMeanMs: 90, prompt: 'Tap only on the one of every bar. The clap falls on two and four.' }),
      (rng) => new TapExercise(rng, { track: track(FIRST), target: 'phrase', phraseBars: 8, count: 2, toleranceMs: 220, maxMeanMs: 150, prompt: 'Count eight bars and tap on the first beat of each new phrase. The crash confirms it.' }),
    ],
  },
  {
    id: 'two-records', number: 3, group: 'core', difficulty: 2,
    title: 'Understanding two records',
    description: 'Tell faster, slower and out of phase apart.',
    objectives: ['Hear a tempo difference', 'Hear a phase offset'],
    requiredSkills: ['beat'],
    explanation: [
      'With two records playing, there are three situations: the second record is faster, slower, or at the same speed with its kicks in the wrong place.',
      'The meter under the decks helps here. If the marker keeps moving, the speed differs. If it stands still away from centre, only the phase is wrong.',
    ],
    evaluation: 'identification', assist: OPEN, allowHints: false,
    stages: [(rng) => new IdentifyExercise(rng, { pair: SIMPLE, mode: 'classify', rounds: 4, required: 3, differences: [3, 2.5, 2, 2], guided: true })],
  },
  {
    id: 'cue', number: 4, group: 'core', difficulty: 2,
    title: 'Cueing a record',
    description: 'Hold the incoming record and release it on a kick.',
    objectives: ['Release close to the reference kick'],
    requiredSkills: ['beat', 'two-records'],
    explanation: [
      'A DJ holds the record still on its first kick while the platter spins underneath, then lets go exactly on a beat.',
      'Your record needs a moment to reach speed, so let go just ahead of the kick. Nothing snaps into place for you.',
    ],
    evaluation: 'cue-release', assist: { ...OPEN, bpm: false }, allowHints: false,
    stages: [(rng) => new ReleaseExercise(rng, { pair: SIMPLE, rounds: 4, required: 2, thresholdMs: 60 })],
  },
  {
    id: 'phase', number: 5, group: 'core', difficulty: 3,
    title: 'Correcting phase',
    description: 'Same tempo, wrong position. Nudge the record into line.',
    objectives: ['Line up the kicks without touching pitch', 'Hold the alignment for 4 bars'],
    requiredSkills: ['cue'],
    explanation: [
      'Both records run at the same speed here, but the kicks do not land together. The pitch fader cannot fix that.',
      'Drag the outer platter ring, or hold the nudge buttons, to speed the record up or slow it down for a moment. Hold Q or W for Deck A, O or P for Deck B.',
    ],
    evaluation: 'phase-alignment', assist: { ...OPEN, bpm: false }, allowHints: true,
    stages: [(rng) => new MatchExercise(rng, {
      pair: SIMPLE, bars: 4, startTempoOffset: [0, 0], startPhaseOffset: [0.12, 0.3], highlight: ['nudge-B', 'platter-B'],
      instruction: 'Listen to the double kick. Nudge Deck B until it becomes a single thud, and leave the pitch fader alone.',
    })],
  },
  {
    id: 'faster-slower', number: 6, group: 'core', difficulty: 3,
    title: 'Recognising faster and slower',
    description: 'Decide which record is running ahead, by ear.',
    objectives: ['Identify the faster record without visual help'],
    requiredSkills: ['two-records'],
    explanation: [
      'Two kicks at slightly different speeds start together, then flam, then gallop apart.',
      'The record whose kick arrives first, more so each bar, is the faster one. No meter this time.',
    ],
    evaluation: 'identification', assist: EARS, allowHints: false,
    stages: [(rng) => new IdentifyExercise(rng, { pair: SIMPLE, mode: 'faster', rounds: 5, required: 4, differences: [3, 2, 1.5, 1, 1], guided: false })],
  },
  {
    id: 'pitch', number: 7, group: 'core', difficulty: 3,
    title: 'Using the pitch fader',
    description: 'Match the speed of the incoming record.',
    objectives: ['Bring Deck B within 0.15 BPM of Deck A'],
    requiredSkills: ['faster-slower'],
    explanation: [
      'The pitch fader sets the speed of the platter. Down the fader is faster, as on most turntables.',
      'Hold Shift while dragging for fine moves, or use Z and X for Deck A, N and M for Deck B. Feedback tells you whether you are getting closer.',
    ],
    evaluation: 'tempo-matching', assist: { ...OPEN, bpm: false, phaseMeter: false }, allowHints: true,
    stages: [(rng) => new TempoExercise(rng, { pair: SIMPLE, thresholdBpm: 0.15, holdSeconds: 4, startOffset: [2.5, 4.5], guided: true })],
  },
  {
    id: 'bracket', number: 8, group: 'core', difficulty: 4,
    title: 'The bracketing technique',
    description: 'Overshoot on purpose and close in on the speed.',
    objectives: ['Overshoot both ways with shrinking moves', 'Finish matched for 4 bars'],
    requiredSkills: ['pitch', 'phase'],
    explanation: [
      'Rather than creeping up on the speed, go past it. Make the record clearly too fast, then too slow by less, then too fast by less again.',
      'Each change of direction traps the right speed in a smaller window. Nudge the kicks back together between pitch moves.',
      'Every attempt uses a different pair of records, so you learn the method and not the numbers.',
    ],
    evaluation: 'bracketing', assist: { ...OPEN, bpm: false, phaseMeter: true }, allowHints: true,
    stages: [(rng) => new BracketExercise(rng, { pair: bracketPair, crossings: 3, holdBars: 4 })],
  },
  {
    id: 'hold', number: 9, group: 'core', difficulty: 4,
    title: 'Holding a beatmatch',
    description: 'Keep two records aligned for 16, then 32 bars.',
    objectives: ['Hold 16 bars', 'Hold 32 bars'],
    requiredSkills: ['bracket'],
    explanation: [
      'A match is only useful if it lasts. Small errors in speed add up, and you have to catch them early.',
      'A brief lucky alignment does not count: every beat in the run has to be in range.',
    ],
    evaluation: 'sustained-beatmatch', assist: { ...EARS, phaseMeter: false }, allowHints: true,
    stages: [
      (rng) => new MatchExercise(rng, {
        pair: SIMPLE, bars: 16, startTempoOffset: [0.2, 0.5], startPhaseOffset: [0.02, 0.1], highlight: ['pitch-B', 'nudge-B'],
        instruction: 'The records are close. Trim the speed, keep the kicks together and hold for 16 bars.',
      }),
      (rng) => new MatchExercise(rng, {
        pair: SIMPLE, bars: 32, thresholds: { phaseMs: 40, tempoBpm: 0.12 }, startTempoOffset: [0.2, 0.5], startPhaseOffset: [0.02, 0.1], highlight: ['pitch-B', 'nudge-B'],
        instruction: 'Now hold for 32 bars, with a tighter tolerance.',
      }),
    ],
  },
  {
    id: 'phrasing', number: 10, group: 'core', difficulty: 5,
    title: 'Phrase matching',
    description: 'Bring a record in at a musically right moment.',
    objectives: ['Align the rhythm and the phrase'],
    requiredSkills: ['cue', 'bars'],
    explanation: [
      'Kicks can line up while the music still feels wrong, if one record is halfway through its phrase.',
      'Start the incoming record on the first beat of a phrase on the reference, so both records change together.',
    ],
    evaluation: 'cue-release', assist: { ...OPEN, bpm: false }, allowHints: false,
    stages: [(rng) => new ReleaseExercise(rng, { pair: SIMPLE, rounds: 3, required: 2, thresholdMs: 70, phrases: [8, 16, 32] })],
  },
  {
    id: 'independent', number: 11, group: 'core', difficulty: 6,
    title: 'Independent beatmatching',
    description: 'Two unfamiliar records. No numbers. Only your ears.',
    objectives: ['Cue, release, match and hold without assistance'],
    requiredSkills: ['hold', 'phrasing'],
    explanation: [
      'This is the real thing. BPM, pitch numbers and phase meters are hidden, and the records are new to you.',
      'Cue the record, let it go, set the speed, correct the phase, and hold it.',
    ],
    evaluation: 'full-mix', assist: BLIND, allowHints: false,
    stages: [(rng) => new FullMixExercise(rng, { pair: fixedPair('pp-night-bus', 'pp-warehouse-sway'), holdBars: 16, startTempoRange: [1, 3] })],
  },
];

const advanced = (id: string, title: string, description: string, explanation: string, reference: string, incoming: string, holdBars = 16): Lesson => ({
  id, group: 'advanced', difficulty: 7, title, description,
  objectives: [description], requiredSkills: ['independent'],
  explanation: [explanation], evaluation: 'full-mix', assist: BLIND, allowHints: false,
  stages: [(rng) => new FullMixExercise(rng, { pair: fixedPair(reference, incoming), holdBars, startTempoRange: [1, 3] })],
});

export const ADVANCED: Lesson[] = [
  advanced('adv-wide', 'Wide tempo gap', 'Match records several BPM apart.', 'These records are far apart, so you will need much of the pitch fader. Widen the range if you run out.', 'pp-low-lamp', 'pp-eight-mile'),
  advanced('adv-syncopated', 'Syncopated rhythm', 'Match a straight kick to a broken beat.', 'The break does not put a kick on every beat. Follow the snare and the bar instead.', 'pp-squelch-ration', 'pp-rust-808'),
  advanced('adv-breaks', 'Breakbeat onto four-four', 'Beatmatch against a broken drum pattern.', 'Lock onto the bar length rather than single hits.', 'pp-eight-mile', 'pp-broken-ferry'),
  advanced('adv-ambiguous', 'Ambiguous intro', 'Mix a record that starts without a kick.', 'The intro has no kick drum. Find the pulse in the percussion.', 'pp-low-lamp', 'pp-back-room'),
  advanced('adv-sparse', 'Sparse percussion', 'Hold a match on minimal, clicky material.', 'There is little to hold onto. Listen to the tails and the space between hits.', 'pp-warehouse-sway', 'pp-click-theory', 32),
];

const practice = (id: string, title: string, description: string, evaluation: EvaluationType, make: (rng: Rng, pair: PairProvider) => Exercise, assist: Assist = EARS): Lesson => ({
  id, group: 'practice', difficulty: 3, title, description,
  objectives: [description], requiredSkills: [], explanation: [description],
  evaluation, assist, allowHints: true,
  stages: [(rng) => make(rng, randomPair('beginner'))],
});

export const PRACTICE: Lesson[] = [
  practice('practice-cue', 'Cueing drill', 'Release random records on the beat.', 'cue-release', (rng, pair) => new ReleaseExercise(rng, { pair, rounds: 5, required: 3, thresholdMs: 50 })),
  practice('practice-phase', 'Phase drill', 'Correct a random phase offset.', 'phase-alignment', (rng, pair) => new MatchExercise(rng, {
    pair, bars: 8, startTempoOffset: [0, 0], startPhaseOffset: [0.1, 0.4], highlight: ['nudge-B'],
    instruction: 'Nudge Deck B into line and keep it there for 8 bars.',
  })),
  practice('practice-tempo', 'Tempo drill', 'Match the speed of a random pair by ear.', 'tempo-matching', (rng, pair) => new TempoExercise(rng, { pair, thresholdBpm: 0.15, holdSeconds: 4, startOffset: [1, 5], guided: false })),
  practice('practice-hold', 'Holding drill', 'Hold a random pair together for 16 bars.', 'sustained-beatmatch', (rng, pair) => new MatchExercise(rng, {
    pair, bars: 16, startTempoOffset: [0.5, 2], startPhaseOffset: [0.05, 0.3], highlight: ['pitch-B', 'nudge-B'],
    instruction: 'Match the speed, line up the kicks and hold for 16 bars.',
  })),
];

export type ChallengeTier = 'beginner' | 'intermediate' | 'difficult';

export function challengeLesson(tier: ChallengeTier): Lesson {
  const titles: Record<ChallengeTier, string> = { beginner: 'Steady pair', intermediate: 'Wider gap', difficult: 'Awkward pair' };
  return {
    id: `challenge-${tier}`, group: 'practice', difficulty: tier === 'beginner' ? 5 : tier === 'intermediate' ? 6 : 8,
    title: `Challenge: ${titles[tier]}`,
    description: 'Unfamiliar records, nothing on screen, one attempt that counts.',
    objectives: ['Match the records blind and hold them together'], requiredSkills: [],
    explanation: ['BPM and phase meters are off, and the pairing is random. Hints are limited to the first two levels.'],
    evaluation: 'full-mix', assist: BLIND, allowHints: true,
    stages: [(rng) => new FullMixExercise(rng, {
      pair: randomPair(tier),
      holdBars: tier === 'beginner' ? 16 : tier === 'intermediate' ? 16 : 24,
      startTempoRange: tier === 'beginner' ? [1, 2] : [2, 4],
      thresholds: tier === 'difficult' ? { phaseMs: 40 } : undefined,
    })],
  };
}

const ALL = [...LESSONS, ...ADVANCED, ...PRACTICE];

export function findLesson(id: string): Lesson | undefined {
  if (id.startsWith('challenge-')) return challengeLesson(id.replace('challenge-', '') as ChallengeTier);
  return ALL.find((l) => l.id === id);
}
