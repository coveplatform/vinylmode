import { memo } from 'react';
import type { DragEvent } from 'react';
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

  return (
    <article className="crate-sleeve" data-testid={`card-${track.id}`}>
      <div className="sleeve-art" draggable={track.playable || steerable} onDragStart={track.playable || steerable ? onDragStart : undefined} data-tip={track.playable || steerable ? 'Drag this sleeve onto a turntable, or press A or B.' : 'Bandcamp link only. Buy it and import the download to mix it.'}>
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
