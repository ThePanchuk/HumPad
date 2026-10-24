import type { DrumVoiceId } from './drums';

// Beat-Vorlagen: je Stimme 16 Sechzehntel eines 4/4-Takts.
// X = betont (100 %), x = normal (80 %), o = leise „Ghost Note“ (45 %), . = Pause.

export interface DrumPattern {
  id: string;
  name: string;
  /** Empfohlener Swing (0–1), wird beim Einfügen übernommen. */
  swing: number;
  rows: Partial<Record<DrumVoiceId, string>>;
}

export const PATTERN_STEPS = 16;

export const STEP_VELOCITY: Record<string, number> = { X: 1, x: 0.8, o: 0.45 };

export const DRUM_PATTERNS: DrumPattern[] = [
  {
    id: 'four-floor',
    name: 'Four-on-the-Floor',
    swing: 0,
    rows: {
      kick: 'X...X...X...X...',
      clap: '....X.......X...',
      chh: 'o.o.o.o.o.o.o.o.',
      ohh: '..x...x...x...x.',
    },
  },
  {
    id: 'pop-rock',
    name: 'Pop / Rock',
    swing: 0,
    rows: {
      kick: 'X.......X.x.....',
      snare: '....X.......X...',
      chh: 'X.x.X.x.X.x.X.x.',
    },
  },
  {
    id: 'hiphop',
    name: 'Hip-Hop (Boom Bap)',
    swing: 0.35,
    rows: {
      kick: 'X......x..X.....',
      snare: '....X.......X..o',
      chh: 'x.x.x.x.x.x.x.x.',
    },
  },
  {
    id: 'breakbeat',
    name: 'Breakbeat',
    swing: 0.15,
    rows: {
      kick: 'X.x.......X..x..',
      snare: '....X..o.o..X..o',
      chh: 'x.x.x.x.x.x.x.x.',
      ohh: '..............x.',
    },
  },
  {
    id: 'trap',
    name: 'Trap',
    swing: 0,
    rows: {
      kick: 'X......X..X.....',
      clap: '........X.......',
      chh: 'x.x.x.x.x.xxx.x.',
      ohh: '...............x',
    },
  },
  {
    id: 'reggaeton',
    name: 'Reggaeton (Dembow)',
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
    swing: 0,
    rows: {
      kick: 'X..xX..xX..xX..x',
      perc: 'x..x..x...x..x..',
      chh: 'oooooooooooooooo',
    },
  },
];

export function getPattern(id: string): DrumPattern | undefined {
  return DRUM_PATTERNS.find((p) => p.id === id);
}
