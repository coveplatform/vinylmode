import type { Recipe } from './recipes';

/**
 * The wider practice crate. Each style sets a sound, and each record then gets
 * its own tempo, key and parts. Artists and labels are fictional.
 */

type Style = Pick<Recipe, 'difficulty' | 'clarity' | 'phraseBars' | 'swing' | 'kick' | 'stabCutoff' | 'stabDelay' | 'pad' | 'chord'> & {
  genre: string;
  patterns: Recipe['patterns'];
};

const FOUR = 'x...x...x...x...';
const BACKBEAT = '....x.......x...';
const OFFBEAT = '..x...x...x...x.';

const STYLES = {
  house: {
    genre: 'House', difficulty: 'beginner', clarity: 0.95, phraseBars: 8, swing: 0.08,
    kick: { tune: 52, decay: 0.1, drive: 2.4, click: 0.2, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: OFFBEAT, openHat: '..............x.' },
    chord: [0, 3, 7, 10], stabCutoff: 2600, stabDelay: 0.22, pad: false,
  },
  deep: {
    genre: 'Deep House', difficulty: 'beginner', clarity: 0.9, phraseBars: 8, swing: 0.26,
    kick: { tune: 48, decay: 0.12, drive: 1.6, click: 0.1, level: 0.95 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: 'x.xxx.xxx.xxx.xx' },
    chord: [0, 3, 7, 10, 14], stabCutoff: 1300, stabDelay: 0.38, pad: true,
  },
  tech: {
    genre: 'Tech House', difficulty: 'intermediate', clarity: 0.88, phraseBars: 16, swing: 0.12,
    kick: { tune: 54, decay: 0.085, drive: 4, click: 0.3, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.', openHat: OFFBEAT },
    chord: [0, 7, 12], stabCutoff: 1200, stabDelay: 0.12, pad: false,
  },
  dub: {
    genre: 'Dub Techno', difficulty: 'intermediate', clarity: 0.8, phraseBars: 16, swing: 0,
    kick: { tune: 46, decay: 0.11, drive: 1.5, click: 0.05, level: 0.9 },
    patterns: { kick: FOUR, hat: OFFBEAT },
    chord: [0, 3, 7, 10], stabCutoff: 880, stabDelay: 0.62, pad: true,
  },
  detroit: {
    genre: 'Detroit Techno', difficulty: 'intermediate', clarity: 0.9, phraseBars: 16, swing: 0,
    kick: { tune: 55, decay: 0.09, drive: 5, click: 0.4, level: 1 },
    patterns: { kick: FOUR, clap: '............x...', hat: 'xxxxxxxxxxxxxxxx', openHat: OFFBEAT },
    chord: [0, 3, 7, 12], stabCutoff: 2500, stabDelay: 0.25, pad: true,
  },
  minimal: {
    genre: 'Minimal', difficulty: 'intermediate', clarity: 0.74, phraseBars: 16, swing: 0.16,
    kick: { tune: 60, decay: 0.05, drive: 2, click: 0.45, level: 0.95 },
    patterns: { kick: FOUR, hat: '..x...x...x..xx.' },
    chord: [0, 10], stabCutoff: 1000, stabDelay: 0.42, pad: false,
  },
  electro: {
    genre: 'Electro', difficulty: 'advanced', clarity: 0.65, phraseBars: 8, swing: 0,
    kick: { tune: 50, decay: 0.14, drive: 3, click: 0.3, level: 1 },
    patterns: { kick: 'x.....x...x.....', clap: BACKBEAT, hat: 'x.x.x.x.x.x.x.x.' },
    chord: [0, 3, 8], stabCutoff: 2000, stabDelay: 0.3, pad: false,
  },
  acid: {
    genre: 'Acid', difficulty: 'intermediate', clarity: 0.85, phraseBars: 16, swing: 0.05,
    kick: { tune: 52, decay: 0.09, drive: 4, click: 0.3, level: 1 },
    patterns: { kick: FOUR, clap: BACKBEAT, hat: OFFBEAT },
    chord: [0, 7], stabCutoff: 1500, stabDelay: 0.2, pad: false,
  },
  breaks: {
    genre: 'Breakbeat', difficulty: 'advanced', clarity: 0.6, phraseBars: 8, swing: 0.08,
    kick: { tune: 56, decay: 0.08, drive: 3, click: 0.3, level: 1 },
    patterns: { kick: 'x.x.......x..x..', clap: '....x..x.x..x...', hat: 'x.x.x.xxx.x.x.xx' },
    chord: [0, 3, 7, 10], stabCutoff: 2200, stabDelay: 0.3, pad: false,
  },
  ambient: {
    genre: 'Ambient / Downtempo', difficulty: 'advanced', clarity: 0.55, phraseBars: 8, swing: 0.2,
    kick: { tune: 46, decay: 0.13, drive: 1.3, click: 0.05, level: 0.85 },
    patterns: { kick: 'x.......x.x.....', clap: BACKBEAT, hat: 'x...x...x...x...' },
    chord: [0, 3, 7, 10, 14], stabCutoff: 800, stabDelay: 0.5, pad: true,
  },
  leftfield: {
    genre: 'Leftfield', difficulty: 'advanced', clarity: 0.5, phraseBars: 8, swing: 0.1,
    kick: { tune: 50, decay: 0.08, drive: 2.4, click: 0.2, level: 0.95 },
    patterns: { kick: 'x...x..x..x.x...', clap: '......x.......x.', hat: 'x..x..x..x..x..x' },
    chord: [0, 5, 10], stabCutoff: 1600, stabDelay: 0.4, pad: false,
  },
  experimental: {
    genre: 'Experimental Dance', difficulty: 'advanced', clarity: 0.48, phraseBars: 16, swing: 0.04,
    kick: { tune: 44, decay: 0.13, drive: 3.5, click: 0.2, level: 0.88 },
    patterns: { kick: FOUR, perc: 'x....x....x....x', hat: '.....x.......x..' },
    chord: [0, 1, 7], stabCutoff: 1200, stabDelay: 0.6, pad: true,
  },
} satisfies Record<string, Style>;

type Entry = {
  style: keyof typeof STYLES;
  bpm: number;
  root: number;
  title: string;
  artist: string;
  /** Parts added to the style's drums. */
  parts: Partial<Recipe['patterns']>;
  ambiguousIntro?: boolean;
  polyStep?: number;
};

const ENTRIES: Entry[] = [
  // House
  { style: 'house', bpm: 123, root: 36, title: 'Corner Unit', artist: 'Lodger Nine', parts: { bass: '0..0..0...3.0...', stab: '..x.....x..x....' } },
  { style: 'house', bpm: 125, root: 33, title: 'Saturday Stockroom', artist: 'Paper Round', parts: { bass: '0...0..3..0.5...', stab: 'x..x..x.....x...' } },
  { style: 'house', bpm: 126, root: 35, title: 'Fire Exit Romance', artist: 'Paper Round', parts: { bass: '0.0...3.0.0...5.', stab: '...x..x....x....' } },
  { style: 'house', bpm: 121, root: 31, title: 'Last Train Back', artist: 'Odeon Steps', parts: { bass: '0..3..5..3..0...', stab: '..x..x..x..x....' } },
  { style: 'house', bpm: 127, root: 34, title: 'Hallway Disco', artist: 'Odeon Steps', parts: { bass: '0.7.0.7.3.7.5.7.', stab: 'x.....x.....x...' } },
  // Deep house
  { style: 'deep', bpm: 118, root: 29, title: 'Sofa Hours', artist: 'Marrow Street', parts: { bass: '0.....3...0...5.', stab: '...x.....x......' } },
  { style: 'deep', bpm: 121, root: 32, title: 'Velvet Timetable', artist: 'Hollow Avenue', parts: { bass: '0...3.....5.3...', stab: '..x...x.....x...' } },
  { style: 'deep', bpm: 122, root: 30, title: 'Rain on the Skylight', artist: 'Hollow Avenue', parts: { bass: '0.....-2.0.....3.', stab: '...x..x.......x.' } },
  { style: 'deep', bpm: 119, root: 33, title: 'Second Pressing Blues', artist: 'Tenth Floor Trio', parts: { bass: '0..0....3..5....', stab: '.....x.....x....' } },
  // Tech house
  { style: 'tech', bpm: 126, root: 33, title: 'Loading Bay', artist: 'Dry Goods', parts: { bass: '0.0.0.0.0.0.3.0.', perc: '...x..x....x..x.' } },
  { style: 'tech', bpm: 127, root: 35, title: 'Forklift Shuffle', artist: 'Dry Goods', parts: { bass: '0..0.3..0..0.5..', perc: '..x....x..x....x' } },
  { style: 'tech', bpm: 124, root: 31, title: 'Night Shift Rota', artist: 'Bay Eleven', parts: { bass: '0.3.0...0.3.5...', perc: '.x...x...x...x..' } },
  { style: 'tech', bpm: 128, root: 34, title: 'Pallet Jack', artist: 'Bay Eleven', parts: { bass: '00..00..30..00..', perc: '...x.......x....' } },
  // Dub techno
  { style: 'dub', bpm: 120, root: 28, title: 'Lighthouse Static', artist: 'Quay Dub Unit', parts: { stab: '...x......x.....', perc: '.....x.........x' } },
  { style: 'dub', bpm: 124, root: 30, title: 'Tide Table', artist: 'Low Pressure System', parts: { stab: '......x.......x.', bass: '0...............' } },
  { style: 'dub', bpm: 126, root: 29, title: 'Fog Signal', artist: 'Low Pressure System', parts: { stab: '...x...x........', perc: '.......x.......x' } },
  { style: 'dub', bpm: 118, root: 31, title: 'Slack Water', artist: 'Quay Dub Unit', parts: { stab: 'x.........x.....', bass: '0.......-2.......' } },
  // Detroit techno
  { style: 'detroit', bpm: 132, root: 33, title: 'Night Shift at the Plant', artist: 'Grand River', parts: { bass: '0..0..0..3..0..5', stab: 'x..x..x...x..x..' } },
  { style: 'detroit', bpm: 128, root: 36, title: 'Vacant Lot Sunrise', artist: 'Six Mile Signal', parts: { bass: '0...0..3..0...5.', stab: '..x..x..x..x....' } },
  { style: 'detroit', bpm: 134, root: 31, title: 'Transmission Line', artist: 'Six Mile Signal', parts: { bass: '0.0.3.0.0.0.5.3.', stab: 'x.....x..x......' } },
  { style: 'detroit', bpm: 126, root: 34, title: 'Motor Pool', artist: 'Grand River', parts: { bass: '0..3..0..5..3...', stab: '...x..x...x..x..' } },
  // Minimal
  { style: 'minimal', bpm: 124, root: 35, title: 'Small Print', artist: 'Null Ledger', parts: { bass: '0.......3.......', perc: 'x..x.x...x..x...' } },
  { style: 'minimal', bpm: 128, root: 33, title: 'Tick Sheet', artist: 'Null Ledger', parts: { bass: '0...........5...', perc: '.x..x...x..x..x.' } },
  { style: 'minimal', bpm: 125, root: 36, title: 'Paper Clip Theory', artist: 'Sub Clause', parts: { bass: '0.....0.........', perc: 'x...x.x...x...x.', stab: '..........x.....' } },
  { style: 'minimal', bpm: 130, root: 32, title: 'Margin Notes', artist: 'Sub Clause', parts: { bass: '0.......0..3....', perc: '..x.x...x.x...x.' } },
  // Electro
  { style: 'electro', bpm: 126, root: 33, title: 'Signal Box', artist: 'Telex Ghost', parts: { bass: '0..0...3..0.....', perc: '.......x.......x' } },
  { style: 'electro', bpm: 130, root: 31, title: 'Vector Commute', artist: 'Cathode Club', parts: { bass: '0.0....3.0..5...', stab: '..x.......x.....' } },
  { style: 'electro', bpm: 132, root: 35, title: 'Remote Terminal', artist: 'Cathode Club', parts: { bass: '0...0.3...0.5...', perc: '...x.......x....' } },
  { style: 'electro', bpm: 124, root: 34, title: 'Punch Card Love', artist: 'Telex Ghost', parts: { bass: '0..3...0..5.....', stab: '.......x.......x' } },
  // Acid
  { style: 'acid', bpm: 126, root: 33, title: 'Filter Ration', artist: 'Dept. of Resonance', parts: { acid: '0.3.07.0.0a.3.05' } },
  { style: 'acid', bpm: 130, root: 36, title: 'Resonant Tuesday', artist: 'Dept. of Resonance', parts: { acid: '00.7.0.3.0.5.0a.' } },
  { style: 'acid', bpm: 124, root: 31, title: 'Slide Rule', artist: 'Silver Box Society', parts: { acid: '0.0.3.0.5.0.7.0.' } },
  { style: 'acid', bpm: 134, root: 34, title: 'Cutoff Point', artist: 'Silver Box Society', parts: { acid: '0730.0a0.03.0750', perc: '...x.......x....' } },
  // Breakbeat
  { style: 'breaks', bpm: 132, root: 36, title: 'Ferry Timetable', artist: 'Tidal Syncope', parts: { bass: '0.....3...0...5.', stab: '...x.......x....' } },
  { style: 'breaks', bpm: 136, root: 33, title: 'Pier Pressure', artist: 'Amen Corner Shop', parts: { bass: '0..0...3.0.....5', stab: '......x.......x.' } },
  { style: 'breaks', bpm: 128, root: 34, title: 'Broken Biscuit', artist: 'Amen Corner Shop', parts: { bass: '0...3...0...5...', perc: '...x..x.......x.' } },
  // Ambient and downtempo
  { style: 'ambient', bpm: 92, root: 29, title: 'Low Sun', artist: 'Marrow Street', parts: { bass: '0.......-2......' } },
  { style: 'ambient', bpm: 100, root: 31, title: 'Salt Marsh', artist: 'Estuary Hours', parts: { bass: '0.......3.......', stab: '...........x....' } },
  { style: 'ambient', bpm: 104, root: 33, title: 'Slow Ferry', artist: 'Estuary Hours', parts: { bass: '0.....3.....5...', stab: '.....x..........' } },
  // Leftfield
  { style: 'leftfield', bpm: 116, root: 32, title: 'Wrong Staircase', artist: 'Fifth Limb', parts: { bass: '0..3..7....5....' }, polyStep: 5 },
  { style: 'leftfield', bpm: 120, root: 30, title: 'Odd Sock', artist: 'Crooked Ruler', parts: { bass: '0.3..5.0..3.7...', stab: '.....x.....x....' }, polyStep: 7 },
  { style: 'leftfield', bpm: 108, root: 34, title: 'Spare Room Polka', artist: 'Crooked Ruler', parts: { bass: '0..0..5..0..3...' }, polyStep: 3 },
  // Experimental dance
  { style: 'experimental', bpm: 122, root: 30, title: 'Boiler Room Hum', artist: 'Fifth Limb', parts: { stab: '.......x........' }, ambiguousIntro: true, polyStep: 7 },
  { style: 'experimental', bpm: 114, root: 28, title: 'Radiator Mass', artist: 'Unlit Corridor', parts: { stab: '...x...........x', bass: '0...............' }, ambiguousIntro: true, polyStep: 5 },
  { style: 'experimental', bpm: 126, root: 31, title: 'Fuse Cupboard', artist: 'Unlit Corridor', parts: { bass: '0.......1.......' }, polyStep: 11 },
];

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const MORE_RECIPES: Recipe[] = ENTRIES.map((entry, index) => {
  const style: Style = STYLES[entry.style];
  const seed = 2201 + index * 37;
  return {
    id: `pp-${slug(entry.title)}`,
    seed,
    bpm: entry.bpm,
    leadIn: 0.25 + (index % 11) * 0.05,
    title: entry.title,
    artist: entry.artist,
    genres: [style.genre],
    difficulty: style.difficulty,
    clarity: style.clarity,
    phraseBars: style.phraseBars,
    root: entry.root,
    swing: style.swing,
    kick: style.kick,
    patterns: { ...style.patterns, ...entry.parts },
    chord: style.chord,
    stabCutoff: style.stabCutoff,
    stabDelay: style.stabDelay,
    pad: style.pad,
    ambiguousIntro: entry.ambiguousIntro,
    polyStep: entry.polyStep,
  };
});
