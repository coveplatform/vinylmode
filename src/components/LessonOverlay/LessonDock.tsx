import { useEffect, useRef, useState } from 'react';
import { useAcademy } from '../../stores/academyStore';
import { useUi } from '../../stores/uiStore';
import { LESSONS } from '../../learning/lessons';
import { HintPanel } from '../HintPanel/HintPanel';

function Meter({ value, label }: { value: number; label: string }) {
  return (
    <div className="dim-row">
      <span>{label}</span>
      <span className="dim-bar"><span style={{ width: `${value}%` }} /></span>
      <span className="dim-num">{value}</span>
    </div>
  );
}

function Result() {
  const lesson = useAcademy((s) => s.lesson);
  const result = useAcademy((s) => s.result);
  const open = useAcademy((s) => s.open);
  const start = useAcademy((s) => s.start);
  const leave = useAcademy((s) => s.leave);
  const setView = useUi((s) => s.setView);
  if (!result || !lesson) return null;
  const next = lesson.number ? LESSONS[lesson.number] : undefined;
  return (
    <div className="lesson-result" data-testid="lesson-result">
      <div className="result-head">
        <h2>{result.passed ? 'Passed' : 'Not yet'}</h2>
        <span className="result-score" data-testid="lesson-score">{result.score}</span>
        {result.passed && result.assisted && <span className="assisted-tag">Assisted</span>}
      </div>
      <div className="result-body">
        <div>
          {result.stages.flatMap((s) => s.feedback).map((line) => <p key={line}>{line}</p>)}
        </div>
        <div>
          {result.stages.flatMap((s, i) => (s.dimensions ?? []).map((d) => <Meter key={`${i}-${d.label}`} label={d.label} value={d.value} />))}
        </div>
      </div>
      <div className="lesson-actions">
        <button type="button" className="ink-btn" data-testid="lesson-retry" onClick={() => void start()}>Try again</button>
        {result.passed && next && (
          <button type="button" className="ink-btn ink-solid" data-testid="lesson-next" onClick={() => open(next.id)}>Next: {next.title}</button>
        )}
        <button type="button" className="ink-btn ink-quiet" onClick={() => { leave(); setView('academy'); }}>Back to Academy</button>
        <button type="button" className="ink-btn ink-quiet" onClick={leave}>Keep the decks and mix freely</button>
      </div>
    </div>
  );
}

/** Lesson instructions live beside the hardware, in place of the crate. */
export function LessonDock() {
  const lesson = useAcademy((s) => s.lesson);
  const phase = useAcademy((s) => s.phase);
  const view = useAcademy((s) => s.view);
  const stage = useAcademy((s) => s.stage);
  const start = useAcademy((s) => s.start);
  const leave = useAcademy((s) => s.leave);
  const tap = useAcademy((s) => s.tap);
  const answer = useAcademy((s) => s.answer);
  const release = useAcademy((s) => s.release);
  const setView = useUi((s) => s.setView);
  const [pulse, setPulse] = useState(0);
  const pad = useRef<HTMLButtonElement>(null);

  // Light up the real control that the exercise is about.
  const highlight = view?.highlight?.join(' ') ?? '';
  useEffect(() => {
    const lit: Element[] = [];
    if (phase === 'running') {
      for (const key of highlight.split(' ').filter(Boolean)) {
        const el = document.querySelector(`[data-tour="${key}"]`);
        if (el) {
          el.classList.add('tour-lit');
          lit.push(el);
        }
      }
    }
    return () => lit.forEach((el) => el.classList.remove('tour-lit'));
  }, [highlight, phase]);

  if (!lesson) return null;
  const stageLabel = stage.count > 1 ? `Part ${stage.index + 1} of ${stage.count}: ` : '';

  return (
    <section className="lesson-dock" aria-label="Lesson" data-testid="lesson-dock">
      <header className="lesson-head">
        <h2>{lesson.number ? `${lesson.number}. ` : ''}{lesson.title}</h2>
        <button type="button" className="ink-btn ink-quiet" data-testid="lesson-leave" onClick={() => { leave(); setView('academy'); }}>Leave lesson</button>
      </header>

      {phase === 'brief' && (
        <div className="lesson-brief">
          <div>
            {lesson.explanation.map((line) => <p key={line}>{line}</p>)}
          </div>
          <div className="lesson-goal">
            <h3>Your goal</h3>
            <ul>{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
            <button type="button" className="ink-btn ink-solid" data-testid="lesson-start" onClick={() => void start()}>Start exercise</button>
          </div>
        </div>
      )}

      {phase === 'preparing' && <p className="lesson-wait" role="status">Putting the records on the decks.</p>}

      {phase === 'running' && view && (
        <div className="lesson-run">
          <div className="lesson-main">
            <p className="lesson-instruction" aria-live="polite" data-testid="lesson-instruction">{stageLabel}{view.instruction}</p>
            <div className="lesson-progress" role="progressbar" aria-label="Exercise progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(view.progress * 100)}>
              <span style={{ width: `${view.progress * 100}%` }} />
            </div>
            {view.status && <p className="lesson-status" data-testid="lesson-status">{view.status}</p>}
            {view.proximity !== undefined && (
              <div className="proximity" data-testid="proximity"><span>Far</span><div><i style={{ width: `${view.proximity * 100}%` }} /></div><span>Close</span></div>
            )}
          </div>
          <div className="lesson-side">
            {view.tapPad && (
              <button
                ref={pad}
                type="button"
                className={`tap-pad ${pulse % 2 ? 'tap-a' : 'tap-b'}`}
                data-testid="tap-pad"
                onPointerDown={(e) => {
                  e.preventDefault();
                  tap();
                  setPulse((p) => p + 1);
                }}
              >
                Tap, or press space
              </button>
            )}
            {view.releasePad && (
              <button type="button" className="tap-pad" data-testid="release-pad" onPointerDown={(e) => { e.preventDefault(); release(); }}>
                Let go, or press space
              </button>
            )}
            {view.answers && (
              <div className="answers">
                {view.answers.map((a) => (
                  <button key={a.id} type="button" className="ink-btn ink-solid" data-testid={`answer-${a.id}`} onClick={() => answer(a.id)}>{a.label}</button>
                ))}
              </div>
            )}
            <HintPanel />
          </div>
        </div>
      )}

      {phase === 'result' && <Result />}
    </section>
  );
}
