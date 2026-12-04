import { ADVANCED, LESSONS, PRACTICE } from '../learning/lessons';
import type { ChallengeTier, Lesson } from '../learning/lessons';
import { useAcademy } from '../stores/academyStore';
import { useSettings } from '../stores/settingsStore';
import { useUi } from '../stores/uiStore';

function LessonRow({ lesson, recommended }: { lesson: Lesson; recommended: boolean }) {
  const progress = useAcademy((s) => s.progress[lesson.id]);
  const open = useAcademy((s) => s.open);
  return (
    <li className={`lesson-row ${recommended ? 'lesson-next' : ''}`}>
      <button type="button" data-testid={`lesson-${lesson.id}`} onClick={() => open(lesson.id)}>
        {lesson.number && <span className="lesson-num">{lesson.number}</span>}
        <span className="lesson-name">
          <strong>{lesson.title}</strong>
          <span>{lesson.description}</span>
        </span>
        <span className="lesson-state">
          {progress?.passed ? `${progress.assisted ? 'Passed, assisted' : 'Passed'} (${progress.bestScore})` : recommended ? 'Next up' : ''}
        </span>
      </button>
    </li>
  );
}

const TIERS: Array<{ id: ChallengeTier; name: string; note: string }> = [
  { id: 'beginner', name: 'Steady pair', note: 'Clear kicks and close tempos' },
  { id: 'intermediate', name: 'Wider gap', note: 'Busier rhythms, more pitch to find' },
  { id: 'difficult', name: 'Awkward pair', note: 'Breaks, sparse records, tighter tolerance' },
];

export function AcademyView() {
  const progress = useAcademy((s) => s.progress);
  const open = useAcademy((s) => s.open);
  const welcomed = useSettings((s) => s.welcomed);
  const setTourStep = useUi((s) => s.setTourStep);
  const setView = useUi((s) => s.setView);
  const next = LESSONS.find((l) => !progress[l.id]?.passed);
  const passed = LESSONS.filter((l) => progress[l.id]?.passed).length;

  return (
    <main className="academy page" data-testid="academy">
      <header className="page-head">
        <div>
          <h1>Academy</h1>
          <p>Every lesson runs on the real decks. {passed === 0 ? 'Start at the top.' : `${passed} of ${LESSONS.length} lessons passed.`}</p>
        </div>
        {welcomed && (
          <button type="button" className="ink-btn ink-quiet" onClick={() => { setView('freestyle'); setTourStep(0); }}>Tour the equipment</button>
        )}
      </header>

      <div className="academy-grid">
        <section aria-label="Core lessons">
          <h2>Core lessons</h2>
          <ol className="lesson-list">
            {LESSONS.map((l) => <LessonRow key={l.id} lesson={l} recommended={l.id === next?.id} />)}
          </ol>
        </section>
        <div>
          <section aria-label="Guided practice">
            <h2>Guided practice</h2>
            <p className="section-note">Pick one skill. The records are chosen for you and hints are on.</p>
            <ul className="lesson-list">{PRACTICE.map((l) => <LessonRow key={l.id} lesson={l} recommended={false} />)}</ul>
          </section>
          <section aria-label="Challenges">
            <h2>Challenges</h2>
            <p className="section-note">Unfamiliar records with BPM and meters off. Scores become personal bests when you use no hints.</p>
            <ul className="lesson-list">
              {TIERS.map((t) => {
                const p = progress[`challenge-${t.id}`];
                return (
                  <li key={t.id} className="lesson-row">
                    <button type="button" data-testid={`challenge-${t.id}`} onClick={() => open(`challenge-${t.id}`)}>
                      <span className="lesson-name"><strong>{t.name}</strong><span>{t.note}</span></span>
                      <span className="lesson-state">{p?.bestUnassisted ? `Best ${p.bestUnassisted}` : ''}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          <section aria-label="Advanced exercises">
            <h2>Advanced exercises</h2>
            <ul className="lesson-list">{ADVANCED.map((l) => <LessonRow key={l.id} lesson={l} recommended={false} />)}</ul>
          </section>
        </div>
      </div>
    </main>
  );
}
