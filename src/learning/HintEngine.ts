import type { MatchSample } from './BeatmatchEvaluator';

export type HintLevel = 0 | 1 | 2 | 3 | 4;

export type Hint = {
  level: HintLevel;
  text: string;
  /** Level 4 only: the numbers behind the explanation. */
  detail?: { referenceBpm: number; incomingBpm: number; tempoDiff: number; phaseMs: number; fix: string };
};

/**
 * Deterministic progressive hints. A hint names the fault that is actually
 * present: pure phase errors never send the learner to the pitch fader.
 */
export function hintFor(level: HintLevel, sample: MatchSample): Hint | null {
  if (level === 0) return null;
  const faster = sample.tempoDiff > 0;
  const ahead = sample.phaseMs > 0;

  if (sample.kind === 'matched') {
    return { level, text: 'You are matched. Keep listening and stay ready for a small drift.' };
  }

  if (level === 1) {
    return {
      level,
      text:
        sample.kind === 'tempo'
          ? 'One record is gradually drifting away from the other. Listen closely to the kick drums.'
          : 'The records seem steady against each other, but the kicks are not landing together.',
    };
  }

  if (level === 2) {
    if (sample.kind === 'tempo') {
      return {
        level,
        text: faster
          ? 'Your incoming record is pulling ahead of the reference. Try slowing it slightly.'
          : 'Your incoming record is falling behind the reference. Try speeding it up slightly.',
      };
    }
    return {
      level,
      text: ahead
        ? 'The incoming kick lands just before the reference. Hold it back with a gentle touch.'
        : 'The incoming kick lands just after the reference. Push it forward with a gentle touch.',
    };
  }

  if (level === 3) {
    if (sample.kind === 'tempo') {
      const close = Math.abs(sample.tempoDiff) < 0.8;
      return {
        level,
        text: `${close ? 'Your tempos are close, but the incoming record is still slightly' : 'The incoming record is clearly'} ${faster ? 'faster' : 'slower'}. Move the pitch fader ${faster ? 'towards minus' : 'towards plus'}${close ? ' by a hair' : ''}.`,
      };
    }
    return {
      level,
      text: `The speed is close. Correct the beat alignment with a gentle nudge ${ahead ? 'backward' : 'forward'}, and leave the pitch fader alone.`,
    };
  }

  const fix =
    sample.kind === 'tempo'
      ? `Move the pitch fader ${faster ? 'down' : 'up'} by about ${Math.abs((sample.tempoDiff / sample.referenceBpm) * 100).toFixed(2)}%.`
      : `Nudge the incoming record ${ahead ? 'backward' : 'forward'} by about ${Math.abs(sample.phaseMs).toFixed(0)} ms.`;
  return {
    level,
    text: sample.kind === 'tempo' ? 'This is a tempo mismatch.' : 'This is a phase mismatch.',
    detail: {
      referenceBpm: sample.referenceBpm,
      incomingBpm: sample.incomingBpm,
      tempoDiff: sample.tempoDiff,
      phaseMs: sample.phaseMs,
      fix,
    },
  };
}
