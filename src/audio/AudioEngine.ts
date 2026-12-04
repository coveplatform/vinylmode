import type { DeckId } from '../types';
import { DeckEngine } from './DeckEngine';
import { OutputBus } from './OutputBus';
import workletUrl from './worklets/deck.worklet.ts?worker&url';

/**
 * Owns the single AudioContext. React never holds timing: the UI reads
 * transports from here and sends commands in.
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  readonly output: OutputBus;
  readonly decks: Record<DeckId, DeckEngine>;

  private constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.output = new OutputBus(ctx);
    this.decks = { A: new DeckEngine(ctx), B: new DeckEngine(ctx) };
    this.decks.A.node.connect(this.output.inputs.A);
    this.decks.B.node.connect(this.output.inputs.B);
  }

  static async create(): Promise<AudioEngine> {
    if (typeof AudioContext === 'undefined' || typeof AudioWorkletNode === 'undefined') {
      throw new Error('This browser has no Web Audio support, so the decks cannot run. Use a recent Chrome, Edge, Firefox or Safari.');
    }
    const ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 44100 });
    await ctx.audioWorklet.addModule(workletUrl);
    return new AudioEngine(ctx);
  }

  /** Must follow a user gesture in most browsers. */
  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  /** Time between the audio clock and what the listener hears. */
  outputLatency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number };
    return (c.baseLatency ?? 0) + (c.outputLatency ?? 0);
  }
}

let enginePromise: Promise<AudioEngine> | null = null;
let engineInstance: AudioEngine | null = null;

export function getEngine(): Promise<AudioEngine> {
  if (!enginePromise) {
    enginePromise = AudioEngine.create().then((e) => {
      engineInstance = e;
      return e;
    });
  }
  return enginePromise;
}

/** The engine if it is ready. Render loops use this and skip a frame otherwise. */
export function engineNow(): AudioEngine | null {
  return engineInstance;
}
