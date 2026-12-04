import { useState } from 'react';
import type { DragEvent } from 'react';
import { getEngine } from '../../audio/AudioEngine';
import { bridgeInstalled } from '../../library/bandcampBridge';
import { BandcampDiscovery, embedUrl } from '../../library/CatalogueAdapters';
import { useEffectiveAssist } from '../../stores/academyStore';
import { deckActions } from '../../stores/deckStore';
import { useSettings } from '../../stores/settingsStore';
import { useLibrary } from '../../stores/libraryStore';
import type { DeckId, Track } from '../../types';
import { TRACK_DRAG_TYPE } from '../Turntable/Turntable';
import { SleeveImage } from './SleeveImage';

type Props = { track: Track; compact?: boolean; extra?: React.ReactNode };

export function RecordCard({ track, compact, extra }: Props) {
  const personalAssist = useSettings((s) => s.assist);
  const showBpm = useEffectiveAssist(personalAssist).bpm;
  const favourites = useLibrary((s) => s.favourites);
  const bookmarks = useLibrary((s) => s.bookmarks);
  const queue = useLibrary((s) => s.queue);
  const toggleFavourite = useLibrary((s) => s.toggleFavourite);
  const toggleBookmark = useLibrary((s) => s.toggleBookmark);
  const toggleQueue = useLibrary((s) => s.toggleQueue);
  const [preview, setPreview] = useState(false);
  const favourite = favourites.includes(track.id);
  const bookmarked = bookmarks.includes(track.id);
  const queued = queue.includes(track.id);
  const purchaseUrl = BandcampDiscovery.getPurchaseUrl?.(track) ?? null;
  const steerable = !track.playable && bridgeInstalled() && !!track.embedAlbumId;

  const onDragStart = (e: DragEvent) => {
    e.dataTransfer.setData(TRACK_DRAG_TYPE, track.id);
    e.dataTransfer.effectAllowed = 'copy';
  };
  const load = (id: DeckId) => {
    void getEngine().then((en) => en.resume());
    void deckActions.load(id, track.id);
  };

  return (
    <article className={`sleeve-card ${compact ? 'sleeve-compact' : ''}`} data-testid={`card-${track.id}`} data-playable={track.playable}>
      <div className="sleeve-art" draggable={track.playable} onDragStart={track.playable ? onDragStart : undefined} data-tip={track.playable ? 'Drag this sleeve onto a turntable.' : undefined}>
        <SleeveImage track={track} />
        <span className={`avail ${track.playable ? 'avail-yes' : 'avail-no'}`}>{track.playable ? 'Mix-ready' : 'Link only'}</span>
      </div>
      <div className="sleeve-text">
        <strong title={track.title}>{track.title}</strong>
        <span title={track.artist}>{track.artist}</span>
        {!compact && track.label && <span className="sleeve-small">{[track.label, track.year].filter(Boolean).join(', ')}</span>}
        <span className="sleeve-small">{track.genres.join(', ')}{showBpm && track.playable && track.originalBpm ? `, ${track.originalBpm.toFixed(track.source === 'user-import' ? 1 : 0)} BPM` : ''}</span>
      </div>
      {track.playable ? (
        <div className="sleeve-actions">
          <button type="button" className="ink-btn" aria-label={`Load ${track.title} to Deck A`} data-testid={`load-A-${track.id}`} onClick={() => load('A')}>A</button>
          <button type="button" className="ink-btn" aria-label={`Load ${track.title} to Deck B`} data-testid={`load-B-${track.id}`} onClick={() => load('B')}>B</button>
          <button type="button" className="ink-btn ink-quiet" aria-label={favourite ? `Remove ${track.title} from favourites` : `Add ${track.title} to favourites`} aria-pressed={favourite} onClick={() => toggleFavourite(track.id)}>{favourite ? '★' : '☆'}</button>
          <button type="button" className="ink-btn ink-quiet" aria-label={queued ? `Take ${track.title} off the queue` : `Add ${track.title} to the queue`} aria-pressed={queued} data-tip="Add to the mixing queue." onClick={() => toggleQueue(track.id)}>{queued ? '✓' : '+'}</button>
        </div>
      ) : (
        <>
          <p className="sleeve-small">{steerable ? "Tempo control through Bandcamp's player" : 'Available for mixing: no'}</p>
          <div className="sleeve-actions">
            {steerable && (
              <>
                <button type="button" className="ink-btn" aria-label={`Load ${track.title} to Deck A`} data-testid={`load-A-${track.id}`} onClick={() => load('A')}>A</button>
                <button type="button" className="ink-btn" aria-label={`Load ${track.title} to Deck B`} data-testid={`load-B-${track.id}`} onClick={() => load('B')}>B</button>
              </>
            )}
            {track.embedAlbumId && (
              <button type="button" className="ink-btn" aria-expanded={preview} data-testid={`preview-${track.id}`} onClick={() => setPreview(!preview)}>
                {preview ? 'Close preview' : 'Preview'}
              </button>
            )}
            {purchaseUrl && (
              <a className="ink-btn ink-solid" href={purchaseUrl} target="_blank" rel="noreferrer" data-testid={`buy-${track.id}`}>Buy on Bandcamp</a>
            )}
            <button type="button" className="ink-btn ink-quiet" aria-pressed={bookmarked} aria-label={bookmarked ? `Remove bookmark for ${track.title}` : `Bookmark ${track.title}`} onClick={() => toggleBookmark(track.id)}>{bookmarked ? '★' : '☆'}</button>
          </div>
          {preview && track.embedAlbumId && (
            <iframe
              className="bc-embed"
              title={`Bandcamp preview of ${track.title}`}
              src={embedUrl(track.embedAlbumId, 'large', track.embedType)}
              loading="lazy"
              seamless
            />
          )}
        </>
      )}
      {extra}
    </article>
  );
}
