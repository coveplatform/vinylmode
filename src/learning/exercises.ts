import { pitchForBpm } from '../audio/mixMath';
import {
  BeatmatchEvaluator,
  DEFAULT_THRESHOLDS,
  describeMatch,
  effectiveBpmOf,
  fractionalBeat,
  phaseOffsetMs,
  phraseOffsetBeats,
  tempoDifference,
  wrapSigned,
} from './BeatmatchEvaluator';
import type { DeckObservation, MatchSample, Thresholds } from './BeatmatchEvaluator';

export type Rng = () => number;

export type DeckSetup = {
  trackId: string;
  /** Beat number to place the needle on. */
  startBeat: number;
  pitch: number;
  running: boolean;
  held?: boolean;
};

export type ExerciseSetup = { A?: DeckSetup | null; B?: DeckSetup | null };

export type Observation = {
  /** Audio clock in seconds. */
  now: number;
  a: DeckObservation | null;
  b: DeckObservation | null;
  /** Seconds between the audio clock and what the listener hears. */
  latency: number;
};

export type ExerciseView = {
  instruction: string;
  progress: number;
  status?: string;
  answers?: Array<{ id: string; label: string }>;
  tapPad?: boolean;
  /** Button that lets go of the held incoming record. */
  releasePad?: boolean;
  /** 0 to 1: how close the tempo is. */
  proximity?: number;
  /** Controls to light up: values of data-tour attributes. */
  highlight?: string[];
};

export type ExerciseOutcome = {
  passed: boolean;
  score: number;
  dimensions?: Array<{ label: string; value: number }>;
  feedback: string[];
  /** Only true when the learner asked for hints or the exercise showed guidance. */
  assisted?: boolean;
};

export type PairProvider = (rng: Rng) => { reference: TrackRef; incoming: TrackRef };
export type TrackRef = { id: string; bpm: number };

export abstract class Exercise {
  outcome: ExerciseOutcome | null = null;
  /** A new deck arrangement the runner must apply, for instance a new round. */
  pendingSetup: ExerciseSetup | null = null;
  sample: MatchSample | null = null;
  protected rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
  }

  abstract setup(): ExerciseSetup;
  abstract tick(obs: Observation): void;
  abstract view(): ExerciseView;
  tap(_obs: Observation): void {}
  answer(_id: string): void {}
  noteHint(): void {}
  /** Which part of the job is left, so hints can be useful. */
  get hintsApply(): boolean {
    return this.sample !== null;
  }
}

const rand = (rng: Rng, lo: number, hi: number) => lo + (hi - lo) * rng();
const sign = (rng: Rng) => (rng() < 0.5 ? -1 : 1);
const round2 = (v: number) => Math.round(v * 100) / 100;

function pitchFor(ref: TrackRef, incoming: TrackRef, deltaPct: number): number {
  return round2(pitchForBpm(incoming.bpm, ref.bpm * (1 + deltaPct / 100)));
}

const pct = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

/* ---------------------------------- tapping ---------------------------------- */

export type TapConfig = {
  track: TrackRef;
  target: 'beat' | 'bar' | 'phrase';
  phraseBars?: number;
  count: number;
  toleranceMs: number;
  maxMeanMs: number;
  prompt: string;
};

export class TapExercise extends Exercise {
  private readonly cfg: TapConfig;
  private errors: number[] = [];
  private misses = 0;
  private last: number | null = null;
  private lastObs: Observation | null = null;

  constructor(rng: Rng, cfg: TapConfig) {
    super(rng);
    this.cfg = cfg;
  }

  setup(): ExerciseSetup {
    return {
      A: { trackId: this.cfg.track.id, startBeat: 0, pitch: 0, running: true },
      B: null,
    };
  }

  tick(obs: Observation): void {
    this.lastObs = obs;
  }

  /** Beats between targets. */
  private unit(): number {
    if (this.cfg.target === 'beat') return 1;
    if (this.cfg.target === 'bar') return 4;
    return (this.cfg.phraseBars ?? 8) * 4;
  }

  override tap(obs: Observation): void {
    if (this.outcome || !obs.a) return;
    const d = obs.a;
    const heard = d.position - d.recordSpeed * obs.latency;
    const beat = fractionalBeat(heard, d.beats);
    const errorBeats = wrapSigned(beat, this.unit());
    const ms = (errorBeats * 60000) / effectiveBpmOf(d);
    this.last = ms;
    if (Math.abs(ms) <= this.cfg.toleranceMs) this.errors.push(ms);
    else this.misses++;
    if (this.errors.length >= this.cfg.count) this.finish();
    else if (this.misses >= this.cfg.count + 8) this.finish();
  }

  private finish(): void {
    const n = Math.max(1, this.errors.length);
    const mean = this.errors.reduce((s, e) => s + e, 0) / n;
    const meanAbs = this.errors.reduce((s, e) => s + Math.abs(e), 0) / n;
    const spread = Math.sqrt(this.errors.reduce((s, e) => s + (e - mean) ** 2, 0) / n);
    const hit = this.errors.length >= this.cfg.count;
    const passed = hit && meanAbs <= this.cfg.maxMeanMs;
    const feedback: string[] = [];
    if (!hit) feedback.push('Too many taps fell outside the beat. Count the pulse quietly before you start again.');
    else if (mean < -18) feedback.push('You were rushing: your taps landed just ahead of the beat.');
    else if (mean > 18) feedback.push('You were dragging: your taps landed just behind the beat.');
    else feedback.push('Your timing sat right on the beat.');
    if (hit && spread > 45) feedback.push('Your taps were uneven. Aim for the same feel on every tap.');
    this.outcome = {
      passed,
      score: pct(100 - meanAbs * 0.9 - this.misses * 3),
      dimensions: [
        { label: 'Timing', value: pct(100 - meanAbs) },
        { label: 'Consistency', value: pct(100 - spread) },
      ],
      feedback,
    };
  }

  view(): ExerciseView {
    const d = this.lastObs?.a;
    const unitName = this.cfg.target === 'beat' ? 'kick' : this.cfg.target === 'bar' ? 'the one of each bar' : 'each new phrase';
    let status: string | undefined;
    if (this.last !== null) {
      status = Math.abs(this.last) <= this.cfg.toleranceMs ? (Math.abs(this.last) < 30 ? 'On it' : this.last < 0 ? 'A little early' : 'A little late') : this.last < 0 ? 'Too early' : 'Too late';
    }
    return {
      instruction: this.cfg.prompt,
      progress: this.errors.length / this.cfg.count,
      status: status ?? (d && this.cfg.target !== 'beat' ? `Tap on ${unitName}` : undefined),
      tapPad: true,
    };
  }
}

/* ---------------------------------- identify ---------------------------------- */

export type IdentifyConfig = {
  pair: PairProvider;
  mode: 'faster' | 'classify';
  rounds: number;
  required: number;
  /** Tempo differences in percent, one per round. */
  differences: number[];
  guided: boolean;
};

type Truth = 'faster' | 'slower' | 'phase';

export class IdentifyExercise extends Exercise {
  private readonly cfg: IdentifyConfig;
  private round = 0;
  private correct = 0;
  private truth: Truth = 'faster';
  private reveal: string | null = null;

  constructor(rng: Rng, cfg: IdentifyConfig) {
    super(rng);
    this.cfg = cfg;
  }

  private roundSetup(): ExerciseSetup {
    const { reference, incoming } = this.cfg.pair(this.rng);
    const diff = this.cfg.differences[this.round % this.cfg.differences.length];
    const kinds: Truth[] = this.cfg.mode === 'classify' ? ['faster', 'slower', 'phase'] : ['faster', 'slower'];
    const avoid = this.truth;
    let pick = kinds[Math.floor(this.rng() * kinds.length)];
    if (pick === avoid && this.round > 0 && this.rng() < 0.6) pick = kinds[(kinds.indexOf(pick) + 1) % kinds.length];
    this.truth = pick;
    const delta = pick === 'faster' ? diff : pick === 'slower' ? -diff : 0;
    const start = 32 + Math.floor(this.rng() * 4) * 4;
    return {
      A: { trackId: reference.id, startBeat: start, pitch: 0, running: true },
      B: {
        trackId: incoming.id,
        startBeat: start + (pick === 'phase' ? 0.22 + 0.12 * this.rng() : 0),
        pitch: pitchFor(reference, incoming, delta),
        running: true,
      },
    };
  }

  setup(): ExerciseSetup {
    return this.roundSetup();
  }

  tick(obs: Observation): void {
    if (obs.a && obs.b) {
      const tempoDiff = tempoDifference(obs.a, obs.b);
      const phaseMs = phaseOffsetMs(obs.a, obs.b);
      this.sample = { tempoDiff, phaseMs, kind: 'matched', referenceBpm: effectiveBpmOf(obs.a), incomingBpm: effectiveBpmOf(obs.b) };
    }
  }

  override answer(id: string): void {
    if (this.outcome) return;
    if (id === 'next') {
      this.reveal = null;
      this.round++;
      if (this.round >= this.cfg.rounds) {
        const passed = this.correct >= this.cfg.required;
        this.outcome = {
          passed,
          score: pct((this.correct / this.cfg.rounds) * 100),
          feedback: [
            `You identified ${this.correct} of ${this.cfg.rounds} correctly.`,
            passed ? 'Your ears are picking up which record is pulling away.' : 'Listen for the moment the two kicks start to flam. The one arriving first is the faster record.',
          ],
          assisted: this.cfg.guided,
        };
      } else {
        this.pendingSetup = this.roundSetup();
      }
      return;
    }
    if (this.reveal) return;
    const right = id === this.truth;
    if (right) this.correct++;
    const explanation: Record<Truth, string> = {
      faster: 'Deck B was faster: its kick kept arriving a little earlier each bar.',
      slower: 'Deck B was slower: its kick kept arriving a little later each bar.',
      phase: 'Same speed, wrong position: the gap between the kicks stayed the same, so nothing drifted.',
    };
    this.reveal = `${right ? 'Correct.' : 'Not quite.'} ${explanation[this.truth]}`;
  }

  view(): ExerciseView {
    if (this.reveal) {
      return {
        instruction: this.reveal,
        progress: (this.round + 1) / this.cfg.rounds,
        answers: [{ id: 'next', label: this.round + 1 >= this.cfg.rounds ? 'See result' : 'Next pair' }],
      };
    }
    const answers =
      this.cfg.mode === 'classify'
        ? [
            { id: 'faster', label: 'B is faster' },
            { id: 'slower', label: 'B is slower' },
            { id: 'phase', label: 'Same speed, out of phase' },
          ]
        : [
            { id: 'faster', label: 'B is faster' },
            { id: 'slower', label: 'B is slower' },
          ];
    return {
      instruction: `Pair ${this.round + 1} of ${this.cfg.rounds}. Listen for at least four bars, then decide.`,
      progress: this.round / this.cfg.rounds,
      answers,
    };
  }
}

/* ---------------------------------- cue and release ---------------------------------- */

export type ReleaseConfig = {
  pair: PairProvider;
  rounds: number;
  required: number;
  thresholdMs: number;
  /** When set, each round also asks for this phrase alignment. */
  phrases?: number[];
};

export class ReleaseExercise extends Exercise {
  private readonly cfg: ReleaseConfig;
  private round = 0;
  private hits = 0;
  private wasHeld = false;
  private releasedAt: number | null = null;
  private settled = false;
  private message: string | null = null;
  private nextAt: number | null = null;
  private errors: number[] = [];

  constructor(rng: Rng, cfg: ReleaseConfig) {
    super(rng);
    this.cfg = cfg;
  }

  setup(): ExerciseSetup {
    const { reference, incoming } = this.cfg.pair(this.rng);
    const phrase = this.cfg.phrases?.[this.round % this.cfg.phrases.length];
    const start = phrase ? phrase * 4 - 8 - 4 * Math.floor(this.rng() * 2) : 16 + 4 * Math.floor(this.rng() * 8);
    this.wasHeld = true;
    this.releasedAt = null;
    this.settled = false;
    return {
      A: { trackId: reference.id, startBeat: start, pitch: 0, running: true },
      B: { trackId: incoming.id, startBeat: 0, pitch: pitchFor(reference, incoming, 0), running: true, held: true },
    };
  }

  tick(obs: Observation): void {
    if (this.outcome || !obs.a || !obs.b) return;
    if (this.nextAt !== null) {
      if (obs.now >= this.nextAt) {
        this.nextAt = null;
        this.round++;
        if (this.round >= this.cfg.rounds) this.finish();
        else {
          this.message = null;
          this.pendingSetup = this.setup();
        }
      }
      return;
    }
    if (this.wasHeld && !obs.b.held) this.releasedAt = obs.now;
    this.wasHeld = obs.b.held;
    if (this.releasedAt !== null && !this.settled && obs.now - this.releasedAt > 0.4) {
      this.settled = true;
      this.score(obs.a, obs.b);
      this.nextAt = obs.now + 2.4;
    }
  }

  private score(a: DeckObservation, b: DeckObservation): void {
    const ms = phaseOffsetMs(a, b);
    this.errors.push(ms);
    const phrase = this.cfg.phrases?.[this.round % this.cfg.phrases.length];
    const beatOk = Math.abs(ms) <= this.cfg.thresholdMs;
    if (phrase) {
      const off = phraseOffsetBeats(a, b, phrase);
      if (Math.abs(off) >= 0.5) {
        const bars = Math.round(Math.abs(off) / 4);
        this.message = bars > 0
          ? `The beats may be close, but you let go ${bars} bar${bars > 1 ? 's' : ''} too ${off > 0 ? 'early' : 'late'} for the ${phrase}-bar phrase. Wait for the top of the phrase.`
          : `You missed the one of the bar. Release exactly on the first beat of the ${phrase}-bar phrase.`;
        return;
      }
    }
    if (beatOk) {
      this.hits++;
      this.message = Math.abs(ms) <= this.cfg.thresholdMs / 2 ? 'Clean release. The kicks landed together.' : 'Good release. The kicks are close.';
    } else {
      this.message = ms < 0 ? 'You released slightly late. Let go a touch earlier.' : 'You released slightly early. Let go a touch later.';
    }
  }

  private finish(): void {
    const n = Math.max(1, this.errors.length);
    const mean = this.errors.reduce((s, e) => s + Math.abs(e), 0) / n;
    const signed = this.errors.reduce((s, e) => s + e, 0) / n;
    const passed = this.hits >= this.cfg.required;
    const feedback = [`${this.hits} of ${this.cfg.rounds} releases landed on the beat.`];
    if (signed < -20) feedback.push('You tended to release late, and the record needs a moment to reach full speed. Anticipate the kick slightly.');
    else if (signed > 20) feedback.push('You tended to release early. Trust the count and wait a little longer.');
    this.outcome = {
      passed,
      score: pct((this.hits / this.cfg.rounds) * 70 + Math.max(0, 30 - mean * 0.4)),
      dimensions: [{ label: 'Release timing', value: pct(100 - mean) }],
      feedback,
    };
  }

  view(): ExerciseView {
    const phrase = this.cfg.phrases?.[this.round % this.cfg.phrases.length];
    return {
      instruction:
        this.message ??
        (phrase
          ? `Deck B is held on its first beat. Count Deck A and let go on the first beat of the next ${phrase}-bar phrase.`
          : 'Deck B is held on its first kick, with the platter spinning underneath. Let go on a Deck A kick.'),
      progress: (this.round + (this.settled ? 1 : 0)) / this.cfg.rounds,
      status: `Attempt ${Math.min(this.round + 1, this.cfg.rounds)} of ${this.cfg.rounds}`,
      releasePad: this.releasedAt === null,
      highlight: ['platter-B'],
    };
  }
}

/* ---------------------------------- sustained matching ---------------------------------- */

type MatchKindConfig = {
  pair: PairProvider;
  thresholds?: Partial<Thresholds>;
  bars: number;
  /** Tempo offset applied to the incoming record at the start, in percent. */
  startTempoOffset: [number, number];
  /** Phase offset applied at the start, in beats. */
  startPhaseOffset: [number, number];
  highlight: string[];
  instruction: string;
};

/** Holds the records in time for a number of consecutive bars. */
export class MatchExercise extends Exercise {
  protected readonly cfg: MatchKindConfig;
  protected evaluator: BeatmatchEvaluator;
  protected refEnds = false;
  protected lastObs: Observation | null = null;

  constructor(rng: Rng, cfg: MatchKindConfig) {
    super(rng);
    this.cfg = cfg;
    this.evaluator = new BeatmatchEvaluator({ ...DEFAULT_THRESHOLDS, ...cfg.thresholds });
  }

  setup(): ExerciseSetup {
    const { reference, incoming } = this.cfg.pair(this.rng);
    const [t0, t1] = this.cfg.startTempoOffset;
    const [p0, p1] = this.cfg.startPhaseOffset;
    const tempo = rand(this.rng, t0, t1) * sign(this.rng);
    const phase = rand(this.rng, p0, p1) * sign(this.rng);
    const start = 32;
    return {
      A: { trackId: reference.id, startBeat: start, pitch: 0, running: true },
      B: { trackId: incoming.id, startBeat: start + phase, pitch: pitchFor(reference, incoming, tempo), running: true },
    };
  }

  tick(obs: Observation): void {
    if (this.outcome || !obs.a || !obs.b) return;
    this.lastObs = obs;
    this.sample = this.evaluator.observe(obs.a, obs.b, obs.now);
    if (obs.a.position > (obs.a.beats.at(-1) ?? Infinity) - 4) this.refEnds = true;
    this.check();
  }

  override noteHint(): void {
    this.evaluator.noteHint();
  }

  protected check(): void {
    if (this.evaluator.metrics().currentRunBeats >= this.cfg.bars * 4) this.finish(true);
    else if (this.refEnds) this.finish(false);
  }

  protected finish(passed: boolean): void {
    const m = this.evaluator.metrics();
    const s = this.evaluator.scores();
    const t = this.evaluator.thresholds;
    const feedback = describeMatch(m, s, t);
    if (!passed) feedback.unshift('The reference record ran out before the match was held.');
    this.outcome = {
      passed,
      score: passed ? Math.max(s.overall, 50) : Math.min(s.overall, 45),
      dimensions: [
        { label: 'Tempo accuracy', value: s.tempo },
        { label: 'Phase alignment', value: s.phase },
        { label: 'Stability', value: s.stability },
      ],
      feedback,
      assisted: m.hintsUsed > 0,
    };
  }

  view(): ExerciseView {
    const m = this.evaluator.metrics();
    return {
      instruction: this.cfg.instruction,
      progress: Math.min(1, m.currentRunBeats / (this.cfg.bars * 4)),
      status: m.currentRunBeats >= 4 ? `Held for ${Math.floor(m.currentRunBeats / 4)} of ${this.cfg.bars} bars` : undefined,
      highlight: this.cfg.highlight,
    };
  }
}

/* ---------------------------------- pitch ---------------------------------- */

export type TempoConfig = {
  pair: PairProvider;
  thresholdBpm: number;
  holdSeconds: number;
  startOffset: [number, number];
  guided: boolean;
};

/** Pure tempo matching: phase is ignored here on purpose. */
export class TempoExercise extends Exercise {
  private readonly cfg: TempoConfig;
  private heldSince: number | null = null;
  private held = 0;
  private startedAt: number | null = null;
  private adjustments = new BeatmatchEvaluator();
  private lastDiff = 0;
  private direction: 'closer' | 'further' | null = null;

  constructor(rng: Rng, cfg: TempoConfig) {
    super(rng);
    this.cfg = cfg;
  }

  setup(): ExerciseSetup {
    const { reference, incoming } = this.cfg.pair(this.rng);
    const offset = rand(this.rng, ...this.cfg.startOffset) * sign(this.rng);
    return {
      A: { trackId: reference.id, startBeat: 32, pitch: 0, running: true },
      B: { trackId: incoming.id, startBeat: 32, pitch: pitchFor(reference, incoming, offset), running: true },
    };
  }

  tick(obs: Observation): void {
    if (this.outcome || !obs.a || !obs.b) return;
    this.startedAt ??= obs.now;
    this.sample = { ...this.adjustments.observe(obs.a, obs.b, obs.now) };
    const diff = Math.abs(this.sample.tempoDiff);
    if (Math.abs(diff - this.lastDiff) > 0.01) this.direction = diff < this.lastDiff ? 'closer' : 'further';
    this.lastDiff = diff;
    if (diff <= this.cfg.thresholdBpm) {
      this.heldSince ??= obs.now;
      this.held = obs.now - this.heldSince;
      if (this.held >= this.cfg.holdSeconds) this.finish(obs.now);
    } else {
      this.heldSince = null;
      this.held = 0;
    }
  }

  override noteHint(): void {
    this.adjustments.noteHint();
  }

  private finish(now: number): void {
    const seconds = now - (this.startedAt ?? now);
    const m = this.adjustments.metrics();
    this.outcome = {
      passed: true,
      score: pct(100 - Math.max(0, seconds - 20) * 0.5 - this.lastDiff * 40),
      dimensions: [{ label: 'Tempo accuracy', value: pct(100 - (this.lastDiff / this.cfg.thresholdBpm) * 40) }],
      feedback: [
        `You reached the reference speed in ${Math.round(seconds)} seconds.`,
        'The beats may still sit apart. Matching speed and lining up kicks are separate jobs, and you will join them in the next lessons.',
      ],
      assisted: this.cfg.guided || m.hintsUsed > 0,
    };
  }

  view(): ExerciseView {
    const diff = this.sample ? Math.abs(this.sample.tempoDiff) : 8;
    let status: string | undefined;
    if (this.cfg.guided && this.direction) status = this.direction === 'closer' ? 'Getting closer' : 'Getting further away';
    if (this.held > 0) status = 'Speed matched. Hold it there.';
    return {
      instruction: 'Move the Deck B pitch fader until both records run at the same speed. Drifting kicks mean you are not there yet.',
      progress: Math.max(0, Math.min(1, this.held / this.cfg.holdSeconds)),
      status,
      proximity: this.cfg.guided ? Math.max(0, 1 - diff / 6) : undefined,
      highlight: ['pitch-B'],
    };
  }
}

/* ---------------------------------- bracketing ---------------------------------- */

export type BracketConfig = {
  pair: PairProvider;
  crossings: number;
  holdBars: number;
};

/** Converge on the speed by overshooting by less and less. */
/** Beat 96 is bar 24, where every record has its full arrangement going. */
const START_IN_THE_MUSIC = 96;

export class BracketExercise extends Exercise {
  private readonly cfg: BracketConfig;
  private evaluator = new BeatmatchEvaluator();
  private message: string | null = null;
  private side: 1 | -1 | 0 = 0;
  private crossings = 0;
  private peaks: number[] = [];
  private peak = 0;

  constructor(rng: Rng, cfg: BracketConfig) {
    super(rng);
    this.cfg = cfg;
  }

  setup(): ExerciseSetup {
    const { reference, incoming } = this.cfg.pair(this.rng);
    return {
      A: { trackId: reference.id, startBeat: START_IN_THE_MUSIC, pitch: 0, running: true },
      B: { trackId: incoming.id, startBeat: START_IN_THE_MUSIC, pitch: pitchFor(reference, incoming, -rand(this.rng, 1.5, 3)), running: true },
    };
  }

  tick(obs: Observation): void {
    if (this.outcome || !obs.a || !obs.b) return;
    // Out of record: put on a new pair and start the method again.
    if (obs.a.position > (obs.a.beats.at(-1) ?? Infinity) - 4 || obs.b.position > (obs.b.beats.at(-1) ?? Infinity) - 4) {
      this.evaluator = new BeatmatchEvaluator();
      this.side = 0;
      this.crossings = 0;
      this.peaks = [];
      this.peak = 0;
      this.sample = null;
      this.message = 'That record ran out, so here is a new pair. Start again from the top.';
      this.pendingSetup = this.setup();
      return;
    }
    this.sample = this.evaluator.observe(obs.a, obs.b, obs.now);
    const diff = this.sample.tempoDiff;
    if (Math.abs(diff) > 0.1) this.message = null;
    if (Math.abs(diff) > 0.1) {
      const side = diff > 0 ? 1 : -1;
      if (this.side !== 0 && side !== this.side) {
        this.crossings++;
        this.peaks.push(this.peak);
        this.peak = 0;
      }
      this.side = side;
      this.peak = Math.max(this.peak, Math.abs(diff));
    }
    if (this.crossings >= this.cfg.crossings && this.evaluator.metrics().currentRunBeats >= this.cfg.holdBars * 4) {
      this.finish();
    }
  }

  override noteHint(): void {
    this.evaluator.noteHint();
  }

  private finish(): void {
    const m = this.evaluator.metrics();
    const s = this.evaluator.scores();
    let narrowing = 0;
    for (let i = 1; i < this.peaks.length; i++) if (this.peaks[i] < this.peaks[i - 1]) narrowing++;
    const converged = narrowing >= Math.max(1, this.peaks.length - 2);
    const feedback = describeMatch(m, s);
    feedback.unshift(
      converged
        ? 'Each overshoot was smaller than the last, which is exactly how bracketing closes in on the speed.'
        : 'You got there, but your overshoots did not shrink steadily. Halve the move each time you change direction.',
    );
    this.outcome = {
      passed: true,
      score: pct(s.overall * 0.8 + (converged ? 20 : 5)),
      dimensions: [
        { label: 'Tempo accuracy', value: s.tempo },
        { label: 'Phase alignment', value: s.phase },
        { label: 'Stability', value: s.stability },
      ],
      feedback,
      assisted: m.hintsUsed > 0,
    };
  }

  view(): ExerciseView {
    const m = this.evaluator.metrics();
    const diff = this.sample?.tempoDiff ?? 0;
    let instruction: string;
    if (this.message) instruction = this.message;
    else if (this.crossings === 0) instruction = 'Deck B is slow. Push its pitch fader up past the reference until it is clearly too fast.';
    else if (this.crossings < this.cfg.crossings) {
      instruction = diff > 0
        ? 'Now it is too fast. Bring the fader down past the speed, using a smaller move than last time.'
        : 'Now it is too slow. Bring the fader up past the speed, using a smaller move than last time.';
    } else instruction = `You have closed in. Settle the speed, nudge the kicks together, and hold for ${this.cfg.holdBars} bars.`;
    const progress = (Math.min(this.crossings, this.cfg.crossings) / this.cfg.crossings) * 0.7 + Math.min(1, m.currentRunBeats / (this.cfg.holdBars * 4)) * 0.3;
    return {
      instruction,
      progress,
      status: `Direction changes: ${Math.min(this.crossings, this.cfg.crossings)} of ${this.cfg.crossings}`,
      highlight: ['pitch-B', 'nudge-B'],
    };
  }
}

/* ---------------------------------- full blind mix ---------------------------------- */

export type FullMixConfig = {
  pair: PairProvider;
  thresholds?: Partial<Thresholds>;
  holdBars: number;
  startTempoRange: [number, number];
};

/** Cue, release, match and hold, with nothing on screen to lean on. */
export class FullMixExercise extends Exercise {
  private readonly cfg: FullMixConfig;
  private evaluator: BeatmatchEvaluator;
  private released = false;
  private held = true;
  private holdDone = false;

  constructor(rng: Rng, cfg: FullMixConfig) {
    super(rng);
    this.cfg = cfg;
    this.evaluator = new BeatmatchEvaluator({ ...DEFAULT_THRESHOLDS, ...cfg.thresholds });
  }

  setup(): ExerciseSetup {
    const { reference, incoming } = this.cfg.pair(this.rng);
    const offset = rand(this.rng, ...this.cfg.startTempoRange) * sign(this.rng);
    return {
      A: { trackId: reference.id, startBeat: 32, pitch: 0, running: true },
      B: { trackId: incoming.id, startBeat: 0, pitch: pitchFor(reference, incoming, offset), running: true, held: true },
    };
  }

  tick(obs: Observation): void {
    if (this.outcome || !obs.a || !obs.b) return;
    if (this.held && !obs.b.held) this.released = true;
    this.held = obs.b.held;
    this.sample = this.evaluator.observe(obs.a, obs.b, obs.now);
    const m = this.evaluator.metrics();
    if (m.currentRunBeats >= this.cfg.holdBars * 4) {
      this.holdDone = true;
      this.finish(true);
      return;
    }
    if (obs.a.position > (obs.a.beats.at(-1) ?? Infinity) - 4) this.finish(false);
  }

  override noteHint(): void {
    this.evaluator.noteHint();
  }

  private finish(passed: boolean): void {
    const m = this.evaluator.metrics();
    const s = this.evaluator.scores();
    const feedback = describeMatch(m, s, this.evaluator.thresholds);
    if (!this.holdDone) feedback.unshift(`You did not hold a clean ${this.cfg.holdBars}-bar match before the reference record ran out.`);
    const dimensions = [
      { label: 'Tempo accuracy', value: s.tempo },
      { label: 'Phase alignment', value: s.phase },
      { label: 'Stability', value: s.stability },
      { label: 'Corrections', value: pct(100 - m.phaseCorrections * 2) },
    ];
    this.outcome = {
      passed,
      score: passed ? Math.max(s.overall, 50) : Math.min(s.overall, 45),
      dimensions,
      feedback,
      assisted: m.hintsUsed > 0,
    };
  }

  view(): ExerciseView {
    const m = this.evaluator.metrics();
    let instruction: string;
    let progress: number;
    if (!this.released) {
      instruction = 'Deck B is held on its first beat. Count Deck A in and let go on a kick.';
      progress = 0;
    } else {
      instruction = `Set the speed by ear, correct the phase, and hold both records together for ${this.cfg.holdBars} bars.`;
      progress = 0.15 + 0.85 * Math.min(1, m.currentRunBeats / (this.cfg.holdBars * 4));
    }
    return { instruction, progress, releasePad: !this.released };
  }
}

