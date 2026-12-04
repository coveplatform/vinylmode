import { buildBeatgrid } from '../audio/analysis/TempoAnalyzer';
import { decodeFile } from '../audio/AudioDecoder';
import { analyseAudio } from '../workers/client';
import type { Track } from '../types';
import { requestPersistence, saveTrack } from './db';

const SUPPORTED = /\.(mp3|wav|m4a|aac|mp4|flac|ogg|oga|opus|aif|aiff)$/i;
export const IMPORT_ACCEPT = '.mp3,.wav,.m4a,.aac,.mp4,.flac,.ogg,.oga,.opus,.aif,.aiff';
const MAX_BYTES = 400 * 1024 * 1024;

export type ImportOutcome = { track: Track } | { error: string; fileName: string };

export function validateFile(name: string, size: number): string | null {
  if (!SUPPORTED.test(name)) return 'This file type is not supported. Use MP3, WAV, AAC, FLAC, Ogg or AIFF.';
  if (size > MAX_BYTES) return 'This file is over 400 MB, which is too large to hold in the browser.';
  if (size === 0) return 'This file is empty.';
  return null;
}

/** "Artist - Title.mp3" is the commonest pattern for untagged files. */
export function namesFromFilename(fileName: string): { artist: string; title: string } {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const parts = base.split(/\s+-\s+/);
  if (parts.length >= 2) return { artist: parts[0], title: parts.slice(1).join(' - ') };
  return { artist: 'Unknown artist', title: base };
}

type Tags = { artist?: string; title?: string; album?: string; label?: string; year?: number; genres: string[]; artwork?: Blob; bpm?: number };

async function readTags(file: File): Promise<Tags> {
  try {
    const { parseBlob } = await import('music-metadata');
    const meta = await parseBlob(file, { duration: false, skipCovers: false });
    const c = meta.common;
    const picture = c.picture?.[0];
    return {
      artist: c.artist,
      title: c.title,
      album: c.album,
      label: c.label?.[0],
      year: c.year,
      genres: c.genre ?? [],
      bpm: c.bpm,
      artwork: picture ? new Blob([picture.data as BlobPart], { type: picture.format }) : undefined,
    };
  } catch {
    return { genres: [] };
  }
}

/** Audio stays on this device. Nothing here talks to a server. */
export async function importFile(file: File, onStage?: (stage: string) => void): Promise<ImportOutcome> {
  const invalid = validateFile(file.name, file.size);
  if (invalid) return { error: invalid, fileName: file.name };
  try {
    onStage?.('Reading tags');
    const tags = await readTags(file);
    onStage?.('Decoding audio');
    const audio = await decodeFile(file, file.name);
    onStage?.('Finding the beat');
    const analysis = await analyseAudio(audio.left, audio.right, audio.sampleRate);
    const duration = audio.left.length / audio.sampleRate;
    const names = namesFromFilename(file.name);
    const id = `import-${crypto.randomUUID()}`;
    const track: Track = {
      id,
      artist: tags.artist ?? names.artist,
      title: tags.title ?? names.title,
      releaseTitle: tags.album,
      label: tags.label,
      year: tags.year,
      genres: tags.genres,
      durationSeconds: duration,
      originalBpm: analysis.bpm,
      ...buildBeatgrid(analysis.bpm, analysis.firstBeat, duration, analysis.downbeatOffset),
      analysisConfidence: analysis.confidence,
      bpmCandidates: analysis.candidates,
      artworkStorageKey: tags.artwork ? `${id}-art` : undefined,
      artworkSeed: Math.floor(Math.random() * 1e9),
      source: 'user-import',
      playable: true,
      audioAssetId: `${id}-audio`,
      fileFormat: file.name.split('.').pop()?.toLowerCase(),
      beatgridReliability: analysis.confidence,
      rhythmicClarity: analysis.confidence,
      difficulty: analysis.confidence > 0.6 ? 'beginner' : analysis.confidence > 0.3 ? 'intermediate' : 'advanced',
      phraseBars: 8,
      nominalRpm: 33,
      addedAt: Date.now(),
    };
    onStage?.('Saving');
    await requestPersistence();
    try {
      await saveTrack(track, file, tags.artwork);
    } catch {
      return { error: 'Browser storage is full. Delete some records from My Crate and try again.', fileName: file.name };
    }
    return { track };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'The file could not be read.', fileName: file.name };
  }
}
