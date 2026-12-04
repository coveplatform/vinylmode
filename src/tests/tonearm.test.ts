import { describe, expect, it } from 'vitest';
import {
  ARM_REST_ANGLE,
  INNER_GROOVE,
  OUTER_GROOVE,
  PLATTER_CENTRE,
  RECORD_RADIUS,
  armAngleForProgress,
  stylusPosition,
} from '../components/Turntable/tonearmGeometry';

const radiusAt = (degrees: number) => {
  const p = stylusPosition(degrees);
  return Math.hypot(p.x - PLATTER_CENTRE.x, p.y - PLATTER_CENTRE.y);
};

describe('tonearm', () => {
  it('starts in the outer groove, on the record', () => {
    expect(radiusAt(armAngleForProgress(0))).toBeCloseTo(OUTER_GROOVE, 6);
    expect(OUTER_GROOVE).toBeLessThan(RECORD_RADIUS);
  });

  it('ends at the inner groove, just outside the label', () => {
    expect(radiusAt(armAngleForProgress(1))).toBeCloseTo(INNER_GROOVE, 6);
  });

  it('moves steadily inward as the record plays', () => {
    let last = Infinity;
    for (let p = 0; p <= 1; p += 0.1) {
      const r = radiusAt(armAngleForProgress(p));
      expect(r).toBeLessThan(last);
      last = r;
    }
  });

  it('clamps outside the record length', () => {
    expect(armAngleForProgress(-1)).toBe(armAngleForProgress(0));
    expect(armAngleForProgress(2)).toBe(armAngleForProgress(1));
  });

  it('rests clear of the platter', () => {
    expect(radiusAt(ARM_REST_ANGLE)).toBeGreaterThan(36);
  });
});
