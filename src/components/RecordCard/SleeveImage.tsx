import { useState } from 'react';
import { generateSleeve, useArtwork } from '../../library/ArtworkManager';
import type { Track } from '../../types';

/** A record's cover. If a Bandcamp cover fails to load, a drawn sleeve stands in. */
export function SleeveImage({ track }: { track: Track }) {
  const art = useArtwork(track);
  const [failed, setFailed] = useState(false);
  const src = failed ? generateSleeve(track.artworkSeed ?? 1, track.title, track.artist) : art;
  if (!src) return null;
  return <img src={src} alt={`Sleeve of ${track.title}`} draggable={false} loading="lazy" onError={() => setFailed(true)} />;
}
