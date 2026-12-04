import { useEffect, useRef, useState } from 'react';
import { engineNow } from '../audio/AudioEngine';
import { BeatmatchEvaluator, describeMatch } from '../learning/BeatmatchEvaluator';
import { observeDeck } from '../stores/academyStore';

/** After-the-fact view of a freestyle session. It watches and does nothing else. */
export function SessionAnalysis() {
  const evaluator = useRef(new BeatmatchEvaluator());
  const [, setTick] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      const engine = engineNow();
      const now = engine?.ctx.currentTime;
      const a = observeDeck('A', now);
      const b = observeDeck('B', now);
      if (engine && a && b && a.rate > 0.1 && b.rate > 0.1) evaluator.current.observe(a, b, now ?? 0);
    }, 40);
    const paint = setInterval(() => setTick((t) => t + 1), 2000);
    return () => {
      clearInterval(timer);
      clearInterval(paint);
    };
  }, []);

  const e = evaluator.current;
  const metrics = e.metrics();
  const history = e.history.slice(-240);
  const w = 480;
  const h = 64;
  const line = history.map((p, i) => `${(i / Math.max(1, history.length - 1)) * w},${h / 2 - Math.max(-1, Math.min(1, p.phaseMs / 150)) * (h / 2)}`).join(' ');

  return (
    <section className="session" aria-label="Session analysis" data-testid="session">
      <button type="button" className="ink-btn ink-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide session analysis' : `Session analysis: ${metrics.beatsObserved} beats watched`}
      </button>
      {open && (
        <div className="session-body">
          <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="How far the kicks sat apart during your session">
            <line x1="0" y1={h / 2} x2={w} y2={h / 2} stroke="currentColor" opacity="0.3" />
            {history.length > 1 && <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.5" />}
          </svg>
          <div>
            {describeMatch(metrics, e.scores()).map((l) => <p key={l}>{l}</p>)}
          </div>
        </div>
      )}
    </section>
  );
}
