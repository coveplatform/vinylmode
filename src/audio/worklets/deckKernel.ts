/**
 * Physical model of one turntable, independent of Web Audio so it can be
 * unit-tested. It runs inside an AudioWorklet and owns the true playhead.
 *
 * Speeds are relative: 1 means the record plays at the speed it was cut.
 * Motor, platter, record and playhead are separate states:
 *   motor -> platter (torque) -> record (slipmat friction, or the hand) -> needle
 */

export type KernelConfig = {
  /** Platter acceleration in speed units per second. */
  torque: number;
  /** Braking deceleration in speed units per second. */
  brake: number;
};

export const DEFAULT_KERNEL_CONFIG: KernelConfig = { torque: 1.45, brake: 1.1 };

const SLIP_TAU = 0.035; // slipmat re-grip time constant, seconds
const HAND_GAIN = 60; // how firmly the hand drags the record, 1/seconds
const HAND_TAU = 0.008;
const MAX_HAND_SPEED = 25; // a fast hand spin: well past normal speed, so the record never lags the hand
const NUDGE_RATE = 14; // 1/seconds: how fast a queued nudge is delivered
const MAX_NUDGE_SPEED = 0.22;
const DECLICK_FRAMES = 96;
const SILENT_SPEED = 0.03; // below this, the stylus output fades away

export type KernelReport = {
  position: number;
  recordSpeed: number;
  platterSpeed: number;
  platterRevolutions: number;
  recordRevolutions: number;
  held: boolean;
  needleDown: boolean;
  motorOn: boolean;
  duration: number;
};

export class DeckKernel {
  private left: Float32Array | null = null;
  private right: Float32Array | null = null;
  private length = 0;
  private bufferRate: number;
  private readonly sr: number;

  /** Audio playhead in buffer frames. */
  private position = 0;
  /** Cumulative record travel in seconds, also moves with the needle up. */
  private travel = 0;
  private targetSpeed = 1;
  private platterSpeed = 0;
  private recordSpeed = 0;
  private platterRevs = 0;
  private motorOn = false;
  private held = false;
  private handTarget = 0;
  private nudgeRemaining = 0;
  private bend = 0;
  private needleDown = true;
  private nominalRps = 100 / 3 / 60;
  private fadeGain = 0;
  private declick = 1;
  private declickDirection = 0;
  private pendingSeek: number | null = null;
  private config: KernelConfig = { ...DEFAULT_KERNEL_CONFIG };

  private readonly slipCoef: number;
  private readonly handCoef: number;
  private readonly fadeCoef: number;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.bufferRate = sampleRate;
    this.slipCoef = 1 - Math.exp(-1 / (SLIP_TAU * sampleRate));
    this.handCoef = 1 - Math.exp(-1 / (HAND_TAU * sampleRate));
    this.fadeCoef = 1 - Math.exp(-1 / (0.006 * sampleRate));
  }

  load(left: Float32Array, right: Float32Array, bufferRate: number, startSeconds = 0): void {
    this.left = left;
    this.right = right;
    this.length = left.length;
    this.bufferRate = bufferRate;
    this.position = startSeconds * bufferRate;
    this.pendingSeek = null;
    this.declick = 0;
    this.declickDirection = 1;
  }

  unload(): void {
    this.left = null;
    this.right = null;
    this.length = 0;
    this.position = 0;
  }

  setMotor(on: boolean): void {
    this.motorOn = on;
  }

  /** Target speed from the pitch fader and RPM selector. */
  setTargetSpeed(speed: number): void {
    this.targetSpeed = speed;
  }

  setConfig(config: Partial<KernelConfig>): void {
    this.config = { ...this.config, ...config };
  }

  setNominalRpm(rpm: number): void {
    this.nominalRps = rpm / 60;
  }

  /** Puts a deck straight at speed or at rest, used to prepare exercises. */
  prime(running: boolean): void {
    this.motorOn = running;
    this.platterSpeed = running ? this.targetSpeed : 0;
    this.recordSpeed = this.held ? 0 : this.platterSpeed;
  }

  seek(seconds: number): void {
    this.pendingSeek = seconds * this.bufferRate;
    this.declickDirection = -1;
  }

  setNeedle(down: boolean): void {
    this.needleDown = down;
    this.declickDirection = down ? 1 : -1;
  }

  handDown(): void {
    this.held = true;
    this.handTarget = this.travel;
    this.nudgeRemaining = 0;
  }

  /** Moves the held record by this many seconds of groove. */
  handMove(deltaSeconds: number): void {
    if (this.held) this.handTarget += deltaSeconds;
  }

  handUp(): void {
    this.held = false;
  }

  /**
   * Queues a phase correction in seconds of groove. It is delivered as a short
   * speed change, so the record never jumps and the pitch setting is untouched.
   */
  nudge(deltaSeconds: number): void {
    this.nudgeRemaining += deltaSeconds;
  }

  /** Sustained speed offset, like leaning on the platter edge. 0 ends it. */
  setBend(amount: number): void {
    this.bend = amount;
  }

  process(outL: Float32Array, outR: Float32Array, frames: number): void {
    const dt = 1 / this.sr;
    const rateRatio = this.bufferRate / this.sr;
    const accel = this.config.torque * dt;
    const decel = this.config.brake * dt;

    for (let i = 0; i < frames; i++) {
      // Motor drives platter: finite torque, and a brake when it is off.
      const goal = this.motorOn ? this.targetSpeed : 0;
      const gap = goal - this.platterSpeed;
      const limit = this.motorOn ? accel : decel;
      this.platterSpeed += gap > limit ? limit : gap < -limit ? -limit : gap;
      this.platterRevs += this.platterSpeed * this.nominalRps * dt;

      // The record either rides the slipmat or follows the hand.
      if (this.held) {
        let handSpeed = (this.handTarget - this.travel) * HAND_GAIN;
        handSpeed = Math.max(-MAX_HAND_SPEED, Math.min(MAX_HAND_SPEED, handSpeed));
        this.recordSpeed += (handSpeed - this.recordSpeed) * this.handCoef;
      } else {
        let nudgeSpeed = this.nudgeRemaining * NUDGE_RATE;
        nudgeSpeed = Math.max(-MAX_NUDGE_SPEED, Math.min(MAX_NUDGE_SPEED, nudgeSpeed));
        this.nudgeRemaining -= nudgeSpeed * dt;
        const goalSpeed = this.platterSpeed + nudgeSpeed + this.bend;
        this.recordSpeed += (goalSpeed - this.recordSpeed) * this.slipCoef;
      }
      this.travel += this.recordSpeed * dt;

      // Click-free jumps: fade out, move the needle, fade back in.
      if (this.declickDirection !== 0) {
        this.declick += this.declickDirection / DECLICK_FRAMES;
        if (this.declick <= 0) {
          this.declick = 0;
          if (this.pendingSeek !== null) {
            this.position = this.pendingSeek;
            this.pendingSeek = null;
            this.declickDirection = 1;
          } else {
            this.declickDirection = this.needleDown ? 1 : 0;
          }
        } else if (this.declick >= 1) {
          this.declick = 1;
          this.declickDirection = 0;
        }
      }

      let l = 0;
      let r = 0;
      if (this.needleDown) {
        if (this.left && this.right) {
          l = this.read(this.left, this.position);
          r = this.read(this.right, this.position);
        }
        this.position += this.recordSpeed * rateRatio;
      }

      // Scale level with slow groove speed so a held record is silent, not a DC step.
      const speedAbs = Math.abs(this.recordSpeed);
      const wanted = speedAbs >= SILENT_SPEED ? 1 : speedAbs / SILENT_SPEED;
      this.fadeGain += (wanted - this.fadeGain) * this.fadeCoef;
      const gain = this.fadeGain * this.declick;
      outL[i] = l * gain;
      outR[i] = r * gain;
    }

    // Stop the playhead running far beyond the run-out or the lead-in.
    const min = -5 * this.bufferRate;
    const max = this.length + 5 * this.bufferRate;
    if (this.position < min) this.position = min;
    if (this.position > max) this.position = max;
  }

  /** 4-point cubic Hermite read. */
  private read(data: Float32Array, pos: number): number {
    const index = Math.floor(pos);
    if (index < 1 || index >= this.length - 2) return 0;
    const f = pos - index;
    const y0 = data[index - 1];
    const y1 = data[index];
    const y2 = data[index + 1];
    const y3 = data[index + 2];
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * f + c2) * f + c1) * f + y1;
  }

  report(): KernelReport {
    return {
      position: this.position / this.bufferRate,
      recordSpeed: this.recordSpeed,
      platterSpeed: this.platterSpeed,
      platterRevolutions: this.platterRevs,
      recordRevolutions: this.travel * this.nominalRps,
      held: this.held,
      needleDown: this.needleDown,
      motorOn: this.motorOn,
      duration: this.length / this.bufferRate,
    };
  }
}
