import type { DrumVoiceId } from './drums';

// Beat-Vorlagen: je Stimme 16 Sechzehntel eines 4/4-Takts.
// X = betont (100 %), x = normal (80 %), o = leise „Ghost Note“ (45 %), . = Pause.
// Swing verzögert jede zweite Sechzehntel (ungerade Positionen).

export interface DrumPattern {
  id: string;
  name: string;
  /** Gruppe im Auswahlmenü (englisch, sichtbar). */
  group: string;
  /** Empfohlener Swing (0–1), wird beim Einfügen übernommen. */
  swing: number;
  rows: Partial<Record<DrumVoiceId, string>>;
}

export const PATTERN_STEPS = 16;

export const STEP_VELOCITY: Record<string, number> = { X: 1, x: 0.8, o: 0.45 };

const ELECTRONIC = 'Electronic';
const URBAN = 'Hip-hop & urban';
const BAND = 'Band';
const LATIN = 'Latin';
const FILLS = 'Fills';

export const DRUM_PATTERNS: DrumPattern[] = [
  // Elektronisch
  {
    id: 'four-floor',
    name: 'Four-on-the-Floor',
    group: ELECTRONIC,
    swing: 0,
    rows: {
      kick: 'X...X...X...X...',
      clap: '....X.......X...',
      chh: 'o.o.o.o.o.o.o.o.',
      ohh: '..x...x...x...x.',
    },
  },
  {
    id: 'house',
    name: 'House',
    group: ELECTRONIC,
    swing: 0.1,
    rows: {
      kick: 'X...X...X...X...',
      clap: '....X.......X...',
      chh: '.o.o.o.o.o.o.o.o',
      ohh: '..x...x...x...x.',
      perc: '...o.......o..o.',
    },
  },
  {
    id: 'techno',
    name: 'Techno',
    group: ELECTRONIC,
    swing: 0,
    rows: {
      kick: 'X...X...X...X...',
      clap: '....x.......x...',
      chh: 'ox.xox.xox.xox.x',
      ohh: '..X...X...X...X.',
      perc: '.......o......o.',
    },
  },
  {
    id: 'disco',
    name: 'Disco',
    group: ELECTRONIC,
    swing: 0,
    rows: {
      kick: 'X...X...X...X...',
      snare: '....X.......X...',
      chh: 'x..ox..ox..ox..o',
      ohh: '..x...x...x...x.',
    },
  },
  {
    id: 'electro',
    name: 'Electro',
    group: ELECTRONIC,
    swing: 0,
    rows: {
      kick: 'X.....x...X.x...',
      clap: '....X.......X...',
      chh: 'x.xxx.xxx.xxx.xx',
      perc: '..o.......o.....',
    },
  },
  {
    id: 'dnb',
    name: 'Drum & Bass (~170 BPM)',
    group: ELECTRONIC,
    swing: 0,
    rows: {
      kick: 'X.........X.....',
      snare: '....X..o....X...',
      chh: 'x.x.x.x.x.x.x.x.',
    },
  },
  {
    id: 'halftime',
    name: 'Half-time (Dubstep)',
    group: ELECTRONIC,
    swing: 0,
    rows: {
      kick: 'X.....x.......x.',
      snare: '........X.......',
      chh: 'x...x...x...xx.x',
    },
  },

  // Hip-Hop & Urban
  {
    id: 'hiphop',
    name: 'Hip-Hop (Boom Bap)',
    group: URBAN,
    swing: 0.35,
    rows: {
      kick: 'X......x..X.....',
      snare: '....X.......X..o',
      chh: 'x.x.x.x.x.x.x.x.',
    },
  },
  {
    id: 'lofi',
    name: 'Lo-fi Hip-Hop',
    group: URBAN,
    swing: 0.5,
    rows: {
      kick: 'X.....x...X..x..',
      snare: '....X.......X...',
      chh: 'x.ox.ox.x.ox.oxo',
    },
  },
  {
    id: 'trap',
    name: 'Trap',
    group: URBAN,
    swing: 0,
    rows: {
      kick: 'X......X..X.....',
      clap: '........X.......',
      chh: 'x.x.x.x.x.xxx.x.',
      ohh: '...............x',
    },
  },

  // Band
  {
    id: 'pop-rock',
    name: 'Pop / Rock',
    group: BAND,
    swing: 0,
    rows: {
      kick: 'X.......X.x.....',
      snare: '....X.......X...',
      chh: 'X.x.X.x.X.x.X.x.',
    },
  },
  {
    id: 'rock-ride',
    name: 'Rock (Ride + Crash)',
    group: BAND,
    swing: 0,
    rows: {
      kick: 'X.......X.x.....',
      snare: '....X.......X...',
      ride: 'x.x.x.x.x.x.x.x.',
      crash: 'X...............',
    },
  },
  {
    id: 'funk',
    name: 'Funk',
    group: BAND,
    swing: 0.1,
    rows: {
      kick: 'X.X...x...X..x..',
      snare: '....X..o.o..X.o.',
      chh: 'xoxoxoxoxoxoxoxo',
    },
  },
  {
    id: 'breakbeat',
    name: 'Breakbeat',
    group: BAND,
    swing: 0.15,
    rows: {
      kick: 'X.x.......X..x..',
      snare: '....X..o.o..X..o',
      chh: 'x.x.x.x.x.x.x.x.',
      ohh: '..............x.',
    },
  },
  {
    id: 'ballad',
    name: 'Ballad',
    group: BAND,
    swing: 0,
    rows: {
      kick: 'X.......X.x.....',
      snare: '....x.......x...',
      ride: 'x.o.x.o.x.o.x.o.',
    },
  },

  // Latin
  {
    id: 'reggaeton',
    name: 'Reggaeton (Dembow)',
    group: LATIN,
    swing: 0,
    rows: {
      kick: 'X...X...X...X...',
      snare: '...x..x....x..x.',
      chh: 'x.x.x.x.x.x.x.x.',
    },
  },
  {
    id: 'bossa',
    name: 'Bossa Nova',
    group: LATIN,
    swing: 0,
    rows: {
      kick: 'X..xX..xX..xX..x',
      perc: 'x..x..x...x..x..',
      chh: 'oooooooooooooooo',
    },
  },

  // Fills (am besten in einem eigenen 1-Takt-Clip)
  {
    id: 'tom-fill',
    name: 'Tom fill (1 bar)',
    group: FILLS,
    swing: 0,
    rows: {
      kick: 'X.......X.......',
      snare: '....X...XoXo....',
      chh: 'x.x.x.x.........',
      tomH: '............Xx..',
      tomM: '..............x.',
      tomL: '...............X',
    },
  },
  {
    id: 'snare-roll',
    name: 'Snare build-up (1 bar)',
    group: FILLS,
    swing: 0,
    rows: {
      kick: 'X...X...X...X...',
      snare: 'x...x...x.x.xxXX',
    },
  },
];

/** Gruppen in Menü-Reihenfolge. */
export const PATTERN_GROUPS = [...new Set(DRUM_PATTERNS.map((p) => p.group))];

export function getPattern(id: string): DrumPattern | undefined {
  return DRUM_PATTERNS.find((p) => p.id === id);
}
