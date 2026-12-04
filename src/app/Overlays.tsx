import { useEffect, useState } from 'react';
import { getEngine } from '../audio/AudioEngine';
import { useAcademy } from '../stores/academyStore';
import { KEY_LABELS, useSettings } from '../stores/settingsStore';
import type { KeyAction } from '../stores/settingsStore';
import { ADDON_STORE_URL, bridgeInstalled } from '../library/bandcampBridge';
import { ACADEMY_VISIBLE, useUi } from '../stores/uiStore';

/** Phones and tablets cannot run browser add-ons, so they are never asked. */
const canRunAddOns = () => !matchMedia('(pointer: coarse)').matches && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const onThisComputer = () => location.hostname === 'localhost' || location.hostname === '127.0.0.1';

/** Browsers do not let a page install an add-on, so this offers the store page, or the developer steps on a local copy. */
export function AddOnPrompt() {
  const welcomed = useSettings((s) => s.welcomed);
  const dismissed = useSettings((s) => s.addOnDismissed);
  const setDismissed = useSettings((s) => s.setAddOnDismissed);
  const showToast = useUi((s) => s.showToast);
  const inTest = new URLSearchParams(location.search).has('e2e');
  if (bridgeInstalled() || inTest || !welcomed || dismissed || !canRunAddOns()) return null;

  const copy = () => void navigator.clipboard.writeText(__EXTENSION_DIR__).then(() => showToast('Folder path copied.'));
  const local = onThisComputer();

  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-label="Install the Bandcamp add-on" data-testid="add-on-prompt">
      <div className="welcome-card">
        <h1>One add-on, then Bandcamp records run on the decks.</h1>
        <p>The pitch fader sets the speed of Bandcamp's own player. The sound stays in Bandcamp's player; the add-on never copies it.</p>
        {ADDON_STORE_URL && !local ? (
          <div className="welcome-actions">
            <a className="ink-btn ink-solid welcome-btn" href={ADDON_STORE_URL} target="_blank" rel="noreferrer">Add to Chrome</a>
            <button type="button" className="ink-btn welcome-btn" data-testid="add-on-later" onClick={() => setDismissed(true)}>Not now</button>
          </div>
        ) : local ? (
          <>
            <ol className="add-on-steps">
              <li>Open <kbd>chrome://extensions</kbd> or <kbd>edge://extensions</kbd> in a new tab.</li>
              <li>Turn on Developer mode.</li>
              <li>Choose Load unpacked, then pick this folder: <button type="button" className="ink-btn ink-quiet" onClick={copy}>{__EXTENSION_DIR__}</button></li>
              <li>Come back here and reload.</li>
            </ol>
            <div className="welcome-actions">
              <button type="button" className="ink-btn ink-solid welcome-btn" onClick={() => location.reload()}>I've installed it</button>
              <button type="button" className="ink-btn welcome-btn" data-testid="add-on-later" onClick={() => setDismissed(true)}>Not now</button>
            </div>
          </>
        ) : (
          <>
            <p>The add-on is on its way to the Chrome Web Store. Until then, audio files you import play here without it.</p>
            <div className="welcome-actions">
              <button type="button" className="ink-btn ink-solid welcome-btn" data-testid="add-on-later" onClick={() => setDismissed(true)}>OK</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Welcome() {
  const welcomed = useSettings((s) => s.welcomed);
  const setWelcomed = useSettings((s) => s.setWelcomed);
  const open = useAcademy((s) => s.open);
  const setTourStep = useUi((s) => s.setTourStep);
  if (welcomed) return null;

  const startMixing = () => {
    setWelcomed();
    void getEngine().then((e) => e.resume());
  };

  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-label="Welcome" data-testid="welcome">
      <div className="welcome-card">
        <h1>Two turntables and your ears.</h1>
        <p>Learn to beatmatch vinyl by listening. No account, no sync button.</p>
        <div className="welcome-actions">
          <button type="button" className="ink-btn ink-solid welcome-btn" data-testid="welcome-mix" onClick={startMixing}>Start mixing</button>
          {ACADEMY_VISIBLE && <button type="button" className="ink-btn welcome-btn" data-testid="welcome-learn" onClick={() => { setWelcomed(); open('beat'); }}>Learn to beatmatch</button>}
        </div>
        <button type="button" className="tour-link" data-testid="welcome-tour" onClick={() => { startMixing(); setTourStep(0); }}>Show me around the equipment first</button>
      </div>
    </div>
  );
}

const TOUR: Array<{ target: string; title: string; text: string }> = [
  { target: 'platter-A', title: 'The record', text: 'Drag it clockwise to push the record ahead, anticlockwise to pull it back.' },
  { target: 'start-A', title: 'Start/stop', text: 'Runs the motor. Like real hardware, the platter takes a moment to reach speed.' },
  { target: 'pitch-A', title: 'Pitch fader', text: 'Sets the speed of the record. Towards you is faster. Key changes with speed, as on vinyl.' },
  { target: 'nudge-A', title: 'Nudge', text: 'Hold to push the record ahead or pull it back without moving the pitch.' },
  { target: 'crate', title: 'Your crate', text: 'Drag a sleeve onto a deck, or import your own music.' },
];

export function Tour() {
  const step = useUi((s) => s.tourStep);
  const setTourStep = useUi((s) => s.setTourStep);
  const [box, setBox] = useState<DOMRect | null>(null);
  const current = step === null ? null : TOUR[step];

  useEffect(() => {
    if (!current) return;
    const el = document.querySelector(`[data-tour="${current.target}"]`);
    el?.scrollIntoView({ block: 'nearest' });
    el?.classList.add('tour-lit');
    setBox(el?.getBoundingClientRect() ?? null);
    return () => el?.classList.remove('tour-lit');
  }, [current]);

  if (!current || step === null) return null;
  const last = step === TOUR.length - 1;
  const top = box ? Math.min(window.innerHeight - 190, box.bottom + 12) : 80;
  const left = box ? Math.max(16, Math.min(window.innerWidth - 340, box.left)) : 16;
  return (
    <div className="tour-card" style={{ top, left }} role="dialog" aria-label="Equipment tour" data-testid="tour">
      <h3>{current.title}</h3>
      <p>{current.text}</p>
      <div className="tour-actions">
        <button type="button" className="ink-btn ink-quiet" onClick={() => setTourStep(null)}>Close</button>
        <button type="button" className="ink-btn ink-solid" data-testid="tour-next" onClick={() => setTourStep(last ? null : step + 1)}>{last ? 'Done' : 'Next'}</button>
      </div>
    </div>
  );
}

export function Help() {
  const open = useUi((s) => s.helpOpen);
  const setOpen = useUi((s) => s.setHelpOpen);
  const keys = useSettings((s) => s.keys);
  if (!open) return null;
  return (
    <div className="modal-back" role="presentation" onClick={() => setOpen(false)}>
      <div className="modal howto" role="dialog" aria-modal="true" aria-label="How to play" data-testid="help" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>How to play</h2>
          <button type="button" className="ink-btn ink-quiet" onClick={() => setOpen(false)}>Close</button>
        </header>
        <p className="howto-lead">Get two records playing at the same speed with their kicks landing together. There is no sync button: you do it by ear.</p>
        <ol className="howto-steps">
          <li><strong>Load two records.</strong> Drag one from the row at the bottom onto each deck.</li>
          <li><strong>Start the first.</strong> Press play on deck A and listen to its kick.</li>
          <li><strong>Find its tempo.</strong> Press tap along with the kick. The BPM shows from the second tap.</li>
          <li><strong>Bring in the second.</strong> Start deck B, tap it too, and move its pitch fader until both BPMs match. Down is faster.</li>
          <li><strong>Line up the beats.</strong> If the kicks flam, hold push or pull, or drag the record round, until they land as one.</li>
          <li><strong>Check each one.</strong> Solo lets you hear one deck alone without stopping the other.</li>
        </ol>
        <p className="panel-note">Cue jumps a record back to its start. A record bought on Bandcamp and imported plays here directly; one played from Bandcamp needs the Vinyl add-on.</p>
        <details className="howto-keys">
          <summary>Keyboard</summary>
          <table className="key-table">
            <tbody>
              {(Object.keys(keys) as KeyAction[]).map((a) => (
                <tr key={a}><th scope="row">{KEY_LABELS[a]}</th><td><kbd>{keys[a].toUpperCase()}</kbd></td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
    </div>
  );
}

/** Names the control under the pointer or focus, without getting in the way. */
export function ContextTip() {
  const [tip, setTip] = useState('');
  const enabled = useSettings((s) => s.showTips);
  useEffect(() => {
    const read = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]');
      setTip(el?.getAttribute('data-tip') ?? '');
    };
    document.addEventListener('mouseover', read);
    document.addEventListener('focusin', read);
    return () => {
      document.removeEventListener('mouseover', read);
      document.removeEventListener('focusin', read);
    };
  }, []);
  if (!enabled) return null;
  return <div className="context-tip" data-testid="context-tip" aria-hidden={!tip}>{tip}</div>;
}

export function Toast() {
  const toast = useUi((s) => s.toast);
  const clear = useUi((s) => s.clearToast);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clear, toast.tone === 'error' ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [toast, clear]);
  if (!toast) return null;
  return <div className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'} data-testid="toast">{toast.text}</div>;
}
