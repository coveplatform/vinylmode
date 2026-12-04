/**
 * Tonearm geometry, in the deck's drawing units (1 unit = 1% of deck width).
 * The stylus swings on a fixed arc, so its angle comes from the triangle formed
 * by the pivot, the spindle and the groove under the needle.
 */

export const PLATTER_CENTRE = { x: 39.5, y: 38.5 };
export const RECORD_RADIUS = 32.4;
/** Where the music starts and ends on the record. */
export const OUTER_GROOVE = 31;
export const INNER_GROOVE = 13.6;
/** Off the platter: where the arm rests with no record playing. */
const REST_RADIUS = 41;

export const PIVOT = { x: 88, y: 13 };
/** Stylus tip relative to the pivot, with the arm at zero rotation. */
export const STYLUS = { x: -2.2, y: 57.7 };

const ARM_LENGTH = Math.hypot(STYLUS.x, STYLUS.y);
const TIP_OFFSET = Math.atan2(-STYLUS.x, STYLUS.y);
const SPINDLE_DISTANCE = Math.hypot(PIVOT.x - PLATTER_CENTRE.x, PIVOT.y - PLATTER_CENTRE.y);
const SPINDLE_BEARING = Math.atan2(PIVOT.x - PLATTER_CENTRE.x, PLATTER_CENTRE.y - PIVOT.y);
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** Arm rotation in degrees that puts the stylus this far from the spindle. */
export function armAngleForRadius(radius: number): number {
  const d = SPINDLE_DISTANCE;
  const cosine = (d * d + ARM_LENGTH * ARM_LENGTH - radius * radius) / (2 * d * ARM_LENGTH);
  return toDegrees(SPINDLE_BEARING - Math.acos(cosine) - TIP_OFFSET);
}

/** Progress 0 is the first groove at the outer edge, 1 is the run-out at the label. */
export function armAngleForProgress(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  return armAngleForRadius(OUTER_GROOVE - (OUTER_GROOVE - INNER_GROOVE) * p);
}

export const ARM_REST_ANGLE = armAngleForRadius(REST_RADIUS);

/** Stylus position for a given arm rotation. Used to check the drawing. */
export function stylusPosition(degrees: number): { x: number; y: number } {
  const a = (degrees * Math.PI) / 180;
  return {
    x: PIVOT.x + STYLUS.x * Math.cos(a) - STYLUS.y * Math.sin(a),
    y: PIVOT.y + STYLUS.x * Math.sin(a) + STYLUS.y * Math.cos(a),
  };
}
