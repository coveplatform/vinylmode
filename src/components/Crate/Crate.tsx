import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getEngine } from '../../audio/AudioEngine';
import { DISCOVERY_TRACKS, bandcampSearchUrl, embedUrl } from '../../library/CatalogueAdapters';
import { IMPORT_ACCEPT } from '../../library/FileImporter';
import { RANDOM_MODES } from '../../library/RandomSelector';
import type { RandomMode } from '../../library/RandomSelector';
import { useEffectiveAssist } from '../../stores/academyStore';
import { deckActions } from '../../stores/deckStore';
import { useLibrary } from '../../stores/libraryStore';
import { useSettings } from '../../stores/settingsStore';
import { useUi } from '../../stores/uiStore';
import type { Difficulty, Track } from '../../types';
import { GENRE_ORDER } from '../../library/genres';
import { CrateSheet } from './CrateSheet';
import { CrateSleeve } from './CrateSleeve';

export type CrateFilters = { query: string; genre: string; bpmMin: string; bpmMax: string; difficulty: '' | Difficulty };

export const NO_FILTERS: CrateFilters = { query: '', genre: '', bpmMin: '', bpmMax: '', difficulty: '' };

export function filterTracks(tracks: Track[], f: CrateFilters): Track[] {
  const q = f.query.trim().toLowerCase();
  const min = Number(f.bpmMin) || 0;
  const max = Number(f.bpmMax) || Infinity;
  return tracks.filter((t) => {
    if (q && ![t.artist, t.title, t.label ?? '', t.releaseTitle ?? ''].some((v) => v.toLowerCase().includes(q))) return false;
    if (f.genre && !t.genres.includes(f.genre)) return false;
    if ((min || max !== Infinity) && (!t.originalBpm || t.originalBpm < min || t.originalBpm > max)) return false;
    if (f.difficulty && t.difficulty !== f.difficulty) return false;
    return true;
  });
}

export function CrateFilterBar({ filters, setFilters, genres, hideSearch, linkOnly }: { filters: CrateFilters; setFilters: (f: CrateFilters) => void; genres: string[]; hideSearch?: boolean; linkOnly?: boolean }) {
  const set = (patch: Partial<CrateFilters>) => setFilters({ ...filters, ...patch });
  const personalAssist = useSettings((s) => s.assist);
  const showBpm = useEffectiveAssist(personalAssist).bpm && !linkOnly;
  return (
    <div className="filter-bar" role="search">
      {!hideSearch && <input type="search" placeholder="Search artist, title or label" aria-label="Search records" value={filters.query} data-testid="crate-search" onChange={(e) => set({ query: e.target.value })} />}
      <select aria-label="Filter by genre" value={filters.genre} onChange={(e) => set({ genre: e.target.value })}>
        <option value="">All genres</option>
        {genres.map((g) => <option key={g}>{g}</option>)}
      </select>
      {showBpm && (
        <label className="bpm-range">
          BPM
          <input type="number" inputMode="numeric" min={60} max={200} aria-label="Lowest BPM" value={filters.bpmMin} onChange={(e) => set({ bpmMin: e.target.value })} />
          <span aria-hidden="true">to</span>
          <input type="number" inputMode="numeric" min={60} max={200} aria-label="Highest BPM" value={filters.bpmMax} onChange={(e) => set({ bpmMax: e.target.value })} />
        </label>
      )}
      {!linkOnly && <select aria-label="Filter by practice difficulty" value={filters.difficulty} onChange={(e) => set({ difficulty: e.target.value as CrateFilters['difficulty'] })}>
        <option value="">Any difficulty</option>
        <option value="beginner">Beginner</option>
        <option value="intermediate">Intermediate</option>
        <option value="advanced">Advanced</option>
      </select>}
    </div>
  );
}

export function ImportButton({ label = 'Import music' }: { label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const importFiles = useLibrary((s) => s.importFiles);
  return (
    <>
      <button type="button" className="ink-btn" onClick={() => input.current?.click()}>{label}</button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={IMPORT_ACCEPT}
        data-testid="import-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void importFiles(files);
        }}
      />
    </>
  );
}

export function SurpriseMenu() {
  const surprise = useLibrary((s) => s.surprise);
  const showToast = useUi((s) => s.showToast);
  const [open, setOpen] = useState(false);

  const pick = (mode: RandomMode) => {
    setOpen(false);
    const pair = surprise(mode);
    if (!pair) {
      showToast('Import at least two Bandcamp downloads that suit this setting first.', 'error');
      return;
    }
    void getEngine().then((e) => e.resume());
    void deckActions.load('A', pair[0].id);
    void deckActions.load('B', pair[1].id);
    showToast(`Loaded ${pair[0].title} and ${pair[1].title}. Tempo is yours to match.`);
  };

  return (
    <div className="surprise">
      <button type="button" className="ink-btn ink-solid" aria-expanded={open} data-testid="surprise" onClick={() => setOpen(!open)}>Surprise me</button>
      {open && (
        <ul className="surprise-menu">
          {RANDOM_MODES.map((m) => (
            <li key={m.id}>
              <button type="button" data-testid={`surprise-${m.id}`} onClick={() => pick(m.id)}>
                <strong>{m.label}</strong>
                <span>{m.description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Group = { name: string; tracks: Track[] };

/** Sorts records for the shelf: your imports, then genre by genre. */
function groupTracks(tracks: Track[]): Group[] {
  const groups: Group[] = [];
  const imports = tracks.filter((t) => t.source === 'user-import');
  if (imports.length) groups.push({ name: 'Your imports', tracks: imports });
  const rest = tracks.filter((t) => t.source !== 'user-import');
  for (const name of ['Added', ...GENRE_ORDER]) {
    const inGenre = rest.filter((t) => t.genres[0] === name);
    if (inGenre.length) groups.push({ name, tracks: inGenre });
  }
  return groups;
}

/** The shelf of records under the decks. */
export function Crate() {
  const imports = useLibrary((s) => s.imports);
  const importing = useLibrary((s) => s.importing);
  const personalAssist = useSettings((s) => s.assist);
  const showBpm = useEffectiveAssist(personalAssist).bpm;
  const [filters, setFilters] = useState(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const [previewing, setPreviewing] = useState<Track | null>(null);
  const [expanded, setExpanded] = useState(false);
  const collapse = useCallback(() => setExpanded(false), []);
  const tracks = useMemo(() => [...imports, ...DISCOVERY_TRACKS], [imports]);
  const genres = useMemo(() => [...new Set(tracks.flatMap((t) => t.genres))].sort(), [tracks]);
  const shown = useMemo(() => filterTracks(tracks, filters), [tracks, filters]);
  const ordered = useMemo(() => groupTracks(shown).flatMap((g) => g.tracks), [shown]);
  const shelves = useMemo(() => groupTracks(tracks).map((g) => g.name).filter((n) => n !== 'Your imports'), [tracks]);
  const active = [filters.genre, filters.bpmMin || filters.bpmMax, filters.difficulty].filter(Boolean).length;

  // The wheel flips through the crate.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const tools = (
    <div className="crate-tools">
      <div className="crate-genres" role="group" aria-label="Genres">
        <button type="button" className="crate-divider" aria-pressed={!filters.genre} onClick={() => setFilters({ ...filters, genre: '' })}>All</button>
        {shelves.map((name) => (
          <button
            key={name}
            type="button"
            className="crate-divider"
            aria-pressed={filters.genre === name}
            data-testid={`divider-${name}`}
            onClick={() => setFilters({ ...filters, genre: filters.genre === name ? '' : name })}
          >
            {name}
          </button>
        ))}
      </div>
      {importing && <span className="import-status" role="status">{importing.stage}: {importing.name}</span>}
      <div className="crate-actions">
        <button type="button" className="ink-btn" aria-expanded={expanded} data-testid="crate-expand" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Collapse' : 'Expand'}
        </button>
        <SurpriseMenu />
        <ImportButton label="Import" />
        <div className="crate-filter-wrap">
          <button type="button" className="ink-btn" aria-expanded={filtersOpen} data-testid="crate-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            {active ? `Filters (${active})` : 'Filters'}
          </button>
          {filtersOpen && (
            <div className="crate-filter-pop">
              <CrateFilterBar filters={filters} setFilters={setFilters} genres={genres} hideSearch />
              <button type="button" className="ink-btn ink-quiet" onClick={() => setFilters({ ...NO_FILTERS, query: filters.query })}>Clear filters</button>
            </div>
          )}
        </div>
      </div>
      <input
        className="crate-search"
        type="search"
        placeholder="Search"
        aria-label="Search records"
        value={filters.query}
        data-testid="crate-search"
        onChange={(e) => setFilters({ ...filters, query: e.target.value })}
      />
      <a
        className="crate-bandcamp"
        href={bandcampSearchUrl(filters.query)}
        target="_blank"
        rel="noreferrer"
        data-testid="bandcamp-search"
        data-tip="Opens Bandcamp's search in a new tab. With the add-on, press Add to Vinyl on any release to bring it here."
      >
        Search Bandcamp
      </a>
    </div>
  );

  return (
    <section className="crate-dock" aria-label="Your crate" data-testid="crate" data-tour="crate">
      {!expanded && tools}

      <div className="crate-row" ref={row} tabIndex={-1}>
        {ordered.map((t) => <CrateSleeve key={t.id} track={t} showBpm={showBpm} onPreview={setPreviewing} />)}
        {shown.length === 0 && <p className="crate-empty">No records match. Clear the search, import a file or search Bandcamp.</p>}
      </div>

      <CrateSheet open={expanded} tracks={ordered} showBpm={showBpm} tools={tools} onClose={collapse} onPreview={setPreviewing} />

      {previewing?.embedAlbumId && (
        <div className="crate-preview" data-testid="crate-preview">
          <iframe title={`Bandcamp preview of ${previewing.title}`} src={embedUrl(previewing.embedAlbumId, 'large', previewing.embedType)} seamless />
          <button type="button" className="ink-btn ink-quiet" onClick={() => setPreviewing(null)}>Close preview</button>
        </div>
      )}
    </section>
  );
}
