export type DeckId = 'A' | 'B';

export type TrackSource =
  | 'user-import'
  | 'licensed-catalogue'
  | 'practice-fixture'
  | 'external-discovery';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type Track = {
  id: string;
  artist: string;
  title: string;
  releaseTitle?: string;
  label?: string;
  year?: number;
  genres: string[];
  durationSeconds?: number;

  originalBpm?: number;
  beatPositionsSeconds?: number[];
  downbeatPositionsSeconds?: number[];
  analysisConfidence?: number;
  /** Half and double-time readings kept so the listener can correct the analysis. */
  bpmCandidates?: number[];

  artworkUrl?: string;
  artworkStorageKey?: string;
  artworkSeed?: number;
  bandcampUrl?: string;
  /** Public album id for Bandcamp's own embedded player. */
  embedAlbumId?: number;
  /** Single tracks use a different embed. Albums are the default. */
  embedType?: 'album' | 'track';

  source: TrackSource;
  playable: boolean;
  audioAssetId?: string;
  licenceId?: string;
  fileFormat?: string;

  difficulty?: Difficulty;
  /** 0 to 1: how obvious the pulse is. Guides random pairing. */
  rhythmicClarity?: number;
  /** 0 to 1: how far the beatgrid can be trusted. */
  beatgridReliability?: number;
  /** Bars per musical phrase, usually 8 or 16. */
  phraseBars?: number;
  /** Speed the record was cut at. */
  nominalRpm?: 33 | 45;
  addedAt?: number;
};

export type DeckTransport = {
  /** Audio position in seconds. */
  position: number;
  /** Actual groove speed under the needle: 1 is the cut speed. */
  recordSpeed: number;
  /** Platter speed, the part the pitch fader controls. */
  platterSpeed: number;
  platterRevolutions: number;
  recordRevolutions: number;
  held: boolean;
  needleDown: boolean;
  motorOn: boolean;
  duration: number;
};

export type PitchRange = 8 | 16 | 50;
export type RecordStyle = 'standard' | 'picture';
