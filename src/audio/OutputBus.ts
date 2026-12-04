import type { DeckId } from '../types';

// One deck at full level sits just under the limiter, and two together only lean on it.
const DECK_GAIN = 0.51;
const SUM_GAIN = 0.72;
const OUTPUT_GAIN = 0.72;
const MUTE_SMOOTH = 0.008;

const analyser = (ctx: AudioContext) => {
  const m = ctx.createAnalyser();
  m.fftSize = 1024;
  m.smoothingTimeConstant = 0;
  return m;
};

/** Both decks at one fixed level, through a limiter to the speakers. */
export class OutputBus {
  readonly inputs: Record<DeckId, GainNode>;
  readonly meters: Record<DeckId, AnalyserNode>;
  readonly outputMeter: AnalyserNode;
  private readonly ctx: AudioContext;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const sum = ctx.createGain();
    sum.gain.value = SUM_GAIN;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 1;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    const output = ctx.createGain();
    output.gain.value = OUTPUT_GAIN;
    this.outputMeter = analyser(ctx);

    const channel = (): [GainNode, AnalyserNode] => {
      const input = ctx.createGain();
      input.gain.value = DECK_GAIN;
      const meter = analyser(ctx);
      input.connect(meter);
      input.connect(sum);
      return [input, meter];
    };
    const [a, meterA] = channel();
    const [b, meterB] = channel();
    this.inputs = { A: a, B: b };
    this.meters = { A: meterA, B: meterB };

    sum.connect(limiter);
    limiter.connect(output);
    output.connect(this.outputMeter);
    output.connect(ctx.destination);
  }

  setMuted(id: DeckId, muted: boolean): void {
    this.inputs[id].gain.setTargetAtTime(muted ? 0 : DECK_GAIN, this.ctx.currentTime, MUTE_SMOOTH);
  }
}
