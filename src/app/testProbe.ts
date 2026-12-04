import { engineNow } from '../audio/AudioEngine';
import { observeDeck, useAcademy } from '../stores/academyStore';
import { phaseOffsetMs, tempoDifference } from '../learning/BeatmatchEvaluator';
import { deckActions, useDecks } from '../stores/deckStore';
import type { DeckId } from '../types';

function rms(node: AnalyserNode): number {
  const data = new Float32Array(node.fftSize);
  node.getFloatTimeDomainData(data);
  return Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
}

/**
 * Measurements for browser tests, installed only with ?e2e in the URL. setPitch
 * stands in for a steady hand on the fader, so tests can act as a learner.
 */
export function installProbe(): void {
  if (!new URLSearchParams(location.search).has('e2e')) return;
  const probe = {
    state: () => engineNow()?.ctx.state,
    transport: (id: DeckId) => engineNow()?.decks[id].transport(),
    deck: (id: DeckId) => {
      const d = useDecks.getState()[id];
      return { title: d.track?.title ?? null, pitch: d.pitch, motorOn: d.motorOn };
    },
    masterLevel: () => {
      const o = engineNow()?.output;
      return o ? rms(o.outputMeter) : 0;
    },
    /** Linear magnitude of the strongest bin in a frequency band. */
    bandLevel: (id: DeckId, range: string) => {
      const engine = engineNow();
      if (!engine) return 0;
      const node = engine.output.meters[id];
      const data = new Float32Array(node.frequencyBinCount);
      node.getFloatFrequencyData(data);
      const [lo, hi] = range.split('-').map(Number);
      const hz = engine.ctx.sampleRate / node.fftSize;
      let best = -200;
      for (let i = Math.floor(lo / hz); i <= Math.ceil(hi / hz) && i < data.length; i++) best = Math.max(best, data[i]);
      return Math.pow(10, best / 20);
    },
    channelLevel: (id: DeckId) => {
      const o = engineNow()?.output;
      return o ? rms(o.meters[id]) : 0;
    },
    phaseMs: () => {
      const now = engineNow()?.ctx.currentTime;
      const a = observeDeck('A', now);
      const b = observeDeck('B', now);
      return a && b ? phaseOffsetMs(a, b) : null;
    },
    tempoDiff: () => {
      const a = observeDeck('A');
      const b = observeDeck('B');
      return a && b ? tempoDifference(a, b) : null;
    },
    referenceBpm: () => {
      const a = observeDeck('A');
      return a ? a.originalBpm * a.rate : null;
    },
    /** Distance in ms to the next audible kick on Deck A. */
    msToNextBeat: () => {
      const a = observeDeck('A');
      if (!a) return null;
      const period = (a.beats[1] - a.beats[0]) / a.rate;
      const beat = (a.position - a.beats[0]) / (a.beats[1] - a.beats[0]);
      return (Math.ceil(beat) - beat) * period * 1000;
    },
    phase: () => useAcademy.getState().phase,
    setPitch: (id: DeckId, pitch: number) => deckActions.setPitch(id, pitch),
    load: (id: DeckId, trackId: string) => deckActions.load(id, trackId),
  };
  (window as unknown as { __vinyl: typeof probe }).__vinyl = probe;
}
