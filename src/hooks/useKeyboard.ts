import { useEffect } from 'react';
import { getEngine } from '../audio/AudioEngine';
import { useAcademy } from '../stores/academyStore';
import { deckActions } from '../stores/deckStore';
import { useSettings } from '../stores/settingsStore';
import type { KeyAction } from '../stores/settingsStore';
import { useUi } from '../stores/uiStore';
import type { DeckId } from '../types';

const BEND = 0.035;
const FINE = 0.01;
const COARSE = 0.1;

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

const HELD: Partial<Record<KeyAction, () => [DeckId, number]>> = {
  nudgeBackA: () => ['A', -BEND],
  nudgeForwardA: () => ['A', BEND],
  nudgeBackB: () => ['B', -BEND],
  nudgeForwardB: () => ['B', BEND],
};

export function useKeyboard() {
  useEffect(() => {
    const actionFor = (key: string): KeyAction | undefined => {
      const keys = useSettings.getState().keys;
      const k = key.toLowerCase();
      return (Object.keys(keys) as KeyAction[]).find((a) => keys[a] === k);
    };

    const onDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      void getEngine().then((en) => en.resume());

      if (e.key === ' ') {
        const a = useAcademy.getState();
        if (a.phase === 'running' && a.view?.tapPad) {
          e.preventDefault();
          if (!e.repeat) a.tap();
          return;
        }
        if (a.phase === 'running' && a.view?.releasePad) {
          e.preventDefault();
          if (!e.repeat) a.release();
          return;
        }
      }

      const action = actionFor(e.key);
      if (!action) return;
      const fine = e.shiftKey ? COARSE : FINE;
      switch (action) {
        case 'startA': if (!e.repeat) deckActions.toggleMotor('A'); break;
        case 'startB': if (!e.repeat) deckActions.toggleMotor('B'); break;
        case 'pitchDownA': deckActions.adjustPitch('A', -fine); break;
        case 'pitchUpA': deckActions.adjustPitch('A', fine); break;
        case 'pitchDownB': deckActions.adjustPitch('B', -fine); break;
        case 'pitchUpB': deckActions.adjustPitch('B', fine); break;
        case 'holdA': if (!e.repeat) deckActions.hold('A'); break;
        case 'holdB': if (!e.repeat) deckActions.hold('B'); break;
        case 'help': useUi.getState().setHelpOpen(!useUi.getState().helpOpen); break;
        default: {
          const held = HELD[action];
          if (held && !e.repeat) {
            const [id, amount] = held();
            deckActions.bend(id, amount);
          }
        }
      }
      e.preventDefault();
    };

    const onUp = (e: KeyboardEvent) => {
      const action = actionFor(e.key);
      if (!action) return;
      const held = HELD[action];
      if (held) deckActions.bend(held()[0], 0);
      if (action === 'holdA') deckActions.release('A');
      if (action === 'holdB') deckActions.release('B');
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);
}
