import { describe, expect, it } from 'vitest';
import { DeckKernel } from '../audio/worklets/deckKernel';

const SR = 44100;
const BLOCK = 128;

function makeKernel(seconds = 60, freq = 200) {
  const k = new DeckKernel(SR);
  const n = seconds * SR;
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    l[i] = r[i] = Math.sin((2 * Math.PI * freq * i) / SR);
  }
  k.load(l, r, SR);
  return k;
}

function run(k: DeckKernel, seconds: number, capture?: number[]) {
  const l = new Float32Array(BLOCK);
  const r = new Float32Array(BLOCK);
  const blocks = Math.round((seconds * SR) / BLOCK);
  for (let i = 0; i < blocks; i++) {
    k.process(l, r, BLOCK);
    if (capture) for (const v of l) capture.push(v);
  }
}

const maxStep = (out: number[]) => {
  let worst = 0;
  for (let i = 1; i < out.length; i++) worst = Math.max(worst, Math.abs(out[i] - out[i - 1]));
  return worst;
};

describe('DeckKernel transport', () => {
  it('accelerates to speed rather than jumping there', () => {
    const k = makeKernel();
    k.setMotor(true);
    run(k, 0.1);
    const early = k.report().platterSpeed;
    expect(early).toBeGreaterThan(0.05);
    expect(early).toBeLessThan(0.5);
    run(k, 1.5);
    expect(k.report().platterSpeed).toBeCloseTo(1, 5);
  });

  it('advances at the pitched rate, and negative pitch slows it down', () => {
    for (const speed of [1.03, 0.96]) {
      const k = makeKernel();
      k.setTargetSpeed(speed);
      k.prime(true);
      run(k, 10);
      expect(k.report().position).toBeCloseTo(10 * speed, 1);
    }
  });

  it('keeps two decks independent', () => {
    const a = makeKernel();
    const b = makeKernel();
    a.setTargetSpeed(1);
    b.setTargetSpeed(1.08);
    a.prime(true);
    b.prime(true);
    run(a, 5);
    run(b, 5);
    expect(b.report().position - a.report().position).toBeCloseTo(0.4, 1);
  });

  it('holding stops the audio position while the platter keeps turning', () => {
    const k = makeKernel();
    k.setTargetSpeed(1);
    k.prime(true);
    run(k, 2);
    k.handDown();
    run(k, 0.2);
    const held = k.report();
    run(k, 2);
    const later = k.report();
    expect(Math.abs(later.recordSpeed)).toBeLessThan(0.01);
    expect(later.position - held.position).toBeLessThan(0.002);
    expect(later.platterSpeed).toBeCloseTo(1, 5);
    expect(later.platterRevolutions).toBeGreaterThan(held.platterRevolutions + 1);
  });

  it('releasing resumes from the held position and does not reset the timeline', () => {
    const k = makeKernel();
    k.setTargetSpeed(1);
    k.prime(true);
    run(k, 3);
    k.handDown();
    run(k, 1);
    const held = k.report().position;
    k.handUp();
    run(k, 1);
    const after = k.report();
    expect(after.recordSpeed).toBeCloseTo(1, 3);
    expect(after.position).toBeGreaterThan(held + 0.9);
    expect(after.position).toBeLessThan(held + 1.02);
  });

  it('dragging a held record moves the audio both ways, including backwards', () => {
    const k = makeKernel();
    k.setTargetSpeed(1);
    k.prime(true);
    run(k, 1);
    k.handDown();
    run(k, 0.2);
    const start = k.report().position;
    k.handMove(0.5);
    run(k, 1);
    expect(k.report().position - start).toBeCloseTo(0.5, 2);
    k.handMove(-0.8);
    run(k, 1);
    expect(k.report().position - start).toBeCloseTo(-0.3, 2);
  });

  it('a nudge shifts phase by the exact amount and leaves pitch alone', () => {
    const shifted = makeKernel();
    const control = makeKernel();
    for (const k of [shifted, control]) {
      k.setTargetSpeed(1.02);
      k.prime(true);
    }
    run(shifted, 1);
    run(control, 1);
    shifted.nudge(0.03);
    run(shifted, 2);
    run(control, 2);
    expect(shifted.report().position - control.report().position).toBeCloseTo(0.03, 3);
    expect(shifted.report().recordSpeed).toBeCloseTo(1.02, 3);
    shifted.nudge(-0.05);
    run(shifted, 2);
    run(control, 2);
    expect(shifted.report().position - control.report().position).toBeCloseTo(-0.02, 3);
  });

  it('a bend only lasts while it is applied', () => {
    const k = makeKernel();
    k.setTargetSpeed(1);
    k.prime(true);
    k.setBend(0.04);
    run(k, 1);
    expect(k.report().recordSpeed).toBeCloseTo(1.04, 2);
    k.setBend(0);
    run(k, 0.5);
    expect(k.report().recordSpeed).toBeCloseTo(1, 3);
  });

  it('brakes to a stop instead of cutting off', () => {
    const k = makeKernel();
    k.setTargetSpeed(1);
    k.prime(true);
    k.setMotor(false);
    run(k, 0.2);
    const mid = k.report().platterSpeed;
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(1);
    run(k, 2);
    expect(k.report().platterSpeed).toBe(0);
  });

  it('survives repeated start and stop cycles with no bad samples', () => {
    const k = makeKernel();
    const captured: number[] = [];
    for (let i = 0; i < 40; i++) {
      k.setMotor(i % 2 === 0);
      run(k, 0.05, captured);
    }
    expect(captured.every(Number.isFinite)).toBe(true);
    expect(Math.max(...captured.map(Math.abs))).toBeLessThanOrEqual(1.01);
  });

  it('touching a playing record does not click', () => {
    const k = makeKernel(60, 50);
    k.setTargetSpeed(1);
    k.prime(true);
    run(k, 0.5);
    const out: number[] = [];
    k.handDown();
    run(k, 0.2, out);
    k.handUp();
    run(k, 0.3, out);
    // A full-scale 50 Hz sine moves by about 0.0071 per sample at most.
    expect(maxStep(out)).toBeLessThan(0.03);
  });

  it('seeks without an instantaneous step in the output', () => {
    const k = makeKernel(60, 50);
    k.setTargetSpeed(1);
    k.prime(true);
    run(k, 0.5);
    const out: number[] = [];
    k.seek(20.003);
    run(k, 0.1, out);
    expect(maxStep(out)).toBeLessThan(0.05);
    expect(k.report().position).toBeGreaterThan(20);
  });

  it('plays silence past the end of the record', () => {
    const k = makeKernel(1);
    k.setTargetSpeed(1);
    k.prime(true);
    run(k, 1.5);
    const out: number[] = [];
    run(k, 0.1, out);
    expect(Math.max(...out.map(Math.abs))).toBe(0);
  });
});
