import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { Track } from '../types';

interface VinylDB extends DBSchema {
  tracks: { key: string; value: Track };
  blobs: { key: string; value: Blob };
}

let dbPromise: Promise<IDBPDatabase<VinylDB>> | null = null;

function db(): Promise<IDBPDatabase<VinylDB>> {
  dbPromise ??= openDB<VinylDB>('vinyl', 1, {
    upgrade(database) {
      database.createObjectStore('tracks', { keyPath: 'id' });
      database.createObjectStore('blobs');
    },
  });
  return dbPromise;
}

export async function saveTrack(track: Track, audio?: Blob, artwork?: Blob): Promise<void> {
  const d = await db();
  const tx = d.transaction(['tracks', 'blobs'], 'readwrite');
  await tx.objectStore('tracks').put(track);
  if (audio && track.audioAssetId) await tx.objectStore('blobs').put(audio, track.audioAssetId);
  if (artwork && track.artworkStorageKey) await tx.objectStore('blobs').put(artwork, track.artworkStorageKey);
  await tx.done;
}

export async function allTracks(): Promise<Track[]> {
  return (await db()).getAll('tracks');
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  return (await db()).get('blobs', key);
}

export async function deleteTrack(track: Track): Promise<void> {
  const d = await db();
  const tx = d.transaction(['tracks', 'blobs'], 'readwrite');
  await tx.objectStore('tracks').delete(track.id);
  if (track.audioAssetId) await tx.objectStore('blobs').delete(track.audioAssetId);
  if (track.artworkStorageKey) await tx.objectStore('blobs').delete(track.artworkStorageKey);
  await tx.done;
}

export type StorageUse = { used: number; quota: number; persisted: boolean };

export async function storageUse(): Promise<StorageUse | null> {
  if (!navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  const persisted = (await navigator.storage.persisted?.()) ?? false;
  return { used: usage, quota, persisted };
}

/** Asks the browser not to evict the collection. The answer may be no. */
export async function requestPersistence(): Promise<void> {
  await navigator.storage?.persist?.().catch(() => false);
}
