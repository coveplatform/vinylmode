import { useEffect, useState } from 'react';
import { getEngine } from '../audio/AudioEngine';
import { listenForReleases } from '../library/bandcampBridge';
import { SettingsPanel } from '../components/AudioSettings/SettingsPanel';
import { useKeyboard } from '../hooks/useKeyboard';
import { useAcademy } from '../stores/academyStore';
import { useLibrary } from '../stores/libraryStore';
import { useSettings } from '../stores/settingsStore';
import { ACADEMY_VISIBLE, useUi } from '../stores/uiStore';
import type { View } from '../stores/uiStore';
import { AcademyView } from './AcademyView';
import { Booth } from './Booth';
import { CrateView } from './CrateView';
import { AddOnPrompt, ContextTip, Help, Toast, Tour, Welcome } from './Overlays';
import { ShopView } from './ShopView';

const NAV: Array<{ id: View; label: string }> = [
  { id: 'freestyle', label: 'Freestyle' },
  ...(ACADEMY_VISIBLE ? [{ id: 'academy' as const, label: 'Academy' }] : []),
];

export function App() {
  const view = useUi((s) => s.view);
  const setView = useUi((s) => s.setView);
  const setHelpOpen = useUi((s) => s.setHelpOpen);
  const importFiles = useLibrary((s) => s.importFiles);
  const hydrate = useLibrary((s) => s.hydrate);
  const lesson = useAcademy((s) => s.lesson);
  const [fileOver, setFileOver] = useState(false);
  useKeyboard();

  // Where the browser allows it (an installed web app, or full screen), hold the phone in portrait.
  useEffect(() => {
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    void orientation?.lock?.('portrait').catch(() => undefined);
  }, []);

  useEffect(() => {
    let stopListening = () => {};
    let live = true;
    void hydrate().then(() => {
      if (live) stopListening = listenForReleases((r) => void useLibrary.getState().addRelease(r));
    });
    void getEngine().then((e) => {
      const torque = useSettings.getState().torque;
      e.decks.A.configure({ torque });
      e.decks.B.configure({ torque });
    }).catch(() => useUi.getState().showToast('This browser cannot run the audio engine. Use a recent Chrome, Edge, Firefox or Safari.', 'error'));
    const wake = () => void getEngine().then((e) => e.resume()).catch(() => undefined);
    window.addEventListener('pointerdown', wake);
    return () => {
      live = false;
      stopListening();
      window.removeEventListener('pointerdown', wake);
    };
  }, [hydrate]);

  return (
    <div
      className={`app ${view === 'freestyle' && !lesson ? 'app-fit' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setFileOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setFileOver(false);
      }}
      onDrop={(e) => {
        setFileOver(false);
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          void importFiles([...e.dataTransfer.files]);
        }
      }}
    >
      <header className="topbar">
        <span className="brand">VINYL</span>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <button key={n.id} type="button" aria-current={view === n.id ? 'page' : undefined} data-testid={`nav-${n.id}`} onClick={() => setView(n.id)}>
              {n.label}{n.id === 'freestyle' && lesson ? ' (lesson open)' : ''}
            </button>
          ))}
        </nav>
        <div className="topbar-tools">
          <button type="button" className="howto-btn" data-testid="open-help" aria-label="How to play" onClick={() => setHelpOpen(true)}>
            <span className="howto-i" aria-hidden="true">i</span>
            how to play
          </button>
        </div>
      </header>

      <div className="rotate-note" role="alert">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="2.5" width="10" height="19" rx="2" />
          <path d="M11 18.5h2" />
        </svg>
        <p>Turn your phone upright. The decks are made for portrait.</p>
      </div>

      {view === 'freestyle' && <Booth />}
      {view === 'academy' && <AcademyView />}
      {view === 'shop' && <ShopView />}
      {view === 'crate' && <CrateView />}

      <ContextTip />
      <SettingsPanel />
      <Help />
      <Tour />
      <Welcome />
      <AddOnPrompt />
      <Toast />
      {fileOver && <div className="file-over" aria-hidden="true">Drop to add to your crate</div>}
    </div>
  );
}
