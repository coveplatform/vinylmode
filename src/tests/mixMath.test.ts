import { describe, expect, it } from 'vitest';
import { effectiveBpm, pitchForBpm, pitchToRate, targetSpeed } from '../audio/mixMath';

describe('tempo maths', () => {
  it('matches the worked examples', () => {
    expect(effectiveBpm(120, pitchToRate(3))).toBeCloseTo(123.6, 6);
    expect(effectiveBpm(126, pitchToRate(-4))).toBeCloseTo(120.96, 6);
  });
  it('inverts pitch', () => {
    expect(effectiveBpm(126, pitchToRate(pitchForBpm(126, 124.5)))).toBeCloseTo(124.5, 6);
  });
  it('applies the RPM selector and quartz switch', () => {
    expect(targetSpeed({ pitchPercentage: 5, quartz: false, selectedRpm: 33, nominalRpm: 33 })).toBeCloseTo(1.05);
    expect(targetSpeed({ pitchPercentage: 5, quartz: true, selectedRpm: 33, nominalRpm: 33 })).toBe(1);
    expect(targetSpeed({ pitchPercentage: 0, quartz: false, selectedRpm: 45, nominalRpm: 33 })).toBeCloseTo(1.35);
  });
});
