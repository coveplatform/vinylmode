import { memo, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { getEngine } from '../../audio/AudioEngine';
import { bridgeInstalled } from '../../library/bandcampBridge';
import { BandcampDiscovery } from '../../library/CatalogueAdapters';
import { deckActions, useDecks } from '../../stores/deckStore';
import { useLibrary } from '../../stores/libraryStore';
import type { DeckId, Track } from '../../types';
import { SleeveImage } from '../RecordCard/SleeveImage';

const clock = (seconds?: number) =>
  seconds ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '';

function Row({ track, showBpm, onPreview }: { track: Track; showBpm: boolean; onPreview: (track: Track) => void }) {
  const removeImport = useLibrary((s) => s.removeImport);
  const onA = useDecks((s) => s.A.track?.id === track.id);
  const onB = useDecks((s) => s.B.track?.id === track.id);
  const purchaseUrl = BandcampDiscovery.getPurchaseUrl?.(track) ?? null;
  const loadable = track.playable || (bridgeInstalled() && !!track.embedAlbumId);
  const load = (id: DeckId) => {
    void getEngine().then((en) => en.resume());
    void deckActions.load(id, track.id);
  };
  const bpm = showBpm && track.originalBpm ? track.originalBpm.toFixed(track.source === 'user-import' ? 1 : 0) : '';
  return (
    <tr data-testid={`row-${track.id}`}>
      <td className="sheet-art"><SleeveImage track={track} /></td>
      <td className="sheet-title"><strong>{track.title}</strong>{(onA || onB) && <span className="sheet-on"> on {onA && onB ? 'A and B' : onA ? 'A' : 'B'}</span>}</td>
      <td>{track.artist}</td>
      <td className="sheet-wide">{track.label}</td>
      <td>{track.genres.join(', ')}</td>
      <td className="sheet-wide">{track.year}</td>
      <td className="sheet-wide">{clock(track.durationSeconds)}</td>
      <td>{bpm}</td>
      <td className="sheet-actions">
        {loadable && (
          <>
            <button type="button" aria-label={`Load ${track.title} to Deck A`} onClick={() => load('A')}>A</button>
            <button type="button" aria-label={`Load ${track.title} to Deck B`} onClick={() => load('B')}>B</button>
          </>
        )}
        {!track.playable && track.embedAlbumId && <button type="button" onClick={() => onPreview(track)}>Preview</button>}
        {purchaseUrl && <a href={purchaseUrl} target="_blank" rel="noreferrer">Buy</a>}
        {track.addedAt && <button type="button" onClick={() => void removeImport(track.id)}>Remove</button>}
      </td>
    </tr>
  );
}

const RecordRow = memo(Row);

type Props = { open: boolean; tracks: Track[]; showBpm: boolean; tools: ReactNode; onClose: () => void; onPreview: (track: Track) => void };

/** The whole crate as a list, sliding up over the decks. The decks keep playing underneath. */
export function CrateSheet({ open, tracks, showBpm, tools, onClose, onPreview }: Props) {
  // Rows stay until the sheet has finished sliding away.
  const [rows, setRows] = useState(false);
  if (open && !rows) setRows(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div
      className="crate-sheet"
      data-open={open}
      role="dialog"
      aria-label="All records"
      aria-hidden={!open}
      data-testid="crate-sheet"
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && !open) setRows(false);
      }}
    >
      {open && tools}
      <div className="crate-sheet-scroll">
        {rows && (
          <table className="crate-table">
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Sleeve</span></th>
                <th scope="col">Title</th>
                <th scope="col">Artist</th>
                <th scope="col" className="sheet-wide">Label</th>
                <th scope="col">Genre</th>
                <th scope="col" className="sheet-wide">Year</th>
                <th scope="col" className="sheet-wide">Length</th>
                <th scope="col">{showBpm ? 'BPM' : ''}</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {tracks.map((t) => <RecordRow key={t.id} track={t} showBpm={showBpm} onPreview={onPreview} />)}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
