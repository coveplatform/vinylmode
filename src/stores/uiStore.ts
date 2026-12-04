import { create } from 'zustand';

export type View = 'freestyle' | 'academy' | 'shop' | 'crate';

/** The Academy is hidden for now. Browser tests still reach it. */
export const ACADEMY_VISIBLE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('e2e');

type UiState = {
  view: View;
  toast: { id: number; text: string; tone: 'info' | 'error' } | null;
  settingsOpen: boolean;
  helpOpen: boolean;
  tourStep: number | null;
  setView: (view: View) => void;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  clearToast: () => void;
  setSettingsOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setTourStep: (step: number | null) => void;
};

let toastId = 0;

export const useUi = create<UiState>((set) => ({
  view: 'freestyle',
  toast: null,
  settingsOpen: false,
  helpOpen: false,
  tourStep: null,
  setView: (view) => set({ view }),
  showToast: (text, tone = 'info') => set({ toast: { id: ++toastId, text, tone } }),
  clearToast: () => set({ toast: null }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  setTourStep: (tourStep) => set({ tourStep }),
}));
