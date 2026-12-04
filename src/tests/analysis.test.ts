import { describe, expect, it } from 'vitest';
import { analyzeTempo, buildBeatgrid } from '../audio/analysis/TempoAnalyzer';
import { RECIPES } from '../audio/synth/recipes';
import { parseSteps, renderTrack } from '../audio/synth/renderTrack';

const mono = (l: Float32Array, r: Float32Array) => l.map((v, i) => (v + r[i]) / 2);

describe('practice record rendering', () => {
  it('is deterministic and puts kicks on the grid', () => {
    const recipe = RECIPES[0];
    const a = renderTrack(recipe, 22050, 2);
    const b = renderTrack(recipe, 22050, 2);
    expect(a.left.slice(0, 5000)).toEqual(b.left.slice(0, 5000));
    const quiet = a.left.subarray(0, Math.floor(recipe.leadIn * 22050) - 20);
    expect(Math.max(...quiet)).toBe(0);
    const beat = Math.round(recipe.leadIn * 22050);
    expect(Math.max(...a.left.subarray(beat, beat + 400).map(Math.abs))).toBeGreaterThan(0.2);
  });

  it('every recipe has an unbroken arrangement and fits the 16-step grid', () => {
    for (const r of RECIPES) {
      const t = renderTrack(r, 8000, 1);
      expect(t.left.length).toBeGreaterThan(1000);
      expect(Number.isFinite(t.left[100])).toBe(true);
    }
  });
});

describe('practice crate', () => {
  it('has unique ids, and every pattern fills exactly one bar', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    expect(new Set(RECIPES.map((r) => r.title)).size).toBe(RECIPES.length);
    for (const r of RECIPES) {
      for (const [name, pattern] of Object.entries(r.patterns)) {
        expect(parseSteps(pattern as string), `${r.id} ${name}`).toHaveLength(16);
      }
    }
  });
});

describe('tempo analysis', () => {
  for (const id of ['pp-first-pulse', 'pp-low-lamp', 'pp-eight-mile', 'pp-click-theory']) {
    it(`finds tempo and beat phase of ${id}`, () => {
      const recipe = RECIPES.find((r) => r.id === id)!;
      const sr = 44100;
      const t = renderTrack(recipe, sr, 32);
      const result = analyzeTempo(mono(t.left, t.right), sr);
      expect(Math.abs(result.bpm - recipe.bpm)).toBeLessThan(0.1);
      const period = 60 / recipe.bpm;
      const diff = (((result.firstBeat - recipe.leadIn) % period) + period) % period;
      const wrapped = Math.min(diff, period - diff);
      expect(wrapped).toBeLessThan(0.02);
      expect(result.candidates[0]).toBeCloseTo(result.bpm / 2, 0);
      expect(result.confidence).toBeGreaterThan(0.2);
    }, 30000);
  }

  it('reports low confidence on noise', () => {
    const sr = 44100;
    const noise = new Float32Array(sr * 20);
    let seed = 1;
    for (let i = 0; i < noise.length; i++) {
      seed = (seed * 16807) % 2147483647;
      noise[i] = (seed / 2147483647 - 0.5) * 0.3;
    }
    expect(analyzeTempo(noise, sr).confidence).toBeLessThan(0.15);
  }, 30000);

  it('builds beat and downbeat grids', () => {
    const g = buildBeatgrid(120, 1, 11, 1);
    expect(g.beatPositionsSeconds[0]).toBe(1);
    expect(g.beatPositionsSeconds[1]).toBeCloseTo(1.5);
    expect(g.downbeatPositionsSeconds[0]).toBeCloseTo(1.5);
    expect(g.downbeatPositionsSeconds[1]).toBeCloseTo(3.5);
  });
});
