import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DISCOVERY_TRACKS, trackFromRelease } from '../library/CatalogueAdapters';
import { allTracks, deleteTrack, saveTrack } from '../library/db';
import { FIXTURE_TRACKS } from '../library/fixtures';
import { importFile } from '../library/FileImporter';
import { selectRandomPair } from '../library/RandomSelector';
import type { RandomMode } from '../library/RandomSelector';
import type { Track } from '../types';
import { useUi } from './uiStore';

export type CustomCrate = { id: string; name: string; trackIds: string[] };

type LibraryState = {
  imports: Track[];
  favourites: string[];
  bookmarks: string[];
  recent: string[];
  queue: string[];
  crates: CustomCrate[];
  pairHistory: string[];
  importing: { name: string; stage: string } | null;
  hydrate: () => Promise<void>;
  importFiles: (files: File[]) => Promise<Track[]>;
  addRelease: (release: unknown) => Promise<void>;
  removeImport: (id: string) => Promise<void>;
  updateTrack: (track: Track) => Promise<void>;
  toggleFavourite: (id: string) => void;
  toggleBookmark: (id: string) => void;
  noteRecent: (id: string) => void;
  toggleQueue: (id: string) => void;
  createCrate: (name: string) => void;
  deleteCrate: (id: string) => void;
  toggleInCrate: (crateId: string, trackId: string) => void;
  surprise: (mode: RandomMode) => [Track, Track] | null;
};

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);


export function findTrack(id: string): Track | undefined {
  return (
    FIXTURE_TRACKS.find((t) => t.id === id) ??
    useLibrary.getState().imports.find((t) => t.id === id) ??
    DISCOVERY_TRACKS.find((t) => t.id === id)
  );
}

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      imports: [],
      favourites: [],
      bookmarks: [],
      recent: [],
      queue: [],
      crates: [],
      pairHistory: [],
      importing: null,
      hydrate: async () => {
        const stored = await allTracks().catch(() => []);
        set({ imports: stored.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0)) });
      },
      importFiles: async (files) => {
        const added: Track[] = [];
        for (const file of files) {
          set({ importing: { name: file.name, stage: 'Starting' } });
          const result = await importFile(file, (stage) => set({ importing: { name: file.name, stage } }));
          if ('track' in result) {
            added.push(result.track);
            set((s) => ({ imports: [result.track, ...s.imports] }));
            const confidence = result.track.analysisConfidence ?? 0;
            useUi.getState().showToast(
              confidence < 0.3
                ? `Added ${result.track.title}. The tempo reading is unsure, so check it in My Crate.`
                : `Added ${result.track.title} to your crate.`,
            );
          } else {
            useUi.getState().showToast(`${result.fileName}: ${result.error}`, 'error');
          }
        }
        set({ importing: null });
        return added;
      },
      addRelease: async (release) => {
        const track = trackFromRelease(release);
        if (!track) return;
        if (findTrack(track.id)) {
          useUi.getState().showToast(`${track.title} is already in your crate.`);
          return;
        }
        await saveTrack(track);
        set((s) => ({ imports: [track, ...s.imports] }));
        useUi.getState().showToast(`Added ${track.title} to your crate.`);
      },
      removeImport: async (id) => {
        const track = get().imports.find((t) => t.id === id);
        if (track) await deleteTrack(track);
        set((s) => ({ imports: s.imports.filter((t) => t.id !== id), queue: s.queue.filter((x) => x !== id), recent: s.recent.filter((x) => x !== id) }));
      },
      updateTrack: async (track) => {
        await saveTrack(track);
        set((s) => ({ imports: s.imports.map((t) => (t.id === track.id ? track : t)) }));
      },
      toggleFavourite: (id) => set((s) => ({ favourites: toggle(s.favourites, id) })),
      toggleBookmark: (id) => set((s) => ({ bookmarks: toggle(s.bookmarks, id) })),
      noteRecent: (id) => set((s) => ({ recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 24) })),
      toggleQueue: (id) => set((s) => ({ queue: toggle(s.queue, id) })),
      createCrate: (name) => set((s) => ({ crates: [...s.crates, { id: `crate-${Date.now()}`, name, trackIds: [] }] })),
      deleteCrate: (id) => set((s) => ({ crates: s.crates.filter((c) => c.id !== id) })),
      toggleInCrate: (crateId, trackId) =>
        set((s) => ({ crates: s.crates.map((c) => (c.id === crateId ? { ...c, trackIds: toggle(c.trackIds, trackId) } : c)) })),
      surprise: (mode) => {
        const s = get();
        const pair = selectRandomPair(s.imports.filter((t) => t.playable), mode, s.pairHistory);
        if (pair) set({ pairHistory: [...pair.map((t) => t.id), ...s.pairHistory].slice(0, 12) });
        return pair;
      },
    }),
    {
      name: 'vinyl-library',
      partialize: (s) => ({ favourites: s.favourites, bookmarks: s.bookmarks, recent: s.recent, queue: s.queue, crates: s.crates, pairHistory: s.pairHistory }),
    },
  ),
);
