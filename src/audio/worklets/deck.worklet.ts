/// <reference lib="webworker" />
import { DeckKernel } from './deckKernel';
import type { KernelConfig } from './deckKernel';

declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: unknown);
}
declare function registerProcessor(name: string, ctor: unknown): void;

export type DeckCommand =
  | { type: 'load'; left: Float32Array; right: Float32Array; sampleRate: number; start: number }
  | { type: 'unload' }
  | { type: 'motor'; on: boolean }
  | { type: 'speed'; speed: number }
  | { type: 'prime'; running: boolean }
  | { type: 'seek'; seconds: number }
  | { type: 'needle'; down: boolean }
  | { type: 'handDown' }
  | { type: 'handMove'; delta: number }
  | { type: 'handUp' }
  | { type: 'nudge'; delta: number }
  | { type: 'bend'; amount: number }
  | { type: 'nominalRpm'; rpm: number }
  | { type: 'config'; config: Partial<KernelConfig> };

const REPORT_FRAMES = 512;

class DeckProcessor extends AudioWorkletProcessor {
  private readonly kernel = new DeckKernel(sampleRate);
  private sinceReport = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<DeckCommand>) => this.handle(event.data);
  }

  private handle(cmd: DeckCommand): void {
    const k = this.kernel;
    switch (cmd.type) {
      case 'load':
        k.load(cmd.left, cmd.right, cmd.sampleRate, cmd.start);
        break;
      case 'unload':
        k.unload();
        break;
      case 'motor':
        k.setMotor(cmd.on);
        break;
      case 'speed':
        k.setTargetSpeed(cmd.speed);
        break;
      case 'prime':
        k.prime(cmd.running);
        break;
      case 'seek':
        k.seek(cmd.seconds);
        break;
      case 'needle':
        k.setNeedle(cmd.down);
        break;
      case 'handDown':
        k.handDown();
        break;
      case 'handMove':
        k.handMove(cmd.delta);
        break;
      case 'handUp':
        k.handUp();
        break;
      case 'nudge':
        k.nudge(cmd.delta);
        break;
      case 'bend':
        k.setBend(cmd.amount);
        break;
      case 'nominalRpm':
        k.setNominalRpm(cmd.rpm);
        break;
      case 'config':
        k.setConfig(cmd.config);
        break;
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    const left = out[0];
    const right = out[1] ?? out[0];
    this.kernel.process(left, right, left.length);
    this.sinceReport += left.length;
    if (this.sinceReport >= REPORT_FRAMES) {
      this.sinceReport = 0;
      this.port.postMessage({ ...this.kernel.report(), time: currentTime });
    }
    return true;
  }
}

registerProcessor('deck-processor', DeckProcessor);
