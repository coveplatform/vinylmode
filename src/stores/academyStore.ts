import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { engineNow, getEngine } from '../audio/AudioEngine';
import { positionOfBeat } from '../learning/BeatmatchEvaluator';
import type { DeckObservation } from '../learning/BeatmatchEvaluator';
import type { DeckSetup, ExerciseSetup, ExerciseView, Observation } from '../learning/exercises';
import type { Hint } from '../learning/HintEngine';
import { LessonRunner } from '../learning/LessonEngine';
import type { LessonResult } from '../learning/LessonEngine';
import { findLesson } from '../learning/lessons';
import type { Assist, Lesson } from '../learning/lessons';
import type { DeckId } from '../types';
import { arrangeDeck, deckActions, useDecks } from './deckStore';
import { findTrack } from './libraryStore';
import { useUi } from './uiStore';

export type LessonProgress = { passed: boolean; assisted: boolean; bestScore: number; attempts: number; bestUnassisted?: number };

type Phase = 'brief' | 'preparing' | 'running' | 'result';

type AcademyState = {
  progress: Record<string, LessonProgress>;
  lesson: Lesson | null;
  phase: Phase;
  view: ExerciseView | null;
  stage: { index: number; count: number };
  hint: Hint | null;
  hintsUsed: number;
  offerHelp: boolean;
  result: LessonResult | null;
  open: (lessonId: string) => void;
  start: () => Promise<void>;
  leave: () => void;
  tap: () => void;
  answer: (id: string) => void;
  release: () => void;
  requestHint: () => void;
};

let runner: LessonRunner | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let busy = false;

/** Reads the decks for the evaluator. It has no way to write to them. */
export function observeDeck(id: DeckId, now?: number): DeckObservation | null {
  const engine = engineNow();
  const track = useDecks.getState()[id].track;
  if (!engine || !track?.originalBpm || !track.beatPositionsSeconds) return null;
  const t = engine.decks[id].transport(now);
  return {
    originalBpm: track.originalBpm,
    beats: track.beatPositionsSeconds,
    downbeats: track.downbeatPositionsSeconds ?? [],
    phraseBars: track.phraseBars ?? 8,
    position: t.position,
    rate: t.platterSpeed,
    recordSpeed: t.recordSpeed,
    held: t.held,
  };
}

function observe(): Observation {
  const engine = engineNow();
  const now = engine?.ctx.currentTime ?? 0;
  return {
    now,
    a: observeDeck('A', now),
    b: observeDeck('B', now),
    latency: engine?.outputLatency() ?? 0,
  };
}

async function applyDeck(id: DeckId, setup: DeckSetup | null | undefined): Promise<void> {
  if (setup === undefined) return;
  if (setup === null) {
    deckActions.setMotor(id, false);
    return;
  }
  const beats = findTrack(setup.trackId)?.beatPositionsSeconds ?? [];
  await arrangeDeck(id, {
    trackId: setup.trackId,
    position: positionOfBeat(setup.startBeat, beats),
    pitch: setup.pitch,
    running: setup.running,
    held: setup.held ?? false,
  });
}

async function applySetup(setup: ExerciseSetup): Promise<void> {
  busy = true;
  deckActions.setSolo(null);
  // Load first, then place both decks together so their offset is exact.
  const load = (id: DeckId, s: DeckSetup | null | undefined) =>
    s && useDecks.getState()[id].track?.id !== s.trackId ? deckActions.load(id, s.trackId) : Promise.resolve(true);
  await Promise.all([load('A', setup.A), load('B', setup.B)]);
  await Promise.all([applyDeck('A', setup.A), applyDeck('B', setup.B)]);
  // The first audio reports must arrive before the evaluator reads the decks.
  await new Promise((r) => setTimeout(r, 120));
  busy = false;
}

function stopLoop(): void {
  if (interval) clearInterval(interval);
  interval = null;
}

export const useAcademy = create<AcademyState>()(
  persist(
    (set, get) => {
      const publish = () => {
        if (!runner) return;
        set({
          view: runner.view(),
          stage: { index: runner.stageIndex, count: runner.stageCount },
          hint: runner.currentHint(),
          hintsUsed: runner.hintsUsed,
          offerHelp: runner.shouldOfferHelp,
        });
      };

      const finish = (result: LessonResult) => {
        stopLoop();
        const lesson = get().lesson;
        if (!lesson) return;
        const previous = get().progress[lesson.id];
        const unassisted = result.passed && !result.assisted ? result.score : undefined;
        const entry: LessonProgress = {
          passed: (previous?.passed ?? false) || result.passed,
          assisted: previous?.passed && !previous.assisted ? false : result.assisted,
          bestScore: Math.max(previous?.bestScore ?? 0, result.passed ? result.score : 0),
          attempts: (previous?.attempts ?? 0) + 1,
          bestUnassisted: Math.max(previous?.bestUnassisted ?? 0, unassisted ?? 0) || undefined,
        };
        set({ result, phase: 'result', progress: { ...get().progress, [lesson.id]: entry } });
      };

      const loop = () => {
        if (!runner || busy) return;
        const setup = runner.tick(observe());
        if (setup) void applySetup(setup);
        if (runner.result) finish(runner.result);
        publish();
      };

      return {
        progress: {},
        lesson: null,
        phase: 'brief',
        view: null,
        stage: { index: 0, count: 1 },
        hint: null,
        hintsUsed: 0,
        offerHelp: false,
        result: null,

        open: (lessonId) => {
          const lesson = findLesson(lessonId);
          if (!lesson) return;
          stopLoop();
          runner = null;
          set({ lesson, phase: 'brief', view: null, result: null, hint: null, hintsUsed: 0, offerHelp: false });
          useUi.getState().setView('freestyle');
        },

        start: async () => {
          const lesson = get().lesson;
          if (!lesson) return;
          set({ phase: 'preparing', result: null, hint: null, hintsUsed: 0 });
          runner = new LessonRunner(lesson);
          const engine = await getEngine();
          await engine.resume();
          await applySetup(runner.firstSetup());
          set({ phase: 'running' });
          publish();
          stopLoop();
          interval = setInterval(loop, 33);
        },

        leave: () => {
          stopLoop();
          runner = null;
          for (const id of ['A', 'B'] as const) {
            if (useDecks.getState()[id].held) deckActions.release(id);
          }
          set({ lesson: null, phase: 'brief', view: null, result: null, hint: null });
        },

        tap: () => {
          if (!runner) return;
          runner.tap(observe());
          publish();
        },

        answer: (id) => {
          if (!runner) return;
          const setup = runner.answer(id);
          if (setup) void applySetup(setup);
          if (runner.result) finish(runner.result);
          publish();
        },

        /** Lets go of the prepared record: same effect as lifting the hand. */
        release: () => deckActions.release('B'),

        requestHint: () => {
          if (!runner) return;
          runner.requestHint();
          publish();
        },
      };
    },
    { name: 'vinyl-progress', partialize: (s) => ({ progress: s.progress }) },
  ),
);

/** Assistance in force: the lesson's rules win over personal settings. */
export function useEffectiveAssist(settings: Assist): Assist {
  const lesson = useAcademy((s) => s.lesson);
  const phase = useAcademy((s) => s.phase);
  return lesson && phase !== 'result' ? lesson.assist : settings;
}
