import { decodeFile } from '../../audio/AudioDecoder';
import type { DeckAudio } from '../../audio/DeckEngine';
import { renderRecipe } from '../../workers/client';
import type { Track } from '../../types';
import { getBlob } from '../db';
import discovery from '../discovery.json';
import { FIXTURE_TRACKS } from '../fixtures';

export type MusicSourceCapabilities = {
  canSearch: boolean;
  canPreviewExternally: boolean;
  canLoadIntoDeck: boolean;
  canPurchaseExternally: boolean;
  canProvideArtwork: boolean;
};

export interface MusicSourceAdapter {
  readonly name: string;
  readonly capabilities: MusicSourceCapabilities;
  getTrack(id: string): Promise<Track | null>;
  getPurchaseUrl?(track: Track): string | null;
  getPlayableAudio?(track: Track): Promise<DeckAudio | null>;
}

/** Records the application is allowed to play: here, its own practice pressings. */
export const LicensedCatalogue: MusicSourceAdapter = {
  name: 'Practice pressings',
  capabilities: { canSearch: true, canPreviewExternally: false, canLoadIntoDeck: true, canPurchaseExternally: false, canProvideArtwork: true },
  async getTrack(id) {
    return FIXTURE_TRACKS.find((t) => t.id === id) ?? null;
  },
  async getPlayableAudio(track) {
    if (track.source !== 'practice-fixture' || !track.audioAssetId) return null;
    return renderRecipe(track.audioAssetId);
  },
};

/** Music the user imported. It lives in this browser only. */
export const LocalCatalogue: MusicSourceAdapter = {
  name: 'Your imports',
  capabilities: { canSearch: true, canPreviewExternally: false, canLoadIntoDeck: true, canPurchaseExternally: false, canProvideArtwork: true },
  async getTrack() {
    return null;
  },
  async getPlayableAudio(track) {
    if (track.source !== 'user-import' || !track.audioAssetId) return null;
    const blob = await getBlob(track.audioAssetId);
    if (!blob) throw new Error('The audio for this record is no longer in browser storage. Import the file again.');
    return decodeFile(blob, `file.${track.fileFormat ?? 'mp3'}`);
  },
};

type DiscoveryEntry = {
  id: string;
  bandcampUrl: string;
  embedAlbumId: number;
  title: string;
  artist: string;
  label: string;
  genre: string;
  artworkUrl?: string;
  year?: number;
};

const BANDCAMP_HOST = /^https:\/\/([a-z0-9-]+\.)?bandcamp\.com\//i;
const BANDCAMP_IMAGES = /^https:\/\/f\d+\.bcbits\.com\/img\//;

export function isBandcampUrl(url: string): boolean {
  return BANDCAMP_HOST.test(url);
}

function hashSeed(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) >>> 0;
  return h;
}

export const DISCOVERY_TRACKS: Track[] = (discovery as DiscoveryEntry[])
  .filter((d) => isBandcampUrl(d.bandcampUrl))
  .map((d) => ({
    id: d.id,
    artist: d.artist,
    title: d.title,
    label: d.label,
    year: d.year,
    genres: [d.genre],
    bandcampUrl: d.bandcampUrl,
    embedAlbumId: d.embedAlbumId,
    artworkUrl: d.artworkUrl && BANDCAMP_IMAGES.test(d.artworkUrl) ? d.artworkUrl : undefined,
    artworkSeed: hashSeed(d.id),
    source: 'external-discovery' as const,
    playable: false,
  }));

/**
 * Discovery only. Links, cover art and Bandcamp's own embedded player are all it offers:
 * there is no audio route from here to the decks, and it never claims one.
 */
export const BandcampDiscovery: MusicSourceAdapter = {
  name: 'Bandcamp discovery',
  capabilities: { canSearch: false, canPreviewExternally: true, canLoadIntoDeck: false, canPurchaseExternally: true, canProvideArtwork: true },
  async getTrack(id) {
    return DISCOVERY_TRACKS.find((t) => t.id === id) ?? null;
  },
  getPurchaseUrl(track) {
    return track.bandcampUrl && isBandcampUrl(track.bandcampUrl) ? track.bandcampUrl : null;
  },
};

export const embedUrl = (id: number, size: 'large' | 'small' = 'large', kind: 'album' | 'track' = 'album') =>
  size === 'small'
    ? `https://bandcamp.com/EmbeddedPlayer/${kind}=${id}/size=small/bgcol=ffffff/linkcol=3d4dff/transparent=true/`
    : `https://bandcamp.com/EmbeddedPlayer/${kind}=${id}/size=large/bgcol=e7e8e6/linkcol=3d4dff/tracklist=false/artwork=small/transparent=true/`;

/** Bandcamp's own search page. The app opens it for the listener and never reads it. */
export const bandcampSearchUrl = (query: string) =>
  query.trim() ? `https://bandcamp.com/search?q=${encodeURIComponent(query.trim())}` : 'https://bandcamp.com/discover';

/** Checks a release handed over by the add-on. Anything unexpected is refused. */
export function trackFromRelease(release: unknown): Track | null {
  const r = release as Record<string, unknown> | null;
  const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  const url = text(r?.url);
  const title = text(r?.title);
  const artist = text(r?.artist);
  const id = Number(r?.id);
  if (!isBandcampUrl(url) || !title || !artist || !Number.isSafeInteger(id) || id <= 0) return null;
  const artwork = text(r?.artworkUrl);
  return {
    id: `bc-${id}`,
    artist,
    title,
    label: text(r?.label) || artist,
    genres: ['Added'],
    bandcampUrl: url,
    embedAlbumId: id,
    embedType: r?.kind === 'track' ? 'track' : 'album',
    artworkUrl: BANDCAMP_IMAGES.test(artwork) ? artwork : undefined,
    artworkSeed: hashSeed(url),
    source: 'external-discovery',
    playable: false,
    addedAt: Date.now(),
  };
}

const SOURCES: MusicSourceAdapter[] = [LicensedCatalogue, LocalCatalogue];

/** Finds audio for the decks, refusing anything without an authorised source. */
export async function audioFor(track: Track): Promise<DeckAudio> {
  if (!track.playable) throw new Error('This record is a Bandcamp link only. Buy it, then import the file to mix it.');
  for (const source of SOURCES) {
    const audio = await source.getPlayableAudio?.(track);
    if (audio) return audio;
  }
  throw new Error('No audio source is available for this record.');
}
