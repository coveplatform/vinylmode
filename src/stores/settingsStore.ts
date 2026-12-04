import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Assist } from '../learning/lessons';
import type { RecordStyle } from '../types';

export type KeyAction =
  | 'startA' | 'startB'
  | 'nudgeBackA' | 'nudgeForwardA' | 'nudgeBackB' | 'nudgeForwardB'
  | 'pitchDownA' | 'pitchUpA' | 'pitchDownB' | 'pitchUpB'
  | 'holdA' | 'holdB'
  | 'help';

export const KEY_LABELS: Record<KeyAction, string> = {
  startA: 'Deck A start/stop',
  startB: 'Deck B start/stop',
  nudgeBackA: 'Nudge Deck A backward',
  nudgeForwardA: 'Nudge Deck A forward',
  nudgeBackB: 'Nudge Deck B backward',
  nudgeForwardB: 'Nudge Deck B forward',
  pitchDownA: 'Fine pitch Deck A slower',
  pitchUpA: 'Fine pitch Deck A faster',
  pitchDownB: 'Fine pitch Deck B slower',
  pitchUpB: 'Fine pitch Deck B faster',
  holdA: 'Hold Deck A record',
  holdB: 'Hold Deck B record',
  help: 'Show help',
};

export const DEFAULT_KEYS: Record<KeyAction, string> = {
  startA: 'a', startB: 'l',
  nudgeBackA: 'q', nudgeForwardA: 'w', nudgeBackB: 'o', nudgeForwardB: 'p',
  pitchDownA: 'z', pitchUpA: 'x', pitchDownB: 'n', pitchUpB: 'm',
  holdA: 's', holdB: 'k',
  help: '?',
};

type SettingsState = {
  assist: Assist;
  recordStyle: RecordStyle;
  keys: Record<KeyAction, string>;
  welcomed: boolean;
  torque: number;
  analyseSessions: boolean;
  showTips: boolean;
  addOnDismissed: boolean;
  setAssist: (patch: Partial<Assist>) => void;
  setRecordStyle: (style: RecordStyle) => void;
  setKey: (action: KeyAction, key: string) => void;
  resetKeys: () => void;
  setWelcomed: () => void;
  setTorque: (torque: number) => void;
  setAnalyseSessions: (on: boolean) => void;
  setShowTips: (on: boolean) => void;
  setAddOnDismissed: (on: boolean) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      // Vinyl-first defaults: no waveforms and no phase meter.
      assist: { bpm: true, pitch: true, phaseMeter: false, waveform: false, phrase: false, hints: true },
      recordStyle: 'standard',
      keys: DEFAULT_KEYS,
      welcomed: false,
      torque: 1.45,
      analyseSessions: false,
      showTips: true,
      addOnDismissed: false,
      setAssist: (patch) => set((s) => ({ assist: { ...s.assist, ...patch } })),
      setRecordStyle: (recordStyle) => set({ recordStyle }),
      setKey: (action, key) => set((s) => ({ keys: { ...s.keys, [action]: key } })),
      resetKeys: () => set({ keys: DEFAULT_KEYS }),
      setWelcomed: () => set({ welcomed: true }),
      setTorque: (torque) => set({ torque }),
      setAnalyseSessions: (analyseSessions) => set({ analyseSessions }),
      setShowTips: (showTips) => set({ showTips }),
      setAddOnDismissed: (addOnDismissed) => set({ addOnDismissed }),
    }),
    { name: 'vinyl-settings' },
  ),
);
