import type { Key, ScaleId } from './types';

export const SCALES: Record<ScaleId, { label: string; steps: number[] }> = {
  major: { label: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'Minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  harmonicMinor: { label: 'Harmonic minor', steps: [0, 2, 3, 5, 7, 8, 11] },
  dorian: { label: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { label: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10] },
  pentatonicMajor: { label: 'Major pentatonic', steps: [0, 2, 4, 7, 9] },
  pentatonicMinor: { label: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
  blues: { label: 'Blues', steps: [0, 3, 5, 6, 7, 10] },
  chromatic: { label: 'Chromatic', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};

export const SCALE_IDS = Object.keys(SCALES) as ScaleId[];

// Englische Notennamen (B statt H).
export const PITCH_CLASS_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** MIDI 60 = C4 (wissenschaftliche Notation, wie in den meisten DAWs). */
export function noteName(pitch: number): string {
  const pc = ((pitch % 12) + 12) % 12;
  const octave = Math.floor(pitch / 12) - 1;
  return `${PITCH_CLASS_NAMES[pc]}${octave}`;
}

export function isInScale(pitch: number, key: Key): boolean {
  const rel = (((pitch - key.root) % 12) + 12) % 12;
  return SCALES[key.scale].steps.includes(rel);
}

export function isRoot(pitch: number, key: Key): boolean {
  return (((pitch - key.root) % 12) + 12) % 12 === 0;
}

/** Nächster Ton der Tonleiter; bei Gleichstand gewinnt der tiefere. */
export function snapToScale(pitch: number, key: Key): number {
  if (isInScale(pitch, key)) return pitch;
  for (let d = 1; d < 12; d++) {
    if (isInScale(pitch - d, key)) return pitch - d;
    if (isInScale(pitch + d, key)) return pitch + d;
  }
  return pitch;
}
