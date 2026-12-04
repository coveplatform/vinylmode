import { useMemo, useState } from 'react';
import { ImportButton, NO_FILTERS, CrateFilterBar, filterTracks } from '../components/Crate/Crate';
import { RecordCard } from '../components/RecordCard/RecordCard';
import { DISCOVERY_TRACKS } from '../library/CatalogueAdapters';
import { GENRE_ORDER } from '../library/genres';

export function ShopView() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const records = useMemo(() => filterTracks(DISCOVERY_TRACKS, filters), [filters]);

  const bins = GENRE_ORDER.map((genre) => ({ genre, records: records.filter((r) => r.genres.includes(genre)) })).filter((b) => b.records.length);

  return (
    <main className="shop page" data-testid="shop">
      <header className="page-head">
        <div>
          <h1>Record shop</h1>
          <p>Real releases on Bandcamp, with their own covers and previews. Mixing starts when you buy one: import the download and it goes straight in your crate.</p>
        </div>
        <ImportButton label="Import a purchase" />
      </header>
      <div className="shop-tools">
        <CrateFilterBar filters={filters} setFilters={setFilters} genres={GENRE_ORDER} linkOnly />
      </div>
      {bins.map((bin) => (
        <section key={bin.genre} className="bin" aria-label={bin.genre}>
          <h2 className="divider-tab">{bin.genre}</h2>
          <div className="bin-row">
            {bin.records.map((t) => <RecordCard key={t.id} track={t} />)}
          </div>
        </section>
      ))}
      {bins.length === 0 && <p className="crate-empty">Nothing in the racks matches. Clear your filters.</p>}
      <footer className="shop-foot">
        <p>Bandcamp audio cannot be loaded into the decks. Previews play in Bandcamp's own player, and purchases happen on Bandcamp.</p>
      </footer>
    </main>
  );
}
