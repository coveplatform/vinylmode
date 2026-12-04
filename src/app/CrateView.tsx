import { useEffect, useMemo, useState } from 'react';
import { buildBeatgrid } from '../audio/analysis/TempoAnalyzer';
import { CrateFilterBar, ImportButton, NO_FILTERS, filterTracks } from '../components/Crate/Crate';
import { RecordCard } from '../components/RecordCard/RecordCard';
import { DISCOVERY_TRACKS } from '../library/CatalogueAdapters';
import { storageUse } from '../library/db';
import type { StorageUse } from '../library/db';
import { useEffectiveAssist } from '../stores/academyStore';
import { useDecks } from '../stores/deckStore';
import { useLibrary } from '../stores/libraryStore';
import { useSettings } from '../stores/settingsStore';
import { useUi } from '../stores/uiStore';
import type { Track } from '../types';

function GridEditor({ track }: { track: Track }) {
  const updateTrack = useLibrary((s) => s.updateTrack);
  const [bpm, setBpm] = useState(String(track.originalBpm ?? 120));
  const [first, setFirst] = useState((track.beatPositionsSeconds?.[0] ?? 0).toFixed(3));
  const [downbeat, setDownbeat] = useState(0);
  const save = () => {
    const value = Number(bpm);
    if (!(value >= 40 && value <= 240)) {
      useUi.getState().showToast('Enter a tempo between 40 and 240 BPM.', 'error');
      return;
    }
    void updateTrack({
      ...track,
      originalBpm: value,
      ...buildBeatgrid(value, Number(first) || 0, track.durationSeconds ?? 0, downbeat),
    }).then(() => useUi.getState().showToast(`Saved the beatgrid for ${track.title}.`));
  };
  return (
    <div className="grid-editor">
      <label>BPM<input type="number" step="0.01" value={bpm} aria-label={`Tempo of ${track.title}`} onChange={(e) => setBpm(e.target.value)} /></label>
      <label>First beat (s)<input type="number" step="0.001" value={first} aria-label={`First beat of ${track.title}`} onChange={(e) => setFirst(e.target.value)} /></label>
      <label>Bar starts on beat
        <select value={downbeat} aria-label={`Bar start of ${track.title}`} onChange={(e) => setDownbeat(Number(e.target.value))}>
          {[0, 1, 2, 3].map((d) => <option key={d} value={d}>{d + 1}</option>)}
        </select>
      </label>
      <div className="grid-buttons">
        {(track.bpmCandidates ?? []).map((c) => (
          <button key={c} type="button" className="ink-btn ink-quiet" onClick={() => setBpm(c.toFixed(2))}>Use {c.toFixed(1)}</button>
        ))}
        <button type="button" className="ink-btn" onClick={save}>Save beatgrid</button>
      </div>
      {(track.analysisConfidence ?? 0) < 0.3 && <p className="sleeve-small">The tempo reading is unsure. Check it by ear.</p>}
    </div>
  );
}

function ImportExtra({ track }: { track: Track }) {
  const removeImport = useLibrary((s) => s.removeImport);
  const crates = useLibrary((s) => s.crates);
  const toggleInCrate = useLibrary((s) => s.toggleInCrate);
  const [edit, setEdit] = useState(false);
  const personalAssist = useSettings((s) => s.assist);
  const showBpm = useEffectiveAssist(personalAssist).bpm;
  const onDeck = useDecks((s) => s.A.track?.id === track.id || s.B.track?.id === track.id);
  return (
    <div className="import-extra">
      {crates.length > 0 && (
        <select aria-label={`Add ${track.title} to a crate`} value="" onChange={(e) => e.target.value && toggleInCrate(e.target.value, track.id)}>
          <option value="">Add to crate</option>
          {crates.map((c) => <option key={c.id} value={c.id}>{c.trackIds.includes(track.id) ? `Remove from ${c.name}` : c.name}</option>)}
        </select>
      )}
      {track.source === 'user-import' && (
        <>
          {showBpm && <button type="button" className="ink-btn ink-quiet" aria-expanded={edit} onClick={() => setEdit(!edit)}>Correct tempo</button>}
          <button type="button" className="ink-btn ink-quiet" disabled={onDeck} title={onDeck ? 'Take it off the deck first' : undefined} data-testid={`delete-${track.id}`} onClick={() => void removeImport(track.id)}>Delete</button>
        </>
      )}
      {edit && showBpm && <GridEditor track={track} />}
    </div>
  );
}

const bytes = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);

export function CrateView() {
  const imports = useLibrary((s) => s.imports);
  const favourites = useLibrary((s) => s.favourites);
  const bookmarks = useLibrary((s) => s.bookmarks);
  const recent = useLibrary((s) => s.recent);
  const queue = useLibrary((s) => s.queue);
  const crates = useLibrary((s) => s.crates);
  const createCrate = useLibrary((s) => s.createCrate);
  const deleteCrate = useLibrary((s) => s.deleteCrate);
  const importing = useLibrary((s) => s.importing);
  const [tab, setTab] = useState('all');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [crateName, setCrateName] = useState('');
  const [storage, setStorage] = useState<StorageUse | null>(null);

  useEffect(() => {
    void storageUse().then(setStorage).catch(() => setStorage(null));
  }, [imports]);

  const all = useMemo(() => [...imports, ...DISCOVERY_TRACKS.filter((t) => bookmarks.includes(t.id))], [imports, bookmarks]);
  const byIds = (ids: string[]) => ids.map((id) => all.find((t) => t.id === id)).filter((t): t is Track => !!t);
  const custom = crates.find((c) => c.id === tab);
  const tabTracks: Track[] = custom
    ? byIds(custom.trackIds)
    : tab === 'imports' ? imports
    : tab === 'favourites' ? byIds(favourites)
    : tab === 'bookmarks' ? all.filter((t) => t.source === 'external-discovery')
    : tab === 'recent' ? byIds(recent)
    : tab === 'queue' ? byIds(queue)
    : all;
  const shown = filterTracks(tabTracks, filters);
  const genres = [...new Set(all.flatMap((t) => t.genres))].sort();

  const tabs: Array<[string, string]> = [
    ['all', 'Everything'], ['imports', 'My imports'], ['favourites', 'Favourites'],
    ['bookmarks', 'Bandcamp bookmarks'], ['recent', 'Recently played'], ['queue', 'Mixing queue'],
    ...crates.map((c): [string, string] => [c.id, c.name]),
  ];

  return (
    <main className="my-crate page" data-testid="my-crate">
      <header className="page-head">
        <div>
          <h1>My crate</h1>
          <p>Your imported music stays in this browser. It is never uploaded.</p>
        </div>
        <div className="crate-head-tools">
          {importing && <span className="import-status" role="status">{importing.stage}: {importing.name}</span>}
          <ImportButton />
        </div>
      </header>
      <div className="tab-row" role="tablist" aria-label="Crate sections">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className="tab" data-testid={`tab-${id}`} onClick={() => setTab(id)}>{label}</button>
        ))}
        <form
          className="new-crate"
          onSubmit={(e) => {
            e.preventDefault();
            if (crateName.trim()) createCrate(crateName.trim());
            setCrateName('');
          }}
        >
          <input value={crateName} placeholder="New crate name" aria-label="New crate name" onChange={(e) => setCrateName(e.target.value)} />
          <button type="submit" className="ink-btn ink-quiet">Create</button>
        </form>
        {custom && <button type="button" className="ink-btn ink-quiet" onClick={() => { deleteCrate(custom.id); setTab('all'); }}>Delete this crate</button>}
      </div>
      <CrateFilterBar filters={filters} setFilters={setFilters} genres={genres} />
      <div className="bin-row bin-wrap">
        {shown.map((t) => <RecordCard key={t.id} track={t} compact extra={t.playable ? <ImportExtra track={t} /> : undefined} />)}
      </div>
      {shown.length === 0 && (
        <p className="crate-empty">
          {tab === 'imports' ? 'Nothing imported yet. Drop audio files anywhere on this page, or use Import music.' : 'This section is empty. Bookmark a release in the record shop, or import a download.'}
        </p>
      )}
      {storage && (
        <p className="storage-line" data-testid="storage-line">
          This site is using {bytes(storage.used)} of about {bytes(storage.quota)} browser storage{storage.persisted ? '.' : ', and the browser may clear it if space runs out.'} Delete records here to free space.
        </p>
      )}
    </main>
  );
}
