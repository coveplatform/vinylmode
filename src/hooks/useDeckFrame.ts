import { useEffect, useRef } from 'react';
import { engineNow } from '../audio/AudioEngine';
import { pitchToRate } from '../audio/mixMath';
import { ARM_REST_ANGLE, PIVOT, armAngleForProgress } from '../components/Turntable/tonearmGeometry';
import { useDecks } from '../stores/deckStore';
import type { DeckId } from '../types';

export type DeckFrameRefs = {
  platter: HTMLElement | null;
  record: HTMLElement | null;
  arm: SVGGElement | null;
  strobe: Array<SVGCircleElement | null>;
  strobeLamp: HTMLElement | null;
  elapsed: HTMLElement | null;
  remaining: HTMLElement | null;
  bpm: HTMLElement | null;
  needle: HTMLElement | null;
  phrase: HTMLElement | null;
  /** Jog wheel: the marker follows the record, the wheel follows the hand. */
  jogMarker: HTMLElement | null;
  jogWheel: HTMLElement | null;
  /** Degrees the hand has turned the jog wheel in total. */
  jogHand: number;
};

/** Row pitch values for the strobe, top to bottom of the platter edge. */
export const STROBE_ROWS = [0.066, 0.033, 0, -0.033];

const format = (s: number) => {
  const whole = Math.max(0, Math.floor(s));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/**
 * Drives every moving part straight from the audio engine, outside React, so
 * the picture follows the audio clock and rendering cannot touch timing.
 */
export function useDeckFrame(id: DeckId) {
  const refs = useRef<DeckFrameRefs>({
    platter: null, record: null, arm: null, strobe: [], strobeLamp: null,
    elapsed: null, remaining: null, bpm: null, needle: null, phrase: null,
    jogMarker: null, jogWheel: null, jogHand: 0,
  });

  useEffect(() => {
    let raf = 0;
    let lastElapsed = '';
    let lastRemaining = '';
    let armShown = ARM_REST_ANGLE;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const engine = engineNow();
      if (!engine) return;
      const r = refs.current;
      const t = engine.decks[id].transport();
      if (r.platter) r.platter.style.transform = `rotate(${(t.platterRevolutions % 1) * 360}deg)`;
      if (r.jogMarker) r.jogMarker.style.transform = `rotate(${((t.recordRevolutions % 1) * 360 + r.jogHand).toFixed(2)}deg)`;
      if (r.jogWheel) r.jogWheel.style.transform = `rotate(${r.jogHand.toFixed(2)}deg)`;
      if (r.record) r.record.style.transform = `rotate(${(t.recordRevolutions % 1) * 360}deg)`;

      // A strobe row stands still when the platter matches that row's speed.
      const lit = t.platterSpeed > 0.05;
      const clock = engine.ctx.currentTime * (100 / 3 / 60);
      r.strobe.forEach((row, i) => {
        if (!row) return;
        const residual = lit ? t.platterRevolutions - clock * (1 + STROBE_ROWS[i]) : 0;
        row.style.transform = `rotate(${(residual % 0.25) * 360}deg)`;
      });
      r.strobeLamp?.toggleAttribute('data-lit', t.motorOn);

      const deck = useDecks.getState()[id];
      const duration = t.duration || 1;
      const progress = Math.max(0, Math.min(1, t.position / duration));
      const armAngle = !deck.track || !deck.needleDown ? ARM_REST_ANGLE : armAngleForProgress(progress);
      // The arm is carried across, not teleported, when it lifts or drops.
      armShown += (armAngle - armShown) * 0.22;
      r.arm?.setAttribute('transform', `rotate(${armShown.toFixed(2)} ${PIVOT.x} ${PIVOT.y})`);
      if (r.needle) r.needle.style.left = `${progress * 100}%`;

      // A stopped deck shows what the fader is set to, not zero.
      const speed = t.platterSpeed > 0.02 ? t.platterSpeed : pitchToRate(deck.quartz ? 0 : deck.pitch);
      // Only a tapped tempo is shown: the BPM stays hidden until you tap it in.
      const bpmValue = deck.tappedBpm ? (deck.tappedBpm * speed).toFixed(2) : '';
      // Compare with what is on screen, so a readout that has just been shown fills in at once.
      if (r.bpm && r.bpm.textContent !== (bpmValue || '---')) r.bpm.textContent = bpmValue || '---';
      const elapsed = format(t.position);
      const remaining = `-${format(t.duration - t.position)}`;
      if (elapsed !== lastElapsed && r.elapsed) r.elapsed.textContent = elapsed;
      if (remaining !== lastRemaining && r.remaining) r.remaining.textContent = remaining;
      lastElapsed = elapsed;
      lastRemaining = remaining;

      const beats = deck.track?.beatPositionsSeconds;
      if (r.phrase && beats && beats.length > 1) {
        const period = beats[1] - beats[0];
        const beat = Math.max(0, Math.floor((t.position - beats[0]) / period));
        const phraseBars = deck.track?.phraseBars ?? 8;
        r.phrase.textContent = `${(Math.floor(beat / 4) % phraseBars) + 1}.${(beat % 4) + 1}`;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [id]);

  return refs;
}
