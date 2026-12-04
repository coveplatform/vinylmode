import { buildBeatgrid } from '../audio/analysis/TempoAnalyzer';
import { RECIPES, totalBars } from '../audio/synth/recipes';
import type { Recipe } from '../audio/synth/recipes';
import type { Track } from '../types';

export const PRACTICE_LABEL = 'Practice Press';
export const FIXTURE_LICENCE = 'vinyl-original-fixture';

export function fixtureTrack(r: Recipe): Track {
  const bars = totalBars(r);
  const duration = r.leadIn + (bars * 240) / r.bpm + 2;
  // The grid stops at the last bar, not at the tail of the record.
  const grid = buildBeatgrid(r.bpm, r.leadIn, r.leadIn + (bars * 240) / r.bpm);
  return {
    id: r.id,
    artist: r.artist,
    title: r.title,
    releaseTitle: 'Practice pressing',
    label: PRACTICE_LABEL,
    year: 2026,
    genres: r.genres,
    durationSeconds: duration,
    originalBpm: r.bpm,
    ...grid,
    analysisConfidence: 1,
    artworkSeed: r.seed,
    source: 'practice-fixture',
    playable: true,
    audioAssetId: r.id,
    licenceId: FIXTURE_LICENCE,
    fileFormat: 'generated',
    difficulty: r.difficulty,
    rhythmicClarity: r.clarity,
    beatgridReliability: 1,
    phraseBars: r.phraseBars,
    nominalRpm: 33,
  };
}

export const FIXTURE_TRACKS: Track[] = RECIPES.map(fixtureTrack);
