import { useEffect, useRef } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { engineNow } from '../../audio/AudioEngine';
import { deckActions } from '../../stores/deckStore';
import type { DeckId, Track } from '../../types';

type Props = {
  id: DeckId;
  track: Track | null;
  peaks: Float32Array | null;
  cuePoint: number | null;
  showWaveform: boolean;
  needleRef: (el: HTMLElement | null) => void;
};

/** The record as a strip: click anywhere to drop the needle there. */
export function NeedleStrip({ id, track, peaks, cuePoint, showWaveform, needleRef }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const duration = track?.durationSeconds ?? 0;

  useEffect(() => {
    const c = canvas.current;
    if (!c || !showWaveform || !peaks) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    c.width = peaks.length;
    c.height = 40;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#000';
    peaks.forEach((p, x) => ctx.fillRect(x, 20 - p * 20, 1, Math.max(1, p * 40)));
  }, [peaks, showWaveform]);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!track || !duration) return;
    const box = e.currentTarget.getBoundingClientRect();
    deckActions.seek(id, ((e.clientX - box.left) / box.width) * duration);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const t = engineNow()?.decks[id].transport();
    const beats = track?.beatPositionsSeconds;
    if (!t || !beats || beats.length < 2) return;
    const bar = (beats[1] - beats[0]) * 4;
    if (e.key === 'ArrowRight') deckActions.seek(id, t.position + bar);
    else if (e.key === 'ArrowLeft') deckActions.seek(id, Math.max(0, t.position - bar));
    else return;
    e.preventDefault();
  };

  return (
    <div
      className="needle-strip"
      role="slider"
      tabIndex={track ? 0 : -1}
      aria-label={`Deck ${id} needle position`}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={0}
      data-tip="Needle drop: click to place the needle anywhere on the record. Arrow keys move it by a bar."
      data-testid={`needle-${id}`}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {showWaveform && <canvas ref={canvas} className="needle-wave" aria-hidden="true" />}
      {cuePoint !== null && duration > 0 && <span className="needle-cue" style={{ left: `${(cuePoint / duration) * 100}%` }} />}
      <span className="needle-mark" ref={needleRef} />
    </div>
  );
}
