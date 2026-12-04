import type { TempoAnalysis } from '../audio/analysis/TempoAnalyzer';
import type { RenderedTrack } from '../audio/synth/renderTrack';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./audio.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: never; error?: string }>) => {
      const job = pending.get(event.data.id);
      if (!job) return;
      pending.delete(event.data.id);
      if (event.data.ok) job.resolve(event.data.result as never);
      else job.reject(new Error(event.data.error));
    };
  }
  return worker;
}

function call<T>(message: object, transfer: Transferable[] = []): Promise<T> {
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: never) => void, reject });
    getWorker().postMessage({ ...message, id }, transfer);
  });
}

export const renderRecipe = (recipeId: string) => call<RenderedTrack>({ type: 'render', recipeId });

/** Analysis happens off the main thread and well away from the audio thread. */
export function analyseAudio(left: Float32Array, right: Float32Array, sampleRate: number): Promise<TempoAnalysis> {
  const samples = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) samples[i] = (left[i] + right[i]) * 0.5;
  return call<TempoAnalysis>({ type: 'analyse', samples, sampleRate }, [samples.buffer]);
}
