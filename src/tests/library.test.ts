import { describe, expect, it } from 'vitest';
import { decodeAiff } from '../audio/AudioDecoder';
import { BandcampDiscovery, DISCOVERY_TRACKS, LicensedCatalogue, audioFor, bandcampSearchUrl, embedUrl, isBandcampUrl, trackFromRelease } from '../library/CatalogueAdapters';
import { namesFromFilename, validateFile } from '../library/FileImporter';
import { FIXTURE_TRACKS, fixtureTrack } from '../library/fixtures';
import { BRACKET_POOL } from '../learning/lessons';
import { scorePair, selectFreshPair, selectRandomPair } from '../library/RandomSelector';
import { RECIPES } from '../audio/synth/recipes';
import { playerRate, silentRecord } from '../library/bandcampBridge';
import type { Track } from '../types';

describe('catalogue', () => {
  it('marks every Bandcamp record as link-only', () => {
    expect(DISCOVERY_TRACKS.length).toBeGreaterThan(10);
    for (const t of DISCOVERY_TRACKS) {
      expect(t.playable).toBe(false);
      expect(t.source).toBe('external-discovery');
      expect(isBandcampUrl(t.bandcampUrl!)).toBe(true);
      expect(BandcampDiscovery.getPurchaseUrl!(t)).toBe(t.bandcampUrl);
      if (t.artworkUrl) expect(t.artworkUrl).toMatch(/^https:\/\/f\d+\.bcbits\.com\/img\//);
    }
  });

  it('the Bandcamp adapter claims no deck capability', () => {
    expect(BandcampDiscovery.capabilities.canLoadIntoDeck).toBe(false);
    expect(BandcampDiscovery.getPlayableAudio).toBeUndefined();
    expect(LicensedCatalogue.capabilities.canLoadIntoDeck).toBe(true);
  });

  it('external-only records cannot silently load as audio', async () => {
    await expect(audioFor(DISCOVERY_TRACKS[0])).rejects.toThrow('Bandcamp link only');
  });

  it('rejects look-alike hosts and builds an official embed address', () => {
    expect(isBandcampUrl('https://bandcamp.com.evil.test/album/x')).toBe(false);
    expect(isBandcampUrl('http://x.bandcamp.com/album/x')).toBe(false);
    expect(isBandcampUrl('https://x.bandcamp.com/album/x')).toBe(true);
    expect(embedUrl(123)).toContain('https://bandcamp.com/EmbeddedPlayer/album=123/');
  });

  it('gives each practice record an exact grid', () => {
    const recipe = RECIPES[0];
    const t = fixtureTrack(recipe);
    expect(t.beatPositionsSeconds![0]).toBeCloseTo(recipe.leadIn);
    expect(t.beatPositionsSeconds![1] - t.beatPositionsSeconds![0]).toBeCloseTo(60 / recipe.bpm);
    expect(t.downbeatPositionsSeconds![1] - t.downbeatPositionsSeconds![0]).toBeCloseTo(240 / recipe.bpm);
    expect(t.playable).toBe(true);
    expect(t.bandcampUrl).toBeUndefined();
  });

  it('covers all the music categories', () => {
    const genres = new Set(FIXTURE_TRACKS.flatMap((t) => t.genres));
    for (const g of ['House', 'Deep House', 'Tech House', 'Dub Techno', 'Detroit Techno', 'Minimal', 'Electro', 'Acid', 'Leftfield', 'Breakbeat', 'Ambient / Downtempo', 'Experimental Dance']) {
      expect(genres.has(g)).toBe(true);
    }
  });
});

describe('Bandcamp search and saved releases', () => {
  const release = { url: 'https://a.bandcamp.com/album/b', id: 12, kind: 'album', title: 'B', artist: 'A', label: 'L', artworkUrl: 'https://f4.bcbits.com/img/a1_2.jpg' };
  it('builds a search address and never fetches it', () => {
    expect(bandcampSearchUrl('deep house')).toBe('https://bandcamp.com/search?q=deep%20house');
    expect(bandcampSearchUrl('  ')).toBe('https://bandcamp.com/discover');
  });
  it('accepts a release as a link-only record', () => {
    expect(trackFromRelease(release)).toMatchObject({ id: 'bc-12', embedAlbumId: 12, playable: false, source: 'external-discovery' });
    expect(embedUrl(12, 'small', 'track')).toContain('EmbeddedPlayer/track=12/');
  });
  it('refuses anything that is not a Bandcamp release', () => {
    expect(trackFromRelease({ ...release, url: 'https://example.com/album/b' })).toBeNull();
    expect(trackFromRelease({ ...release, id: 'x' })).toBeNull();
    expect(trackFromRelease(null)).toBeNull();
    expect(trackFromRelease({ ...release, artworkUrl: 'https://example.com/a.jpg' })?.artworkUrl).toBeUndefined();
  });
});

describe('Bandcamp bridge', () => {
  it('runs the deck on silence, so no Bandcamp audio enters the engine', () => {
    const record = silentRecord(2);
    expect(record.left.length / record.sampleRate).toBe(2);
    expect(record.left.every((v) => v === 0)).toBe(true);
    expect(record.right).toBe(record.left);
  });

  it('keeps the player within speeds it can play', () => {
    expect(playerRate(1.08)).toBe(1.08);
    expect(playerRate(0.03)).toBe(0.25);
    expect(playerRate(9)).toBe(2);
  });
});

describe('random selection', () => {
  const rng = () => 0.5;

  it('beginner pairs are close and clear', () => {
    for (let i = 0; i < 12; i++) {
      const pair = selectRandomPair(FIXTURE_TRACKS, 'beginner', [], () => i / 12)!;
      const gap = Math.abs(pair[0].originalBpm! - pair[1].originalBpm!) / pair[0].originalBpm!;
      expect(gap).toBeLessThan(0.05);
      expect(Math.min(pair[0].rhythmicClarity!, pair[1].rhythmicClarity!)).toBeGreaterThanOrEqual(0.8);
    }
  });

  it('never picks unplayable records or the same record twice', () => {
    const all = [...FIXTURE_TRACKS, ...DISCOVERY_TRACKS];
    const pair = selectRandomPair(all, 'chaos', [], rng)!;
    expect(pair.every((t) => t.playable)).toBe(true);
    expect(pair[0].id).not.toBe(pair[1].id);
  });

  it('avoids recent records', () => {
    const [a, b] = FIXTURE_TRACKS.filter((t) => t.originalBpm === 124);
    expect(scorePair(a, b, 'beginner', [a.id, b.id])).toBeLessThan(scorePair(a, b, 'beginner'));
  });

  it('returns null when no pair qualifies', () => {
    const lone: Track = { ...FIXTURE_TRACKS[0] };
    expect(selectRandomPair([lone], 'beginner')).toBeNull();
  });
});

describe('bracketing pool', () => {
  it('holds more than 30 extra records, all with a clear pulse', () => {
    expect(BRACKET_POOL.length).toBeGreaterThanOrEqual(32);
    for (const t of BRACKET_POOL) {
      expect(t.difficulty).not.toBe('advanced');
      expect(t.rhythmicClarity).toBeGreaterThanOrEqual(0.74);
    }
  });

  it('every record in the pool can be paired, within reach of the fader', () => {
    const paired = new Set<string>();
    let n = 0;
    const rng = () => {
      n = (n + 0.0137) % 1;
      return n;
    };
    for (let i = 0; i < 500; i++) {
      const pair = selectFreshPair(BRACKET_POOL, [], rng)!;
      const gap = Math.abs(pair[0].originalBpm! - pair[1].originalBpm!) / Math.min(pair[0].originalBpm!, pair[1].originalBpm!);
      expect(gap).toBeLessThanOrEqual(0.04);
      expect(pair[0].id).not.toBe(pair[1].id);
      pair.forEach((t) => paired.add(t.id));
    }
    expect(paired.size).toBe(BRACKET_POOL.length);
  });

  it('avoids recent records while others remain', () => {
    const recent = BRACKET_POOL.slice(0, 10).map((t) => t.id);
    for (let i = 0; i < 40; i++) {
      const pair = selectFreshPair(BRACKET_POOL, recent, () => i / 40)!;
      expect(recent).not.toContain(pair[0].id);
      expect(recent).not.toContain(pair[1].id);
    }
  });

  it('still deals a pair once everything has been heard', () => {
    expect(selectFreshPair(BRACKET_POOL, BRACKET_POOL.map((t) => t.id), () => 0.5)).not.toBeNull();
  });
});

describe('importer', () => {
  it('validates files', () => {
    expect(validateFile('a.exe', 10)).toContain('not supported');
    expect(validateFile('a.mp3', 0)).toContain('empty');
    expect(validateFile('a.FLAC', 100)).toBeNull();
    expect(validateFile('a.aiff', 1e10)).toContain('too large');
  });

  it('reads names from file names', () => {
    expect(namesFromFilename('Some_One - Good Track.mp3')).toEqual({ artist: 'Some One', title: 'Good Track' });
    expect(namesFromFilename('loop.wav').title).toBe('loop');
  });

  function aiff(bits: number, samples: number[], channels = 2): ArrayBuffer {
    const bytes = bits / 8;
    const dataSize = samples.length * bytes;
    const buffer = new ArrayBuffer(12 + 26 + 16 + dataSize);
    const v = new DataView(buffer);
    const tag = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    tag(0, 'FORM');
    v.setUint32(4, buffer.byteLength - 8);
    tag(8, 'AIFF');
    tag(12, 'COMM');
    v.setUint32(16, 18);
    v.setInt16(20, channels);
    v.setUint32(22, samples.length / channels);
    v.setInt16(26, bits);
    // 44100 as 80-bit extended.
    v.setUint16(28, 0x400e);
    v.setUint32(30, 0xac440000);
    v.setUint32(34, 0);
    tag(38, 'SSND');
    v.setUint32(42, dataSize + 8);
    v.setUint32(46, 0);
    v.setUint32(50, 0);
    let o = 54;
    for (const s of samples) {
      if (bits === 16) v.setInt16(o, s * 32767);
      else {
        const n = Math.round(s * 8388607);
        v.setUint8(o, (n >> 16) & 255);
        v.setUint8(o + 1, (n >> 8) & 255);
        v.setUint8(o + 2, n & 255);
      }
      o += bytes;
    }
    return buffer;
  }

  it('decodes 16 and 24-bit AIFF', () => {
    for (const bits of [16, 24]) {
      const out = decodeAiff(aiff(bits, [0.5, -0.5, 0.25, -0.25]));
      expect(out.sampleRate).toBe(44100);
      expect(out.left.length).toBe(2);
      expect(out.left[0]).toBeCloseTo(0.5, 3);
      expect(out.right[1]).toBeCloseTo(-0.25, 3);
    }
  });

  it('gives a useful error for files that are not AIFF', () => {
    expect(() => decodeAiff(new ArrayBuffer(32))).toThrow('not an AIFF');
  });
});
