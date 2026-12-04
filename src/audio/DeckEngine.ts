import type { DeckTransport } from '../types';
import type { DeckCommand } from './worklets/deck.worklet';
import type { KernelConfig, KernelReport } from './worklets/deckKernel';

export type DeckAudio = {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
};

type TimedReport = KernelReport & { time: number };

const EMPTY: TimedReport = {
  position: 0,
  recordSpeed: 0,
  platterSpeed: 0,
  platterRevolutions: 0,
  recordRevolutions: 0,
  held: false,
  needleDown: true,
  motorOn: false,
  duration: 0,
  time: 0,
};

/** Main-thread handle on one deck. The worklet stays the authority on timing. */
export class DeckEngine {
  readonly node: AudioWorkletNode;
  private last: TimedReport = EMPTY;
  private readonly ctx: AudioContext;
  private nominalRps = 100 / 3 / 60;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.node = new AudioWorkletNode(ctx, 'deck-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node.port.onmessage = (event: MessageEvent<TimedReport>) => {
      this.last = event.data;
    };
  }

  private send(cmd: DeckCommand, transfer: Transferable[] = []): void {
    this.node.port.postMessage(cmd, transfer);
  }

  /** Transfers the samples to the audio thread: the caller loses the arrays. */
  load(audio: DeckAudio, start = 0): void {
    const transfer: Transferable[] = [audio.left.buffer as ArrayBuffer];
    if (audio.right.buffer !== audio.left.buffer) transfer.push(audio.right.buffer as ArrayBuffer);
    const duration = audio.left.length / audio.sampleRate;
    this.send({ type: 'load', left: audio.left, right: audio.right, sampleRate: audio.sampleRate, start }, transfer);
    this.last = { ...this.last, position: start, duration, time: this.ctx.currentTime };
  }

  unload(): void {
    this.send({ type: 'unload' });
    this.last = { ...this.last, position: 0, duration: 0, time: this.ctx.currentTime };
  }
  setMotor(on: boolean): void {
    this.send({ type: 'motor', on });
  }
  setSpeed(speed: number): void {
    this.send({ type: 'speed', speed });
  }
  prime(running: boolean): void {
    this.send({ type: 'prime', running });
  }
  seek(seconds: number): void {
    this.send({ type: 'seek', seconds });
    this.last = { ...this.last, position: seconds, time: this.ctx.currentTime };
  }
  setNeedle(down: boolean): void {
    this.send({ type: 'needle', down });
  }
  handDown(): void {
    this.send({ type: 'handDown' });
  }
  handMove(delta: number): void {
    this.send({ type: 'handMove', delta });
  }
  handUp(): void {
    this.send({ type: 'handUp' });
  }
  nudge(delta: number): void {
    this.send({ type: 'nudge', delta });
  }
  bend(amount: number): void {
    this.send({ type: 'bend', amount });
  }
  setNominalRpm(rpm: number): void {
    this.nominalRps = rpm / 60;
    this.send({ type: 'nominalRpm', rpm });
  }
  configure(config: Partial<KernelConfig>): void {
    this.send({ type: 'config', config });
  }

  /**
   * Latest audio-thread report, projected forward to the audio clock. Pass the
   * same `now` when comparing decks: the clock can tick between two reads.
   */
  transport(now = this.ctx.currentTime): DeckTransport {
    const r = this.last;
    const running = this.ctx.state === 'running';
    const dt = running ? Math.max(0, Math.min(0.1, now - r.time)) : 0;
    return {
      position: r.position + (r.needleDown ? r.recordSpeed * dt : 0),
      recordSpeed: r.recordSpeed,
      platterSpeed: r.platterSpeed,
      platterRevolutions: r.platterRevolutions + r.platterSpeed * this.nominalRps * dt,
      recordRevolutions: r.recordRevolutions + r.recordSpeed * this.nominalRps * dt,
      held: r.held,
      needleDown: r.needleDown,
      motorOn: r.motorOn,
      duration: r.duration,
    };
  }
}
