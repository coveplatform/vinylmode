import { useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { engineNow } from '../../audio/AudioEngine';
import { deckActions } from '../../stores/deckStore';
import type { DeckId } from '../../types';

const clock = (s: number) => {
  const whole = Math.max(0, Math.floor(s));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

type Props = {
  id: DeckId;
  duration: number;
  cuePoint: number | null;
  /** The playhead. useDeckFrame moves it every frame. */
  playheadRef: (el: HTMLElement | null) => void;
};

/** A slim timeline for any record, Bandcamp included: click or drag to skip through it. */
export function TrackBar({ id, duration, cuePoint, playheadRef }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);
  const lastSeek = useRef(0);
  const ready = duration > 0;

  const fraction = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
  };
  // Bandcamp's player seeks over the network, so a drag sends at most a dozen seeks a second.
  const seekTo = (f: number, force = false) => {
    const now = performance.now();
    if (!force && now - lastSeek.current < 80) return;
    lastSeek.current = now;
    deckActions.seek(id, f * duration);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const position = engineNow()?.decks[id].transport().position ?? 0;
    const step = e.shiftKey ? 30 : 5;
    if (e.key === 'ArrowRight') deckActions.seek(id, Math.min(duration, position + step));
    else if (e.key === 'ArrowLeft') deckActions.seek(id, Math.max(0, position - step));
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      className={`trackbar ${ready ? '' : 'trackbar-empty'}`}
      role="slider"
      tabIndex={ready ? 0 : -1}
      aria-label={`Deck ${id} position`}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-disabled={!ready}
      data-tip="Click or drag to skip through the track. Arrow keys jump 5 seconds, with Shift 30."
      data-testid={`needle-${id}`}
      onPointerDown={(e) => {
        if (!ready) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        seekTo(fraction(e), true);
      }}
      onPointerMove={(e) => {
        if (!ready) return;
        const f = fraction(e);
        setHover(f);
        if (dragging.current) seekTo(f);
      }}
      onPointerUp={(e) => {
        if (dragging.current) seekTo(fraction(e), true);
        dragging.current = false;
      }}
      onPointerCancel={() => void (dragging.current = false)}
      onPointerLeave={() => !dragging.current && setHover(null)}
      onKeyDown={onKeyDown}
    >
      <div className="trackbar-rail">
        {ready && Array.from({ length: Math.floor(duration / 60) }, (_, i) => (
          <span key={i} className="trackbar-tick" style={{ left: `${((i + 1) * 60 / duration) * 100}%` }} />
        ))}
        {ready && cuePoint !== null && <span className="trackbar-cue" style={{ left: `${(cuePoint / duration) * 100}%` }} />}
        <span className="trackbar-head" ref={playheadRef} />
      </div>
      {ready && hover !== null && (
        <span className="trackbar-hover" style={{ left: `${hover * 100}%` }}>{clock(hover * duration)}</span>
      )}
    </div>
  );
}
