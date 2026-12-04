import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { engineNow, getEngine } from '../../audio/AudioEngine';
import { deckActions, useDecks } from '../../stores/deckStore';
import type { DeckId, RecordStyle } from '../../types';
import type { DeckFrameRefs } from '../../hooks/useDeckFrame';

const RIM_RADIUS = 0.925;
const RPS = 100 / 3 / 60;
/** A drag on the platter edge is a gentle correction, not a direct move. */
const RIM_GEARING = 0.14;

type Props = {
  id: DeckId;
  artwork: string | null;
  style: RecordStyle;
  hasRecord: boolean;
  frames: React.MutableRefObject<DeckFrameRefs>;
};

export function VinylRecord({ id, artwork, style, hasRecord, frames }: Props) {
  const gesture = useRef<{ mode: 'vinyl' | 'rim'; angle: number } | null>(null);
  const surface = useRef<HTMLDivElement>(null);

  const polar = (e: PointerEvent) => {
    const box = surface.current?.getBoundingClientRect();
    if (!box) return { r: 0, angle: 0 };
    const x = e.clientX - (box.left + box.width / 2);
    const y = e.clientY - (box.top + box.height / 2);
    return { r: Math.hypot(x, y) / (box.width / 2), angle: Math.atan2(y, x) };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const { r, angle } = polar(e);
    if (r > 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    void getEngine().then((en) => en.resume());
    const mode = r > RIM_RADIUS ? 'rim' : 'vinyl';
    gesture.current = { mode, angle };
    if (mode === 'vinyl') deckActions.hold(id);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const { angle } = polar(e);
    let delta = angle - g.angle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    g.angle = angle;
    // Clockwise on screen is forward play, as on the real record.
    const seconds = delta / (2 * Math.PI) / RPS;
    const deck = engineNow()?.decks[id];
    if (g.mode === 'vinyl') deck?.handMove(seconds);
    else deck?.nudge(seconds * RIM_GEARING);
  };

  const onPointerEnd = () => {
    if (gesture.current?.mode === 'vinyl' || useDecks.getState()[id].held) deckActions.release(id);
    gesture.current = null;
  };

  return (
    <div
      ref={surface}
      className="platter-zone"
      data-testid={`platter-${id}`}
      data-tour={`platter-${id}`}
      data-tip="Record: press to hold it still and drag to move it. Drag the outer ring for a gentle nudge."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <div className="platter" ref={(el) => void (frames.current.platter = el)} data-testid={`platter-disc-${id}`} />
      <svg className="strobe" viewBox="0 0 200 200" aria-hidden="true">
        {[99, 96.7, 94.4, 92.1].map((r, i) => (
          <circle
            key={r}
            ref={(el) => void (frames.current.strobe[i] = el)}
            cx="100" cy="100" r={r}
            fill="none" stroke="currentColor" strokeWidth="1.5"
            strokeDasharray={`0.8 ${((2 * Math.PI * r) / 180 - 0.8).toFixed(3)}`}
            style={{ transformOrigin: '100px 100px' }}
          />
        ))}
      </svg>
      <div className="slipmat" />
      {hasRecord && (
        <div className={`record record-${style}`} ref={(el) => void (frames.current.record = el)} data-testid={`record-${id}`}>
          {style === 'picture' && artwork && <img className="record-picture" src={artwork} alt="" draggable={false} />}
          {style === 'standard' && (
            <div className="record-label">
              {artwork && <img src={artwork} alt="" draggable={false} />}
            </div>
          )}
          <span className="record-sticker" />
        </div>
      )}
      <div className="spindle" />
    </div>
  );
}
