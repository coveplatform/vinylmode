import { useEffect, useRef } from 'react';
import { engineNow } from '../../audio/AudioEngine';
import { phaseOffsetMs, tempoDifference } from '../../learning/BeatmatchEvaluator';
import { observeDeck } from '../../stores/academyStore';

/** Beat-phase aid. Only shown when assistance allows it. */
export function PhaseMeter() {
  const marker = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = engineNow()?.ctx.currentTime;
      const a = observeDeck('A', now);
      const b = observeDeck('B', now);
      if (!a || !b || !marker.current || !text.current) return;
      const ms = phaseOffsetMs(a, b);
      const tempo = tempoDifference(a, b);
      marker.current.style.left = `${50 + Math.max(-1, Math.min(1, ms / 200)) * 50}%`;
      const side = Math.abs(ms) < 25 ? 'Together' : ms > 0 ? `B ahead ${ms.toFixed(0)} ms` : `B behind ${(-ms).toFixed(0)} ms`;
      const drift = Math.abs(tempo) < 0.08 ? 'steady' : tempo > 0 ? 'B pulling ahead' : 'B falling back';
      text.current.textContent = `${side}, ${drift}`;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="phase-meter" data-testid="phase-meter" data-tip="Beat phase: the marker sits at centre when the kicks land together. If it keeps moving, the speed is off.">
      <div className="phase-scale"><span ref={marker} className="phase-marker" /></div>
      <span className="phase-text" ref={text}>Load two records</span>
    </div>
  );
}
