/** Pure tempo mathematics, shared by the engine, UI and tests. */

export function pitchToRate(pitchPercentage: number): number {
  return 1 + pitchPercentage / 100;
}

export function effectiveBpm(originalBpm: number, playbackRate: number): number {
  return originalBpm * playbackRate;
}

/** Rate needed to bring originalBpm to targetBpm, as a pitch percentage. */
export function pitchForBpm(originalBpm: number, targetBpm: number): number {
  return (targetBpm / originalBpm - 1) * 100;
}

/** Speed set by the fader, the quartz switch and the RPM selector. */
export function targetSpeed(args: {
  pitchPercentage: number;
  quartz: boolean;
  selectedRpm: 33 | 45;
  nominalRpm: 33 | 45;
}): number {
  const toRpm = (r: 33 | 45) => (r === 33 ? 100 / 3 : 45);
  const rpmRatio = toRpm(args.selectedRpm) / toRpm(args.nominalRpm);
  return rpmRatio * pitchToRate(args.quartz ? 0 : args.pitchPercentage);
}
