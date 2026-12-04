import { useAcademy } from '../../stores/academyStore';
import { useSettings } from '../../stores/settingsStore';

export function HintPanel() {
  const lesson = useAcademy((s) => s.lesson);
  const hint = useAcademy((s) => s.hint);
  const hintsUsed = useAcademy((s) => s.hintsUsed);
  const offerHelp = useAcademy((s) => s.offerHelp);
  const requestHint = useAcademy((s) => s.requestHint);
  const personalHints = useSettings((s) => s.assist.hints);
  if (!lesson?.allowHints) return null;
  if (lesson.group === 'practice' && !personalHints) return null;
  const cap = lesson.id.startsWith('challenge-') ? 2 : 4;
  const atCap = (hint?.level ?? 0) >= cap;
  return (
    <div className="hint-panel" data-testid="hint-panel">
      {hint && (
        <div className="hint-text" aria-live="polite" data-testid="hint-text">
          <p>{hint.text}</p>
          {hint.detail && (
            <dl className="hint-detail">
              <dt>Reference</dt><dd>{hint.detail.referenceBpm.toFixed(2)} BPM</dd>
              <dt>Incoming</dt><dd>{hint.detail.incomingBpm.toFixed(2)} BPM</dd>
              <dt>Difference</dt><dd>{hint.detail.tempoDiff > 0 ? '+' : ''}{hint.detail.tempoDiff.toFixed(2)} BPM</dd>
              <dt>Beat phase</dt><dd>{hint.detail.phaseMs.toFixed(0)} ms</dd>
              <dt>Fix</dt><dd>{hint.detail.fix}</dd>
            </dl>
          )}
        </div>
      )}
      <button type="button" className={`ink-btn ${offerHelp ? 'hint-offer' : 'ink-quiet'}`} disabled={atCap} data-testid="hint-button" onClick={requestHint}>
        {offerHelp ? 'Stuck? Get a hint' : hintsUsed === 0 ? 'Get a hint' : atCap ? 'No more hints' : 'More help'}
      </button>
    </div>
  );
}
