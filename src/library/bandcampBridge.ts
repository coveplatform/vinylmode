import { engineNow } from '../audio/AudioEngine';
import type { DeckAudio } from '../audio/DeckEngine';
import type { DeckId } from '../types';

/**
 * Lets a deck steer Bandcamp's own player through the browser add-on. The deck
 * runs a silent record, so its physics stay in charge of speed, and the add-on
 * copies that speed to the player. Bandcamp's audio never reaches the engine.
 */
type PlayerState = { seconds: number; duration: number; paused: boolean; title: string };
type Link = { frame: Window; state: PlayerState | null; playing: boolean; startedAt: number; duration: number; userUntil: number };
const muted: Record<DeckId, boolean> = { A: false, B: false };
type TrackInfo = { duration: number; title: string };

const BRIDGE_VERSION = '3';
/** The add-on's Chrome Web Store page. Empty until it is published; then the install prompt is one button. */
export const ADDON_STORE_URL = '';
const SILENCE_RATE = 1000;
/** Length of the silent record until the player reports the real one. */
export const UNKNOWN_LENGTH = 1200;
const DRIFT_LIMIT = 0.12;
const SETTLE_MS = 800;
const RETRY_MS = 5000;

const links: Partial<Record<DeckId, Link>> = {};
let listener: ((id: DeckId, info: TrackInfo) => void) | null = null;
type UserAction = { action: 'play' | 'pause' | 'seek'; seconds: number };
let userListener: ((id: DeckId, action: UserAction) => void) | null = null;
const titles: Partial<Record<DeckId, string>> = {};
let timer: ReturnType<typeof setInterval> | null = null;

export const bridgeInstalled = (): boolean => typeof document !== 'undefined' && !!document.documentElement.dataset.vinylBridge;
/** An add-on loaded before this version cannot mute Bandcamp's player. */
export const bridgeOutdated = (): boolean => bridgeInstalled() && document.documentElement.dataset.vinylBridge !== BRIDGE_VERSION;

export function silentRecord(seconds: number): DeckAudio {
  const left = new Float32Array(Math.ceil(seconds * SILENCE_RATE));
  return { left, right: left, sampleRate: SILENCE_RATE };
}

export const playerRate = (recordSpeed: number): number => Math.max(0.25, Math.min(2, recordSpeed));

const send = (link: Link, message: Record<string, unknown>) =>
  link.frame.postMessage({ vinyl: 'command', ...message }, 'https://bandcamp.com');

function sync(id: DeckId, link: Link, now: number): void {
  const deck = engineNow()?.decks[id];
  if (!deck) return;
  const t = deck.transport();
  const moving = t.needleDown && t.recordSpeed > 0.02;
  send(link, { type: 'speed', rate: playerRate(t.recordSpeed) });
  send(link, { type: 'mute', muted: muted[id] });
  // Just after someone used Bandcamp's buttons, let the motor catch up instead of overruling them.
  if (now < link.userUntil) return;
  if (!moving) {
    if (link.playing) send(link, { type: 'pause' });
    link.playing = false;
    return;
  }
  const state = link.state;
  if (!link.playing) {
    // The hand may have moved the record while it was stopped.
    if (state && Math.abs(t.position - state.seconds) > DRIFT_LIMIT) send(link, { type: 'seek', seconds: t.position });
    send(link, { type: 'play' });
    link.playing = true;
    link.startedAt = now;
    return;
  }
  const settling = now - link.startedAt < SETTLE_MS;
  if (state?.paused && !settling && now - link.startedAt < RETRY_MS) send(link, { type: 'play' });
  // Once it is playing the audio is the truth, so the silent record follows it.
  if (state && !state.paused && !settling && Math.abs(t.position - state.seconds) > DRIFT_LIMIT) deck.seek(state.seconds);
}

function onMessage(event: MessageEvent): void {
  if (event.origin !== 'https://bandcamp.com') return;
  const kind = event.data?.vinyl;
  if (kind !== 'state' && kind !== 'user') return;
  for (const id of ['A', 'B'] as const) {
    const link = links[id];
    if (link?.frame !== event.source) continue;
    if (kind === 'user') {
      // Someone used Bandcamp's own buttons: the deck follows, so both stay one control.
      const { action, seconds } = event.data as UserAction;
      if (action !== 'play' && action !== 'pause' && action !== 'seek') return;
      engineNow()?.decks[id].seek(Number(seconds) || 0);
      if (action !== 'seek') {
        link.playing = action === 'play';
        link.startedAt = performance.now();
        link.userUntil = link.startedAt + 1500;
      }
      userListener?.(id, { action, seconds: Number(seconds) || 0 });
      return;
    }
    const state = event.data as PlayerState;
    link.state = state;
    const newTitle = !!state.title && titles[id] !== undefined && titles[id] !== state.title;
    if (state.title) titles[id] = state.title;
    if (state.duration > 0 && (newTitle || Math.abs(state.duration - link.duration) > 0.5)) {
      link.duration = state.duration;
      engineNow()?.decks[id].load(silentRecord(state.duration), state.seconds);
      listener?.(id, { duration: state.duration, title: state.title });
    }
  }
}

export function onBridgeTrack(fn: (id: DeckId, info: TrackInfo) => void): void {
  listener = fn;
}

/** Play, pause or seek done on Bandcamp's player itself. */
export function onBridgeUser(fn: (id: DeckId, action: UserAction) => void): void {
  userListener = fn;
}

export function attachBridge(id: DeckId, frame: Window): void {
  delete titles[id];
  links[id] = { frame, state: null, playing: false, startedAt: 0, duration: 0, userUntil: 0 };
  send(links[id], { type: 'hello' });
  if (timer) return;
  window.addEventListener('message', onMessage);
  timer = setInterval(() => {
    const now = performance.now();
    for (const key of ['A', 'B'] as const) {
      const link = links[key];
      if (link) sync(key, link, now);
    }
  }, 40);
}

export function detachBridge(id: DeckId): void {
  delete links[id];
}

export function setBridgeMuted(id: DeckId, on: boolean): void {
  muted[id] = on;
}

export function bridgeSeek(id: DeckId, seconds: number): void {
  const link = links[id];
  if (!link) return;
  send(link, { type: 'seek', seconds });
  link.startedAt = performance.now();
}

/** Takes releases saved with the add-on's Add to Vinyl button. */
export function listenForReleases(onRelease: (release: unknown) => void): () => void {
  const handler = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== location.origin || event.data?.vinyl !== 'inbox') return;
    for (const release of event.data.releases ?? []) onRelease(release);
  };
  window.addEventListener('message', handler);
  window.postMessage({ vinyl: 'inbox-ready' }, location.origin);
  return () => window.removeEventListener('message', handler);
}
