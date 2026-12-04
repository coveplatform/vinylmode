/// <reference lib="webworker" />
import { analyzeTempo } from '../audio/analysis/TempoAnalyzer';
import { RECIPES } from '../audio/synth/recipes';
import { renderTrack } from '../audio/synth/renderTrack';

export type WorkerRequest =
  | { id: number; type: 'render'; recipeId: string }
  | { id: number; type: 'analyse'; samples: Float32Array; sampleRate: number };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'render') {
      const recipe = RECIPES.find((r) => r.id === req.recipeId);
      if (!recipe) throw new Error(`Unknown practice record ${req.recipeId}`);
      const track = renderTrack(recipe);
      self.postMessage({ id: req.id, ok: true, result: track }, {
        transfer: [track.left.buffer as ArrayBuffer, track.right.buffer as ArrayBuffer],
      });
    } else {
      self.postMessage({ id: req.id, ok: true, result: analyzeTempo(req.samples, req.sampleRate) });
    }
  } catch (error) {
    self.postMessage({ id: req.id, ok: false, error: String(error) });
  }
};
