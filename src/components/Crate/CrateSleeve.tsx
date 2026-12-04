import { memo, useEffect, useRef } from 'react';
import type { DragEvent, PointerEvent } from 'react';
import { getEngine } from '../../audio/AudioEngine';
import { bridgeInstalled } from '../../library/bandcampBridge';
import { BandcampDiscovery } from '../../library/CatalogueAdapters';
import { deckActions, useDecks } from '../../stores/deckStore';
import { useLibrary } from '../../stores/libraryStore';
import type { DeckId, Track } from '../../types';
import { SleeveImage } from '../RecordCard/SleeveImage';
import { TRACK_DRAG_TYPE } from '../Turntable/Turntable';

type Props = { track: Track; showBpm: boolean; onPreview: (track: Track) => void };

/** One sleeve on the shelf. Hovering slides its record out. */
function Sleeve({ track, showBpm, onPreview }: Props) {
  const favourite = useLibrary((s) => s.favourites.includes(track.id));
  const queued = useLibrary((s) => s.queue.includes(track.id));
  const toggleFavourite = useLibrary((s) => s.toggleFavourite);
  const toggleQueue = useLibrary((s) => s.toggleQueue);
  const bookmarked = useLibrary((s) => s.bookmarks.includes(track.id));
  const toggleBookmark = useLibrary((s) => s.toggleBookmark);
  const purchaseUrl = BandcampDiscovery.getPurchaseUrl?.(track) ?? null;
  const steerable = !track.playable && bridgeInstalled() && !!track.embedAlbumId;
  const onA = useDecks((s) => s.A.track?.id === track.id);
  const onB = useDecks((s) => s.B.track?.id === track.id);
  const deckLabel = onA && onB ? 'On A and B' : onA ? 'On A' : onB ? 'On B' : '';
  const bpm = showBpm && track.originalBpm ? track.originalBpm.toFixed(track.source === 'user-import' ? 1 : 0) : null;

  const onDragStart = (e: DragEvent) => {
    e.dataTransfer.setData(TRACK_DRAG_TYPE, track.id);
    e.dataTransfer.effectAllowed = 'copy';
  };
  const load = (id: DeckId) => {
    void getEngine().then((en) => en.resume());
    void deckActions.load(id, track.id);
  };

  // Phones have no drag and drop, so a finger drag is done by hand: slide a sleeve
  // up off the shelf and drop it on a deck. Sideways still scrolls the shelf.
  const touch = useRef<{ x: number; y: number; ghost: HTMLElement | null; target: HTMLElement | null } | null>(null);
  const canLoad = track.playable || steerable;
  const deckUnder = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-deck-drop]') ?? null;
  const endTouch = (drop: boolean) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    t.ghost?.remove();
    t.target?.removeAttribute('data-drop-target');
    document.body.classList.remove('touch-dragging');
    const id = t.target?.dataset.deckDrop as DeckId | undefined;
    if (drop && t.ghost && id) {
      load(id);
      navigator.vibrate?.(10);
    }
  };
  // Once a sleeve is lifted, the shelf must not scroll under it: a scroll left gliding
  // would swallow the next tap. Only a native, non-passive listener can stop it.
  const sleeveRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = sleeveRef.current;
    if (!el) return;
    const hold = (e: TouchEvent) => {
      const t = touch.current;
      const finger = e.touches[0];
      if (!t || !finger || !e.cancelable) return;
      const dx = finger.clientX - t.x;
      const dy = finger.clientY - t.y;
      // Heading up rather than sideways: this is a lift, so the shelf stays put from the first move.
      if (t.ghost || (dy < -2 && Math.abs(dy) > Math.abs(dx))) e.preventDefault();
    };
    el.addEventListener('touchmove', hold, { passive: false });
    return () => el.removeEventListener('touchmove', hold);
  }, []);
  const onTouchDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch' || !canLoad) return;
    touch.current = { x: e.clientX, y: e.clientY, ghost: null, target: null };
  };
  const onTouchMove = (e: PointerEvent<HTMLElement>) => {
    const t = touch.current;
    if (!t || e.pointerType !== 'touch') return;
    if (!t.ghost) {
      const dx = e.clientX - t.x;
      const dy = e.clientY - t.y;
      // Only an upward slide picks the sleeve up.
      if (dy > -12 || Math.abs(dy) < Math.abs(dx)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const art = e.currentTarget.querySelector('.sleeve-art') ?? e.currentTarget;
      const ghost = art.cloneNode(true) as HTMLElement;
      ghost.classList.add('sleeve-ghost');
      document.body.appendChild(ghost);
      document.body.classList.add('touch-dragging');
      t.ghost = ghost;
    }
    t.ghost.style.transform = `translate(${e.clientX - 36}px, ${e.clientY - 36}px)`;
    const target = deckUnder(e.clientX, e.clientY);
    if (target !== t.target) {
      t.target?.removeAttribute('data-drop-target');
      target?.setAttribute('data-drop-target', '');
      t.target = target;
    }
  };

  return (
    <article
      ref={sleeveRef}
      className="crate-sleeve"
      data-testid={`card-${track.id}`}
      onPointerDown={onTouchDown}
      onPointerMove={onTouchMove}
      onPointerUp={() => endTouch(true)}
      onPointerCancel={() => endTouch(false)}
    >
      <div
        className="sleeve-art"
        draggable={canLoad}
        onDragStart={canLoad ? onDragStart : undefined}
        data-tip={track.playable || steerable ? 'Drag this sleeve onto a deck (on a phone, slide it up), or press A or B.' : 'Bandcamp link only. Buy it and import the download to mix it.'}>
        <span className="sleeve-disc" aria-hidden="true" />
        <SleeveImage track={track} />
      </div>
      {deckLabel && <span className="on-deck">{deckLabel}</span>}
      {track.playable ? (
        <>
          <div className="sleeve-marks">
            <button type="button" aria-label={favourite ? `Remove ${track.title} from favourites` : `Add ${track.title} to favourites`} aria-pressed={favourite} onClick={() => toggleFavourite(track.id)}>{favourite ? '★' : '☆'}</button>
            <button type="button" aria-label={queued ? `Take ${track.title} off the queue` : `Add ${track.title} to the queue`} aria-pressed={queued} onClick={() => toggleQueue(track.id)}>{queued ? '✓' : '+'}</button>
          </div>
          <div className="sleeve-load">
            <button type="button" aria-label={`Load ${track.title} to Deck A`} data-testid={`load-A-${track.id}`} onClick={() => load('A')}>A</button>
            <button type="button" aria-label={`Load ${track.title} to Deck B`} data-testid={`load-B-${track.id}`} onClick={() => load('B')}>B</button>
          </div>
        </>
      ) : (
        <>
          <div className="sleeve-marks">
            <button type="button" aria-label={bookmarked ? `Remove bookmark for ${track.title}` : `Bookmark ${track.title}`} aria-pressed={bookmarked} onClick={() => toggleBookmark(track.id)}>{bookmarked ? '★' : '☆'}</button>
          </div>
          <div className="sleeve-load sleeve-links">
            {steerable ? (
              <>
                <button type="button" aria-label={`Load ${track.title} to Deck A`} data-testid={`load-A-${track.id}`} onClick={() => load('A')}>A</button>
                <button type="button" aria-label={`Load ${track.title} to Deck B`} data-testid={`load-B-${track.id}`} onClick={() => load('B')}>B</button>
              </>
            ) : (
              <button type="button" data-testid={`preview-${track.id}`} onClick={() => onPreview(track)}>Preview</button>
            )}
            {purchaseUrl && <a href={purchaseUrl} target="_blank" rel="noreferrer" data-testid={`buy-${track.id}`}>Buy</a>}
          </div>
        </>
      )}
      <div className="crate-sleeve-text">
        <strong title={track.title}>{track.title}</strong>
        <span title={track.artist}>{track.artist}</span>
        <span>{[track.genres[0], bpm && `${bpm} BPM`].filter(Boolean).join(', ')}</span>
      </div>
    </article>
  );
}

export const CrateSleeve = memo(Sleeve);
