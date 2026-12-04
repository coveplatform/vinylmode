import { useEffect, useState } from 'react';
import { engineNow } from '../../audio/AudioEngine';
import { bridgeInstalled } from '../../library/bandcampBridge';
import type { Assist } from '../../learning/lessons';
import { DEFAULT_KEYS, KEY_LABELS, useSettings } from '../../stores/settingsStore';
import type { KeyAction } from '../../stores/settingsStore';
import { useUi } from '../../stores/uiStore';

const ASSISTS: Array<{ key: keyof Assist; label: string }> = [
  { key: 'bpm', label: 'BPM display' },
  { key: 'pitch', label: 'Pitch percentage' },
  { key: 'phaseMeter', label: 'Beat-phase meter' },
  { key: 'waveform', label: 'Waveform' },
  { key: 'phrase', label: 'Phrase position' },
  { key: 'hints', label: 'Directional hints in guided practice' },
];

export function SettingsPanel() {
  const open = useUi((s) => s.settingsOpen);
  const setOpen = useUi((s) => s.setSettingsOpen);
  const s = useSettings();
  const [capturing, setCapturing] = useState<KeyAction | null>(null);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key !== 'Escape') useSettings.getState().setKey(capturing, e.key.toLowerCase());
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing]);

  if (!open) return null;
  return (
    <div className="modal-back" role="presentation" onClick={() => setOpen(false)}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Settings" data-testid="settings" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>Settings</h2>
          <button type="button" className="ink-btn ink-quiet" onClick={() => setOpen(false)}>Close</button>
        </header>

        <h3>Bandcamp add-on</h3>
        <p className="panel-note">{bridgeInstalled() ? 'Installed. Bandcamp releases can load onto the decks.' : 'Not installed. It lets the pitch fader set the speed of Bandcamp\'s player.'}</p>
        {!bridgeInstalled() && <button type="button" className="ink-btn" onClick={() => { s.setAddOnDismissed(false); useUi.getState().setSettingsOpen(false); }}>Show install steps</button>}

        <h3>Visual assistance</h3>
        <p className="panel-note">Lessons set their own assistance while they run. The fewer aids you use, the sooner your ears take over.</p>
        <div className="toggle-grid">
          {ASSISTS.map((a) => (
            <label key={a.key}>
              <input type="checkbox" checked={s.assist[a.key]} data-testid={`assist-${a.key}`} onChange={(e) => s.setAssist({ [a.key]: e.target.checked })} />
              {a.label}
            </label>
          ))}
          <label>
            <input type="checkbox" checked={s.showTips} data-testid="assist-tips" onChange={(e) => s.setShowTips(e.target.checked)} />
            Control tips
          </label>
        </div>

        <h3>Decks</h3>
        <div className="device-rows">
          <label>Motor torque
            <input
              type="range" min={0.6} max={5} step={0.05} value={s.torque}
              onChange={(e) => {
                const torque = Number(e.target.value);
                s.setTorque(torque);
                engineNow()?.decks.A.configure({ torque });
                engineNow()?.decks.B.configure({ torque });
              }}
            />
          </label>
          <label>
            <input type="checkbox" checked={s.analyseSessions} data-testid="assist-session" onChange={(e) => s.setAnalyseSessions(e.target.checked)} />
            Analyse my freestyle beatmatching
          </label>
        </div>

        <h3>Keyboard</h3>
        <table className="key-table">
          <tbody>
            {(Object.keys(DEFAULT_KEYS) as KeyAction[]).map((action) => (
              <tr key={action}>
                <th scope="row">{KEY_LABELS[action]}</th>
                <td>
                  <button type="button" className="ink-btn ink-quiet key-btn" onClick={() => setCapturing(action)}>
                    {capturing === action ? 'Press a key' : s.keys[action].toUpperCase()}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="ink-btn ink-quiet" onClick={s.resetKeys}>Reset keys</button>
      </div>
    </div>
  );
}
