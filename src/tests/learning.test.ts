import { describe, expect, it } from 'vitest';
import { BeatmatchEvaluator, barOffsetBeats, diagnose, fractionalBeat, phaseOffsetMs, phraseOffsetBeats, positionOfBeat, tempoDifference, wrapSigned } from '../learning/BeatmatchEvaluator';
import type { DeckObservation } from '../learning/BeatmatchEvaluator';
import { FullMixExercise, IdentifyExercise, MatchExercise, ReleaseExercise, TapExercise, TempoExercise, BracketExercise } from '../learning/exercises';
import type { Observation } from '../learning/exercises';
import { hintFor } from '../learning/HintEngine';
import { LessonRunner } from '../learning/LessonEngine';
import { ADVANCED, LESSONS, PRACTICE, challengeLesson } from '../learning/lessons';

const grid = (bpm: number, count = 800, first = 0) => Array.from({ length: count }, (_, i) => first + (i * 60) / bpm);

function deck(bpm: number, position: number, rate = 1, extra: Partial<DeckObservation> = {}): DeckObservation {
  const beats = grid(bpm);
  return { originalBpm: bpm, beats, downbeats: beats.filter((_, i) => i % 4 === 0), phraseBars: 8, position, rate, recordSpeed: rate, held: false, ...extra };
}


/** Drives an exercise with two simulated decks. */
function simulate(step: (t: number) => { a: DeckObservation; b: DeckObservation }, seconds: number, sink: (o: Observation) => void) {
  for (let t = 0; t < seconds; t += 1 / 30) {
    const { a, b } = step(t);
    sink({ now: t, a, b, latency: 0 });
  }
}

const pair = () => ({ reference: { id: 'a', bpm: 124 }, incoming: { id: 'b', bpm: 124 } });
const rng = () => 0.3;

describe('phase mathematics', () => {
  it('wraps to the shortest signed distance', () => {
    expect(wrapSigned(0.9, 1)).toBeCloseTo(-0.1);
    expect(wrapSigned(-0.9, 1)).toBeCloseTo(0.1);
    expect(wrapSigned(0.25, 1)).toBeCloseTo(0.25);
  });
  it('reads fractional beats and inverts them', () => {
    const beats = grid(120);
    expect(fractionalBeat(1.25, beats)).toBeCloseTo(2.5);
    expect(positionOfBeat(2.5, beats)).toBeCloseTo(1.25);
    expect(fractionalBeat(-0.25, beats)).toBeCloseTo(-0.5);
  });
  it('measures a signed offset in milliseconds', () => {
    const ms = 60000 / 120;
    expect(phaseOffsetMs(deck(120, 10), deck(120, 10.05))).toBeCloseTo(50, 3);
    expect(phaseOffsetMs(deck(120, 10), deck(120, 9.95))).toBeCloseTo(-50, 3);
    expect(Math.abs(phaseOffsetMs(deck(120, 10), deck(120, 10.25)))).toBeCloseTo(ms / 2, 3);
    // Beat wrapping: nearly a whole beat ahead is just behind the next one.
    expect(phaseOffsetMs(deck(120, 10), deck(120, 10.48))).toBeCloseTo(-20, 3);
  });
  it('compares records of different tempo by beat, not by time', () => {
    const a = deck(120, 5);
    const b = deck(130, (10 * 60) / 130);
    expect(phaseOffsetMs(a, b)).toBeCloseTo(0, 3);
  });
  it('reports effective tempo difference', () => {
    expect(tempoDifference(deck(120, 0, 1.03), deck(126, 0, 0.96))).toBeCloseTo(120.96 - 123.6, 6);
  });
  it('separates beat alignment from bar and phrase alignment', () => {
    const a = deck(120, 16);
    const b = deck(120, 17);
    expect(phaseOffsetMs(a, b)).toBeCloseTo(0, 3);
    expect(Math.abs(barOffsetBeats(a, b))).toBeCloseTo(2);
    expect(phraseOffsetBeats(a, b, 8)).toBeCloseTo(2);
  });
});

describe('evaluator', () => {
  const run = (offset: number, incomingRate: number, seconds: number, e = new BeatmatchEvaluator()) => {
    for (let t = 0; t < seconds; t += 0.02) {
      e.observe(deck(124, 10 + t), deck(124, 10 + offset + t * incomingRate, incomingRate), t);
    }
    return e;
  };

  it('does not accept matching BPM with wrong phase', () => {
    const e = run(0.12, 1, 30);
    expect(e.metrics().bestRunBeats).toBe(0);
  });
  it('accepts correctly aligned records', () => {
    const e = run(0.01, 1, 40);
    expect(e.metrics().bestRunBeats).toBeGreaterThanOrEqual(64);
  });
  it('does not let a tempo error pass through a lucky moment', () => {
    // 0.5% fast is 0.62 BPM, well outside tolerance, though it crosses perfect phase.
    const e = run(-0.2, 1.005, 80);
    expect(e.metrics().bestRunBeats).toBe(0);
  });
  it('a slow drift inside tolerance breaks the run when the phase leaves range', () => {
    const e = run(0, 1.001, 200);
    const m = e.metrics();
    expect(m.bestRunBeats).toBeGreaterThan(8);
    expect(m.bestRunBeats).toBeLessThan(m.beatsObserved);
    expect(m.currentRunBeats).toBeLessThan(m.bestRunBeats);
  });
  it('counts an overshoot sweep as one adjustment and does not change the decks', () => {
    const e = new BeatmatchEvaluator();
    const a = deck(124, 10);
    let rate = 1;
    for (let t = 0; t < 2; t += 0.05) {
      rate += 0.001;
      e.observe(a, deck(124, 10, rate), t);
    }
    for (let t = 3; t < 5; t += 0.05) {
      rate -= 0.001;
      e.observe(a, deck(124, 10, rate), t);
    }
    expect(e.metrics().pitchAdjustments).toBe(2);
    expect(a.position).toBe(10);
  });
  it('diagnoses tempo and phase separately', () => {
    expect(diagnose(1, 0)).toBe('tempo');
    expect(diagnose(0.05, 120)).toBe('phase');
    expect(diagnose(0.05, 10)).toBe('matched');
  });
});

describe('hints', () => {
  const sample = (tempoDiff: number, phaseMs: number) => ({
    tempoDiff, phaseMs, kind: diagnose(tempoDiff, phaseMs), referenceBpm: 124, incomingBpm: 124 + tempoDiff,
  });
  it('never mention pitch for a pure phase fault below level 4 guidance', () => {
    for (const level of [1, 2] as const) expect(hintFor(level, sample(0, 90))!.text.toLowerCase()).not.toContain('slow');
    expect(hintFor(3, sample(0, 90))!.text).toContain('leave the pitch fader alone');
    expect(hintFor(4, sample(0, 90))!.detail!.fix).toContain('Nudge');
  });
  it('gives the right direction for drift', () => {
    expect(hintFor(2, sample(1, 0))!.text).toContain('pulling ahead');
    expect(hintFor(2, sample(-1, 0))!.text).toContain('falling behind');
    expect(hintFor(3, sample(0.4, 0))!.text).toContain('slightly faster');
    expect(hintFor(4, sample(-1.24, 0))!.detail!.fix).toContain('up by about 1.00%');
  });
  it('level zero gives no hint and only level 4 shows numbers', () => {
    expect(hintFor(0, sample(1, 1))).toBeNull();
    expect(hintFor(3, sample(1, 1))!.detail).toBeUndefined();
  });
});

describe('exercises', () => {
  it('tap exercise passes an accurate learner and detects rushing', () => {
    const track = { id: 'a', bpm: 120 };
    const ex = new TapExercise(rng, { track, target: 'beat', count: 16, toleranceMs: 140, maxMeanMs: 70, prompt: '' });
    for (let i = 0; i < 16; i++) {
      ex.tap({ now: i, a: deck(120, 10 + i * 0.5 - 0.03), b: null, latency: 0 });
    }
    expect(ex.outcome?.passed).toBe(true);
    expect(ex.outcome?.feedback[0]).toContain('rushing');
  });

  it('tap exercise compensates for output latency', () => {
    const ex = new TapExercise(rng, { track: { id: 'a', bpm: 120 }, target: 'beat', count: 4, toleranceMs: 140, maxMeanMs: 10, prompt: '' });
    for (let i = 0; i < 4; i++) ex.tap({ now: i, a: deck(120, 10.1 + i * 0.5), b: null, latency: 0.1 });
    expect(ex.outcome?.passed).toBe(true);
  });

  it('identify exercise reveals and scores answers', () => {
    const ex = new IdentifyExercise(rng, { pair, mode: 'faster', rounds: 2, required: 2, differences: [2], guided: false });
    const setup = ex.setup();
    const fasterIsTruth = setup.B!.pitch > 0;
    ex.answer(fasterIsTruth ? 'faster' : 'slower');
    expect(ex.view().instruction).toContain('Correct');
    ex.answer('next');
    expect(ex.pendingSetup).not.toBeNull();
    const second = ex.pendingSetup!.B!.pitch > 0;
    ex.answer(second ? 'slower' : 'faster');
    ex.answer('next');
    expect(ex.outcome?.passed).toBe(false);
  });

  it('release exercise scores the release moment', () => {
    const ex = new ReleaseExercise(rng, { pair, rounds: 2, required: 2, thresholdMs: 60 });
    ex.setup();
    let held = true;
    simulate((t) => {
      if (t > 1) held = false;
      const a = deck(124, 20 + t);
      return { a, b: deck(124, held ? 0 : 20 + t + 0.01, 1, { held }) };
    }, 2, (o) => ex.tick(o));
    expect(ex.view().instruction).toContain('release');
    expect(ex.view().progress).toBeGreaterThan(0);
  });

  it('phase exercise cannot pass while the kicks stay apart', () => {
    const ex = new MatchExercise(rng, { pair, bars: 4, startTempoOffset: [0, 0], startPhaseOffset: [0.2, 0.2], highlight: [], instruction: '' });
    simulate((t) => ({ a: deck(124, 20 + t), b: deck(124, 20.1 + t) }), 30, (o) => ex.tick(o));
    expect(ex.outcome).toBeNull();
    expect(ex.sample?.kind).toBe('phase');
  });

  it('phase exercise passes once aligned for the full hold', () => {
    const ex = new MatchExercise(rng, { pair, bars: 4, startTempoOffset: [0, 0], startPhaseOffset: [0.2, 0.2], highlight: [], instruction: '' });
    simulate((t) => ({ a: deck(124, 20 + t), b: deck(124, 20.01 + t) }), 12, (o) => ex.tick(o));
    expect(ex.outcome?.passed).toBe(true);
    expect(ex.outcome!.dimensions!.length).toBe(3);
  });

  it('sustained match rejects brief accidental alignment', () => {
    const ex = new MatchExercise(rng, { pair, bars: 16, startTempoOffset: [0, 0], startPhaseOffset: [0, 0], highlight: [], instruction: '' });
    // Tempo is in range for ten bars then falls out of range.
    simulate((t) => {
      const rate = t < 20 ? 1 : 1.01;
      return { a: deck(124, 20 + t), b: deck(124, 20 + t, rate) };
    }, 60, (o) => ex.tick(o));
    expect(ex.outcome).toBeNull();
  });

  it('tempo exercise needs the speed to stay matched', () => {
    const ex = new TempoExercise(rng, { pair, thresholdBpm: 0.15, holdSeconds: 4, startOffset: [2, 2], guided: true });
    simulate((t) => ({ a: deck(124, 20 + t), b: deck(124, 20 + t, t < 3 ? 1.02 : t < 5 ? 1 : 1.02) }), 8, (o) => ex.tick(o));
    expect(ex.outcome).toBeNull();
    simulate((t) => ({ a: deck(124, 20 + t), b: deck(124, 20 + t, 1.0005) }), 6, (o) => ex.tick({ ...o, now: o.now + 10 }));
    expect(ex.outcome?.passed).toBe(true);
  });

  it('bracket exercise requires real direction changes', () => {
    const ex = new BracketExercise(rng, { pair, crossings: 3, holdBars: 4 });
    simulate((t) => ({ a: deck(124, 20 + t), b: deck(124, 20 + t) }), 15, (o) => ex.tick(o));
    expect(ex.outcome).toBeNull();
    const rates = [1.02, 0.99, 1.005, 0.999];
    simulate((t) => {
      const i = Math.min(4, Math.floor(t / 2));
      return { a: deck(124, 20 + t), b: deck(124, 20.005 + t, i === 4 ? 1 : rates[i]) };
    }, 20, (o) => ex.tick({ ...o, now: o.now + 20 }));
    expect(ex.outcome?.passed).toBe(true);
    expect(ex.outcome?.feedback[0]).toContain('smaller');
  });

  it('bracket exercise deals a new pair when a record runs out', () => {
    const ex = new BracketExercise(rng, { pair, crossings: 3, holdBars: 4 });
    expect(ex.setup().A?.startBeat).toBe(96);
    const near = (deck(124, 0).beats.at(-1) ?? 0) - 1;
    ex.tick({ now: 1, a: deck(124, near), b: deck(124, near), latency: 0 });
    expect(ex.pendingSetup?.B?.trackId).toBe('b');
    expect(ex.outcome).toBeNull();
    expect(ex.view().instruction).toContain('new pair');
  });

  it('full mix walks through release and hold', () => {
    const ex = new FullMixExercise(rng, { pair, holdBars: 4, startTempoRange: [1, 1] });
    ex.setup();
    simulate((t) => {
      const held = t < 1;
      return { a: deck(124, 20 + t), b: deck(124, held ? 0 : 20 + t + 0.005, 1, { held }) };
    }, 20, (o) => ex.tick(o));
    expect(ex.outcome?.passed).toBe(true);
    expect(ex.outcome?.feedback.join(' ')).not.toContain('NaN');
  });
});

describe('phase lesson display', () => {
  it('shows no tempo closeness bar, because tempo is not the problem there', () => {
    const ex = new MatchExercise(rng, { pair, bars: 4, startTempoOffset: [0, 0], startPhaseOffset: [0.2, 0.2], highlight: [], instruction: '' });
    expect(ex.view().proximity).toBeUndefined();
  });
});

describe('curriculum', () => {
  it('has twelve core lessons with every stage constructible', () => {
    expect(LESSONS).toHaveLength(11);
    for (const l of [...LESSONS, ...ADVANCED, ...PRACTICE, challengeLesson('beginner'), challengeLesson('difficult')]) {
      for (const make of l.stages) {
        const setup = make(mulberry()).setup();
        expect(setup.A?.trackId).toBeTruthy();
      }
    }
  });

  it('never requires more than the pitch fader can reach', () => {
    for (const l of [...LESSONS, ...ADVANCED, ...PRACTICE]) {
      for (const make of l.stages) {
        const setup = make(mulberry()).setup();
        if (setup.B) expect(Math.abs(setup.B.pitch)).toBeLessThanOrEqual(8.5);
      }
    }
  });

  it('blind lessons hide BPM, pitch and phase help', () => {
    const blind = LESSONS.find((l) => l.id === 'independent')!;
    expect(blind.assist).toMatchObject({ bpm: false, pitch: false, phaseMeter: false, hints: false });
  });

  it('runner tracks hint use and labels the pass as assisted', () => {
    const lesson = LESSONS.find((l) => l.id === 'phase')!;
    const runner = new LessonRunner(lesson, 42);
    runner.firstSetup();
    const a = deck(124, 20);
    runner.tick({ now: 0, a, b: deck(124, 20.1), latency: 0 });
    const hint = runner.requestHint();
    expect(hint?.level).toBe(1);
    expect(runner.requestHint()?.level).toBe(2);
    expect(runner.hintsUsed).toBe(2);
    for (let t = 0; t < 20; t += 1 / 30) runner.tick({ now: t + 1, a: deck(124, 20 + t), b: deck(124, 20.005 + t), latency: 0 });
    expect(runner.result?.passed).toBe(true);
    expect(runner.result?.assisted).toBe(true);
  });

  it('caps challenge hints at the directional level', () => {
    const runner = new LessonRunner(challengeLesson('beginner'), 1);
    runner.firstSetup();
    runner.tick({ now: 0, a: deck(124, 20), b: deck(124, 20.1, 1.02), latency: 0 });
    runner.requestHint();
    runner.requestHint();
    expect(runner.requestHint()?.level).toBe(2);
  });

  it('offers help after a long stretch with no progress', () => {
    const runner = new LessonRunner(LESSONS.find((l) => l.id === 'phase')!, 1);
    runner.firstSetup();
    for (let t = 0; t < 35; t += 0.1) runner.tick({ now: t, a: deck(124, 20 + t), b: deck(124, 20.1 + t), latency: 0 });
    expect(runner.shouldOfferHelp).toBe(true);
  });

  it('hint text never exposes numbers in a blind lesson', () => {
    const runner = new LessonRunner(LESSONS.find((l) => l.id === 'independent')!, 1);
    expect(runner.hintsAvailable).toBe(false);
    expect(runner.requestHint()).toBeNull();
  });
});

function mulberry() {
  let n = 0.123;
  return () => {
    n = (n * 9301 + 0.49297) % 1;
    return n;
  };
}
