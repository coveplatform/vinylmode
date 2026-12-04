import { create } from 'zustand';
import { engineNow, getEngine } from '../audio/AudioEngine';
import { pitchToRate, targetSpeed } from '../audio/mixMath';
import { UNKNOWN_LENGTH, bridgeInstalled, bridgeOutdated, bridgeSeek, detachBridge, onBridgeTrack, onBridgeUser, setBridgeMuted, silentRecord } from '../library/bandcampBridge';
import { audioFor } from '../library/CatalogueAdapters';
import type { DeckId, PitchRange, Track } from '../types';
import { findTrack, useLibrary } from './libraryStore';
import { useUi } from './uiStore';

export type DeckUi = {
  track: Track | null;
  loading: boolean;
  motorOn: boolean;
  pitch: number;
  range: PitchRange;
  quartz: boolean;
  rpm: 33 | 45;
  cuePoint: number | null;
  needleDown: boolean;
  peaks: Float32Array | null;
  /** BPM from the tap button, at the record's own speed (pitch 0). Null until tapped. */
  tappedBpm: number | null;
  /** The record is being held: mirrored from gestures for button states. */
  held: boolean;
  /** The song Bandcamp's player is on, when a deck is steering it. */
  bandcampTitle: string | null;
};

const DECK: DeckUi = {
  track: null, loading: false, motorOn: false, pitch: 0, range: 8, quartz: false,
  rpm: 33, cuePoint: null, needleDown: true, peaks: null, tappedBpm: null, held: false, bandcampTitle: null,
};

type DeckStoreState = { A: DeckUi; B: DeckUi; solo: DeckId | null; patch: (id: DeckId, patch: Partial<DeckUi>) => void };

export const useDecks = create<DeckStoreState>((set) => ({
  A: DECK,
  B: DECK,
  solo: null,
  patch: (id, patch) => set((s) => ({ [id]: { ...s[id], ...patch } }) as Partial<DeckStoreState>),
}));

const state = (id: DeckId) => useDecks.getState()[id];
const patch = (id: DeckId, p: Partial<DeckUi>) => useDecks.getState().patch(id, p);
const deckEngine = (id: DeckId) => engineNow()?.decks[id];
const loadTokens: Record<DeckId, number> = { A: 0, B: 0 };
const tapTimes: Record<DeckId, number[]> = { A: [], B: [] };
/** Taps in a row that missed the current beat. */
const tapMisses: Record<DeckId, number> = { A: 0, B: 0 };

onBridgeTrack((id, { duration, title }) => {
  const { track } = state(id);
  // A new song in Bandcamp's player is a new record: cue goes back to its start.
  if (track) patch(id, { track: { ...track, durationSeconds: duration }, bandcampTitle: title || null, cuePoint: 0, tappedBpm: null });
  tapTimes[id] = [];
});

onBridgeUser((id, { action }) => {
  const { motorOn } = state(id);
  if (action === 'play' && !motorOn) deckActions.setMotor(id, true);
  if (action === 'pause' && motorOn) deckActions.setMotor(id, false);
});

function applySpeed(id: DeckId): void {
  const d = state(id);
  const nominalRpm = d.track?.nominalRpm ?? 33;
  deckEngine(id)?.setSpeed(targetSpeed({ pitchPercentage: d.pitch, quartz: d.quartz, selectedRpm: d.rpm, nominalRpm }));
}

function computePeaks(left: Float32Array, bins = 900): Float32Array {
  const out = new Float32Array(bins);
  const step = Math.max(1, Math.floor(left.length / bins));
  for (let b = 0; b < bins; b++) {
    let peak = 0;
    const start = b * step;
    for (let i = start; i < start + step && i < left.length; i += 37) {
      const v = Math.abs(left[i]);
      if (v > peak) peak = v;
    }
    out[b] = peak;
  }
  return out;
}

export const deckActions = {
  /** Only this deck is heard. Null brings both back. */
  setSolo(id: DeckId | null): void {
    useDecks.setState({ solo: id });
    if (id && bridgeOutdated() && (state('A').track?.embedAlbumId || state('B').track?.embedAlbumId)) {
      useUi.getState().showToast('Solo cannot mute a Bandcamp record until the Vinyl add-on is reloaded.', 'error');
    }
    for (const deck of ['A', 'B'] as const) {
      const muted = id !== null && id !== deck;
      engineNow()?.output.setMuted(deck, muted);
      setBridgeMuted(deck, muted);
    }
  },
  /** Replacing a record leaves the other deck untouched. */
  async load(id: DeckId, trackId: string): Promise<boolean> {
    const track = findTrack(trackId);
    if (!track) return false;
    if (!track.playable && !(bridgeInstalled() && track.embedAlbumId)) {
      useUi.getState().showToast('This record is a Bandcamp link only. Buy it, then import the file to mix it.', 'error');
      return false;
    }
    const token = ++loadTokens[id];
    patch(id, { loading: true });
    try {
      detachBridge(id);
      tapTimes[id] = [];
      // A Bandcamp release runs on a silent record: its sound stays in Bandcamp's player.
      const [engine, audio] = await Promise.all([getEngine(), track.playable ? audioFor(track) : silentRecord(UNKNOWN_LENGTH)]);
      if (token !== loadTokens[id]) return false;
      const deck = engine.decks[id];
      const peaks = track.playable ? computePeaks(audio.left) : null;
      deck.setNominalRpm(track.nominalRpm === 45 ? 45 : 100 / 3);
      deck.load(audio, 0);
      patch(id, { track, peaks, tappedBpm: null, loading: false, cuePoint: track.beatPositionsSeconds?.[0] ?? null, needleDown: true, bandcampTitle: null });
      deck.setNeedle(true);
      applySpeed(id);
      useLibrary.getState().noteRecent(trackId);
      return true;
    } catch (error) {
      if (token === loadTokens[id]) {
        patch(id, { loading: false });
        useUi.getState().showToast(error instanceof Error ? error.message : 'The record could not be loaded.', 'error');
      }
      return false;
    }
  },

  eject(id: DeckId): void {
    detachBridge(id);
    deckEngine(id)?.setMotor(false);
    deckEngine(id)?.unload();
    patch(id, { track: null, peaks: null, motorOn: false, cuePoint: null });
  },

  setMotor(id: DeckId, on: boolean): void {
    deckEngine(id)?.setMotor(on);
    patch(id, { motorOn: on });
  },

  toggleMotor(id: DeckId): void {
    deckActions.setMotor(id, !state(id).motorOn);
  },

  setPitch(id: DeckId, pitch: number): void {
    const { range } = state(id);
    const value = Math.round(Math.max(-range, Math.min(range, pitch)) * 100) / 100;
    patch(id, { pitch: value });
    applySpeed(id);
  },

  adjustPitch(id: DeckId, delta: number): void {
    deckActions.setPitch(id, state(id).pitch + delta);
  },

  setRange(id: DeckId, range: PitchRange): void {
    patch(id, { range });
    deckActions.setPitch(id, state(id).pitch);
  },

  setQuartz(id: DeckId, quartz: boolean): void {
    patch(id, { quartz });
    applySpeed(id);
  },

  setRpm(id: DeckId, rpm: 33 | 45): void {
    patch(id, { rpm });
    applySpeed(id);
  },

  seek(id: DeckId, seconds: number): void {
    deckEngine(id)?.seek(seconds);
    bridgeSeek(id, seconds);
  },

  setNeedle(id: DeckId, down: boolean): void {
    deckEngine(id)?.setNeedle(down);
    patch(id, { needleDown: down });
  },

  setCuePoint(id: DeckId): void {
    const t = deckEngine(id)?.transport();
    if (t) patch(id, { cuePoint: t.position });
  },

  returnToCue(id: DeckId): void {
    const { cuePoint } = state(id);
    if (cuePoint !== null) deckActions.seek(id, cuePoint);
  },

  hold(id: DeckId): void {
    deckEngine(id)?.handDown();
    patch(id, { held: true });
  },

  release(id: DeckId): void {
    deckEngine(id)?.handUp();
    patch(id, { held: false });
  },

  /** Tap along to a Bandcamp release: it has no beat analysis, so the tempo comes from you. */
  /**
   * Tap tempo, Pioneer style: a reading from the second tap, steadier with every
   * tap after it. A long pause or a tap far off the beat starts a fresh count.
   * `at` is the event's own timestamp, so handler delay does not skew it.
   */
  tapTempo(id: DeckId, at = performance.now()): void {
    const times = tapTimes[id];
    const last = times[times.length - 1];
    if (last !== undefined) {
      const gap = at - last;
      if (gap < 150) return; // a double trigger, not a tap (that would be 400 BPM)
      if (gap > 2000) {
        times.length = 0;
        tapMisses[id] = 0;
      }
      else if (times.length >= 3) {
        const average = (last - times[0]) / (times.length - 1);
        if (Math.abs(gap - average) > average * 0.3) {
          // One stray tap is ignored. Two in a row means a new tempo: start again from here.
          tapMisses[id] += 1;
          if (tapMisses[id] < 2) return;
          times.length = 0;
        }
      }
    }
    tapMisses[id] = 0;
    times.push(at);
    if (times.length > 12) times.shift();
    if (times.length >= 5) {
      // The last two beats both faster, or both slower, than the rest: the tempo has moved, so drop the old taps.
      const n = times.length;
      const before = (times[n - 3] - times[0]) / (n - 3);
      const a = (times[n - 2] - times[n - 3]) / before - 1;
      const b = (times[n - 1] - times[n - 2]) / before - 1;
      if (Math.sign(a) === Math.sign(b) && Math.abs(a) > 0.05 && Math.abs(b) > 0.05) times.splice(0, n - 3);
    }
    if (times.length < 2) return;
    const tapped = (60000 * (times.length - 1)) / (times[times.length - 1] - times[0]);
    const d = state(id);
    const platter = deckEngine(id)?.transport().platterSpeed ?? 0;
    // The same speed the readout multiplies by, so the number shown is exactly what was tapped.
    const speed = platter > 0.02 ? platter : pitchToRate(d.quartz ? 0 : d.pitch);
    patch(id, { tappedBpm: tapped / speed });
  },

  /** Short phase push in seconds of groove. */
  nudge(id: DeckId, seconds: number): void {
    deckEngine(id)?.nudge(seconds);
  },

  /** Speed bend while a key or button is held. 0 ends it. */
  bend(id: DeckId, amount: number): void {
    deckEngine(id)?.bend(amount);
  },
};

/** Place a deck for an exercise: exact position, at speed, optionally held. */
export async function arrangeDeck(
  id: DeckId,
  options: { trackId: string; position: number; pitch: number; running: boolean; held: boolean },
): Promise<void> {
  if (state(id).track?.id !== options.trackId) {
    await deckActions.load(id, options.trackId);
  }
  const engine = await getEngine();
  const deck = engine.decks[id];
  const range: PitchRange = Math.abs(options.pitch) > 8 ? 16 : state(id).range;
  patch(id, { range, quartz: false, rpm: 33 });
  deckActions.setPitch(id, options.pitch);
  deck.setNeedle(true);
  patch(id, { needleDown: true });
  deck.bend(0);
  deck.seek(options.position);
  if (options.held) deck.handDown();
  else deck.handUp();
  deck.prime(options.running);
  patch(id, { motorOn: options.running, held: options.held });
}
