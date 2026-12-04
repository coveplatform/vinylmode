import { describe, expect, it } from 'vitest';
import { RECIPES } from '../audio/synth/recipes';
import { renderTrack } from '../audio/synth/renderTrack';

describe('practice record levels', () => {
  it('never clips, and sits within a comfortable loudness window', () => {
    const rows: string[] = [];
    let lo = 1;
    let hi = 0;
    for (const r of RECIPES) {
      const t = renderTrack(r, 22050, 40);
      let peak = 0;
      let sum = 0;
      // Measure the full section, past the kick-and-hat intro.
      const start = Math.floor((r.leadIn + (24 * 240) / r.bpm) * 22050);
      for (let i = start; i < t.left.length; i++) {
        peak = Math.max(peak, Math.abs(t.left[i]));
        sum += t.left[i] ** 2;
      }
      const rms = Math.sqrt(sum / (t.left.length - start));
      rows.push(`${r.id} peak ${peak.toFixed(2)} rms ${rms.toFixed(3)}`);
      lo = Math.min(lo, rms);
      hi = Math.max(hi, rms);
      expect(peak).toBeLessThanOrEqual(0.81);
    }
    console.log(rows.join('\n'));
    expect(20 * Math.log10(hi / lo)).toBeLessThan(9);
  }, 60000);
});
