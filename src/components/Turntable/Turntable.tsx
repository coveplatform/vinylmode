import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { engineNow, getEngine } from '../../audio/AudioEngine';
import { useDeckFrame } from '../../hooks/useDeckFrame';
import type { DeckFrameRefs } from '../../hooks/useDeckFrame';
import { useArtwork } from '../../library/ArtworkManager';
import { attachBridge } from '../../library/bandcampBridge';
import { embedUrl, isBandcampUrl } from '../../library/CatalogueAdapters';
import { useEffectiveAssist } from '../../stores/academyStore';
import { deckActions, useDecks } from '../../stores/deckStore';
import { useLibrary } from '../../stores/libraryStore';
import { useSettings } from '../../stores/settingsStore';
import type { DeckId } from '../../types';
import { Fader } from '../controls/Fader';
import { TrackBar } from './TrackBar';

export const TRACK_DRAG_TYPE = 'application/x-vinyl-track';

const BEND = 0.035;
const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
const wake = () => void getEngine().then((e) => e.resume());

function NudgeButton({ id, direction }: { id: DeckId; direction: 1 | -1 }) {
  const name = direction > 0 ? 'forward' : 'backward';
  const stop = () => deckActions.bend(id, 0);
  return (
    <button
      type="button"
      className="nudge-btn"
      aria-label={`Nudge Deck ${id} ${name}`}
      data-tip={`Nudge ${name}: speeds the record ${direction > 0 ? 'up' : 'down'} for as long as you hold it. Pitch stays where it is.`}
      data-testid={`nudge-${name}-${id}`}
      onPointerDown={(e) => {
        wake();
        e.currentTarget.setPointerCapture(e.pointerId);
        deckActions.bend(id, BEND * direction);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          deckActions.nudge(id, 0.008 * direction);
        }
      }}
    >
      {direction < 0 && <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" style={{ transform: 'scaleX(-1)' }}><path d="M2 1 L8 5 L2 9 Z" fill="currentColor" /></svg>}
      <span>{direction > 0 ? 'push' : 'pull'}</span>
      {direction > 0 && <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2 1 L8 5 L2 9 Z" fill="currentColor" /></svg>}
    </button>
  );
}

/** How long a still press takes to become a grab. */
const GRAB_MS = 180;
/** Movement (px) that makes a press a flick before the grab kicks in. */
const FLICK_PX = 6;
/** A flick moves the music this share of what the hand moved: a push, not a direct move. */
const FLICK_GEARING = 0.3;
const RECORD_RPS = 100 / 3 / 60;

type Gesture = { mode: 'pending' | 'grab' | 'flick'; angle: number; x: number; y: number; timer: number };

/**
 * The record itself. Press and hold still to grab it: it stops under your finger
 * and moves with it. Flick or swipe straight away to push it ahead or pull it back.
 */
function RecordDisc({ id, artwork, hasTrack, frames }: { id: DeckId; artwork: string | null; hasTrack: boolean; frames: { current: DeckFrameRefs } }) {
  const gesture = useRef<Gesture | null>(null);
  const [mode, setMode] = useState<'idle' | 'grab' | 'flick'>('idle');
  const angleOf = (el: HTMLElement, x: number, y: number) => {
    const box = el.getBoundingClientRect();
    return Math.atan2(y - (box.top + box.height / 2), x - (box.left + box.width / 2));
  };
  const grab = () => {
    const g = gesture.current;
    if (!g || g.mode !== 'pending') return;
    g.mode = 'grab';
    setMode('grab');
    deckActions.hold(id);
    navigator.vibrate?.(8);
  };
  const end = () => {
    const g = gesture.current;
    if (!g) return;
    window.clearTimeout(g.timer);
    if (g.mode === 'grab') deckActions.release(id);
    gesture.current = null;
    setMode('idle');
  };
  return (
    <div
      className={`disc disc-${mode} ${hasTrack ? '' : 'disc-empty'}`}
      role="presentation"
      data-tip="Hold the record still to stop it and drag it by hand. Flick it to push it ahead or pull it back."
      data-tour={`platter-${id}`}
      data-testid={`jog-${id}`}
      onPointerDown={(e) => {
        if (e.button !== 0 || gesture.current) return;
        wake();
        e.currentTarget.setPointerCapture(e.pointerId);
        gesture.current = { mode: 'pending', angle: angleOf(e.currentTarget, e.clientX, e.clientY), x: e.clientX, y: e.clientY, timer: window.setTimeout(grab, GRAB_MS) };
      }}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (!g) return;
        if (g.mode === 'pending') {
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < FLICK_PX) return;
          window.clearTimeout(g.timer);
          g.mode = 'flick';
          setMode('flick');
        }
        const angle = angleOf(e.currentTarget, e.clientX, e.clientY);
        let delta = angle - g.angle;
        if (delta > Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;
        g.angle = angle;
        // Clockwise on screen is forward, as on a real record.
        const seconds = delta / (2 * Math.PI) / RECORD_RPS;
        const deck = engineNow()?.decks[id];
        if (g.mode === 'grab') {
          // The record is under your hand: it goes exactly where you take it.
          deck?.handMove(seconds);
        } else {
          deck?.nudge(seconds * FLICK_GEARING);
          // The music moves a share of the flick; the label follows the hand for the rest.
          frames.current.jogHand += ((delta * 180) / Math.PI) * (1 - FLICK_GEARING);
        }
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <div className="disc-spin" aria-hidden="true" ref={(el) => void (frames.current.jogMarker = el)}>
        <div className="disc-grooves" />
        <div className="disc-label">
          {artwork ? <img src={artwork} alt="" draggable={false} /> : <span className="disc-label-blank" />}
        </div>
      </div>
      <div className="disc-sheen" aria-hidden="true" />
      <div className="disc-hole" aria-hidden="true" />
    </div>
  );
}

export function Turntable({ id }: { id: DeckId }) {
  const deck = useDecks((s) => s[id]);
  const solo = useDecks((s) => s.solo);
  const settings = useSettings((s) => s.assist);
  const assist = useEffectiveAssist(settings);
  const importFiles = useLibrary((s) => s.importFiles);
  const artwork = useArtwork(deck.track);
  const frames = useDeckFrame(id);
  const [over, setOver] = useState(false);

  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
    setOver(true);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    wake();
    const trackId = e.dataTransfer.getData(TRACK_DRAG_TYPE);
    if (trackId) {
      void deckActions.load(id, trackId);
    } else if (e.dataTransfer.files.length) {
      void importFiles([...e.dataTransfer.files]).then((added) => {
        if (added[0]) void deckActions.load(id, added[0].id);
      });
    }
  };

  const track = deck.track;
  const bandcamp = track?.bandcampUrl && isBandcampUrl(track.bandcampUrl) ? track.bandcampUrl : null;
  const onBandcamp = track?.source === 'external-discovery' && !!track.embedAlbumId;

  return (
    <section className={`deck-unit rec rec-${id} ${over ? 'deck-over' : ''} ${solo && solo !== id ? 'rec-muted' : ''}`} aria-label={`Deck ${id}`} data-testid={`deck-${id}`} data-deck-drop={id} onDragOver={onDragOver} onDragLeave={() => setOver(false)} onDrop={onDrop}>
      <header className="rec-head">
        <div className="deck-title">
          {deck.loading ? (
            <strong>loading</strong>
          ) : track ? (
            <>
              <strong data-testid={`title-${id}`}>{deck.bandcampTitle || track.title}</strong>
              <span>
                {[track.artist, deck.bandcampTitle ? track.title : null, track.label].filter(Boolean).join(', ')}
                {bandcamp && (
                  <>
                    {' '}
                    <a href={bandcamp} target="_blank" rel="noreferrer">buy on bandcamp</a>
                  </>
                )}
              </span>
            </>
          ) : (
            <span>drop a record here</span>
          )}
        </div>
        <div className="rec-tempo">
          {assist.bpm ? (
            <span className="rec-bpm-row">
              <span className={`rec-bpm ${deck.tappedBpm ? '' : 'rec-bpm-empty'}`}>
                <span data-testid={`bpm-${id}`} aria-label={`Deck ${id} tempo`} aria-live="off" ref={(el) => void (frames.current.bpm = el)}>---</span> bpm
              </span>
              <button
                type="button"
                className="rec-tap"
                data-testid={`tap-${id}`}
                data-tip="Tap along to the kick. The BPM shows from the second tap and settles as you keep going."
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  wake();
                  deckActions.tapTempo(id, e.timeStamp);
                  e.currentTarget.animate([{ background: 'var(--deck-accent)', color: '#fff' }, {}], { duration: 140, easing: 'ease-out' });
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                    e.preventDefault();
                    e.stopPropagation();
                    deckActions.tapTempo(id, e.timeStamp);
                    e.currentTarget.animate([{ background: 'var(--deck-accent)', color: '#fff' }, {}], { duration: 140, easing: 'ease-out' });
                  }
                }}
              >
                <span className="led" aria-hidden="true" />
                tap
              </button>
            </span>
          ) : (
            <span className="rec-bpm">by ear</span>
          )}
          <span className="rec-time">
            <span ref={(el) => void (frames.current.elapsed = el)}>0:00</span>
            <span ref={(el) => void (frames.current.remaining = el)}>-0:00</span>
            {assist.phrase && track && <span ref={(el) => void (frames.current.phrase = el)}>1.1</span>}
          </span>
        </div>
      </header>

      <TrackBar id={id} duration={deck.track?.durationSeconds ?? 0} cuePoint={deck.cuePoint} playheadRef={(el) => void (frames.current.needle = el)} />

      <div className="rec-body">
        <div className="disc-wrap">
          <RecordDisc id={id} artwork={artwork} hasTrack={!!track} frames={frames} />
        </div>

        <div className="pitch-section">
          <Fader
            label={`Deck ${id} pitch`}
            orientation="vertical"
            invert
            value={deck.pitch}
            min={-deck.range}
            max={deck.range}
            step={0.01}
            fineScale={0.08}
            resetTo={0}
            format={assist.pitch ? signed : () => 'hidden'}
            tip="Pitch: down is faster. Hold Shift for fine moves, double click to centre."
            tour={`pitch-${id}`}
            className="pitch-fader"
            onChange={(v) => deckActions.setPitch(id, v)}
          >
            <div className="pitch-ticks" aria-hidden="true">
              {Array.from({ length: 17 }, (_, i) => <span key={i} className={i === 8 ? 'pitch-zero' : i % 4 === 0 ? 'pitch-major' : ''} />)}
            </div>
            <div className="pitch-scale" aria-hidden="true">
              <span>&minus;{deck.range}</span>
              <span>0</span>
              <span>+{deck.range}</span>
            </div>
          </Fader>
          <span className="rec-pitch" data-testid={assist.pitch ? `pitch-${id}` : undefined}>{assist.pitch ? signed(deck.pitch) : 'pitch'}</span>
        </div>
      </div>

      <div className="rec-controls">
        <button
          type="button"
          className="rec-key rec-play"
          aria-pressed={deck.motorOn}
          aria-label={deck.motorOn ? `Pause deck ${id}` : `Play deck ${id}`}
          data-tip="Play/pause the record."
          data-tour={`start-${id}`}
          data-testid={`start-${id}`}
          onClick={() => {
            wake();
            deckActions.toggleMotor(id);
          }}
        >
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true">
            {deck.motorOn ? <><rect x="2" y="1.5" width="3" height="9" fill="currentColor" /><rect x="7" y="1.5" width="3" height="9" fill="currentColor" /></> : <path d="M3 1.5 L10.5 6 L3 10.5 Z" fill="currentColor" />}
          </svg>
        </button>
        <button type="button" className="rec-btn" data-tip="Cue: jumps back to the start of the record." onClick={() => deckActions.returnToCue(id)}>cue</button>
        <button
          type="button"
          className="rec-btn rec-solo"
          aria-pressed={solo === id}
          data-testid={`solo-${id}`}
          data-tip="Solo: hear only this deck. Both keep playing. Press again to hear both."
          onClick={() => {
            wake();
            deckActions.setSolo(solo === id ? null : id);
          }}
        >
          <span className="led" aria-hidden="true" />
          solo
        </button>
        {solo && solo !== id && <span className="rec-muted-note">muted</span>}
        <span className="rec-spacer" />
        <div className="deck-nudge" role="group" aria-label="Nudge" data-tour={`nudge-${id}`}>
          <NudgeButton id={id} direction={-1} />
          <NudgeButton id={id} direction={1} />
        </div>
      </div>

      {onBandcamp && track.embedAlbumId && (
        <div className="rec-source">
          <p>The sound comes from Bandcamp&rsquo;s player. Its play and pause work this deck too.</p>
          <iframe
            key={track.id}
            className="bandcamp-player"
            title={`Bandcamp player for ${track.title}`}
            src={embedUrl(track.embedAlbumId, 'small', track.embedType)}
            allow="autoplay"
            data-testid={`bandcamp-player-${id}`}
            onLoad={(e) => {
              const frame = e.currentTarget.contentWindow;
              if (frame) attachBridge(id, frame);
            }}
          />
        </div>
      )}
    </section>
  );
}
