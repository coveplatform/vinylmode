import { mulberry32 } from '../audio/synth/voices';
import type { Exercise, ExerciseOutcome, ExerciseSetup, ExerciseView, Observation } from './exercises';
import { hintFor } from './HintEngine';
import type { Hint, HintLevel } from './HintEngine';
import type { Lesson } from './lessons';

export type LessonResult = {
  passed: boolean;
  assisted: boolean;
  score: number;
  stages: ExerciseOutcome[];
};

const NO_PROGRESS_SECONDS = 30;

/** Runs one lesson: stage order, hints and the final result. No audio or React. */
export class LessonRunner {
  readonly lesson: Lesson;
  private stage = 0;
  private exercise: Exercise;
  private readonly rng: () => number;
  private outcomes: ExerciseOutcome[] = [];
  private hintLevel: HintLevel = 0;
  private hintsRequested = 0;
  private bestProgress = 0;
  private lastProgressAt: number | null = null;
  private clock = 0;
  result: LessonResult | null = null;

  constructor(lesson: Lesson, seed = Date.now() % 2147483647) {
    this.lesson = lesson;
    this.rng = mulberry32(seed);
    this.exercise = lesson.stages[0](this.rng);
  }

  get stageIndex(): number {
    return this.stage;
  }

  get stageCount(): number {
    return this.lesson.stages.length;
  }

  firstSetup(): ExerciseSetup {
    return this.exercise.setup();
  }

  /** Returns a setup when the decks need to be arranged again. */
  tick(obs: Observation): ExerciseSetup | null {
    if (this.result) return null;
    this.clock = obs.now;
    this.exercise.tick(obs);
    const progress = this.exercise.view().progress;
    if (progress > this.bestProgress + 0.01 || this.lastProgressAt === null) {
      this.bestProgress = Math.max(progress, this.bestProgress);
      this.lastProgressAt = obs.now;
    }
    const pending = this.takePending();
    if (pending) return pending;
    if (this.exercise.outcome) return this.advance();
    return null;
  }

  private takePending(): ExerciseSetup | null {
    const pending = this.exercise.pendingSetup;
    this.exercise.pendingSetup = null;
    return pending;
  }

  private advance(): ExerciseSetup | null {
    const outcome = this.exercise.outcome as ExerciseOutcome;
    this.outcomes.push(outcome);
    if (!outcome.passed || this.stage === this.lesson.stages.length - 1) {
      const passed = outcome.passed;
      const n = this.outcomes.length;
      this.result = {
        passed,
        assisted: this.hintsRequested > 0 || this.outcomes.some((o) => o.assisted),
        score: Math.round(this.outcomes.reduce((s, o) => s + o.score, 0) / n),
        stages: this.outcomes,
      };
      return null;
    }
    this.stage++;
    this.exercise = this.lesson.stages[this.stage](this.rng);
    this.bestProgress = 0;
    this.lastProgressAt = null;
    this.hintLevel = 0;
    return this.exercise.setup();
  }

  tap(obs: Observation): void {
    this.exercise.tap(obs);
  }

  answer(id: string): ExerciseSetup | null {
    this.exercise.answer(id);
    const pending = this.takePending();
    if (pending) return pending;
    return this.exercise.outcome ? this.advance() : null;
  }

  view(): ExerciseView {
    return this.exercise.view();
  }

  get hintsAvailable(): boolean {
    return this.lesson.allowHints && this.exercise.hintsApply;
  }

  /** The highest level this lesson offers. Challenges stop at level 2. */
  get maxHintLevel(): HintLevel {
    return this.lesson.id.startsWith('challenge-') ? 2 : 4;
  }

  /** True once the learner has made no progress for a while. */
  get shouldOfferHelp(): boolean {
    if (!this.hintsAvailable || this.lastProgressAt === null) return false;
    return this.clock - this.lastProgressAt >= NO_PROGRESS_SECONDS;
  }

  requestHint(): Hint | null {
    if (!this.hintsAvailable || !this.exercise.sample) return null;
    this.hintLevel = Math.min(this.hintLevel + 1, this.maxHintLevel) as HintLevel;
    this.hintsRequested++;
    this.exercise.noteHint();
    this.lastProgressAt = this.clock;
    return hintFor(this.hintLevel, this.exercise.sample);
  }

  /** Refreshes the text at the current level without using up another hint. */
  currentHint(): Hint | null {
    if (this.hintLevel === 0 || !this.exercise.sample) return null;
    return hintFor(this.hintLevel, this.exercise.sample);
  }

  get hintsUsed(): number {
    return this.hintsRequested;
  }
}
