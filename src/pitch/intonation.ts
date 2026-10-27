import type { Key } from '../model/types';

// Eigene Stimmung und Tonart einer gesummten Melodie (reine Funktionen).

export interface TimedPitch {
  start: number;
  end: number;
  /** Ungerundete Tonhöhe (MIDI). */
  meanMidi: number;
}

/**
 * Wie weit die Melodie insgesamt neben der Normalstimmung liegt (Halbtöne, −0,5 … +0,5).
 * Kreismittel der Nachkommastellen, gewichtet nach Dauer: 0,45 und −0,45 liegen nah beieinander
 * (beide fast ein halber Ton daneben) und dürfen sich nicht zu 0 aufheben.
 * Streuen die Noten wild (keine gemeinsame Abweichung), gibt es keine Korrektur.
 */
export function tuningOffset(notes: TimedPitch[]): number {
  if (notes.length < 2) return 0;
  let x = 0;
  let y = 0;
  let total = 0;
  for (const n of notes) {
    const w = Math.max(0.01, n.end - n.start);
    const a = 2 * Math.PI * (n.meanMidi - Math.round(n.meanMidi));
    x += w * Math.cos(a);
    y += w * Math.sin(a);
    total += w;
  }
  const strength = Math.hypot(x, y) / total;
  if (strength < 0.4) return 0;
  return Math.atan2(y, x) / (2 * Math.PI);
}

export interface KeyGuess {
  key: Key;
  /** Korrelation mit dem Tonart-Profil (−1 … 1); ab etwa 0,6 recht sicher. */
  score: number;
}

// Krumhansl-Kessler-Profile: wie stark jede Stufe in Dur bzw. Moll empfunden wird.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlation(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/**
 * Tonart schätzen (Krumhansl-Schmuckler): Tonklassen nach Dauer gewichtet, mit allen 24 Dur-/Moll-Profilen
 * verglichen. null, wenn die Melodie zu wenige verschiedene Töne hat.
 */
export function guessKey(notes: { pitch: number; duration: number }[]): KeyGuess | null {
  const hist = new Array<number>(12).fill(0);
  for (const n of notes) hist[((n.pitch % 12) + 12) % 12] += Math.max(0, n.duration);
  if (hist.filter((v) => v > 0).length < 3) return null;
  let best: KeyGuess | null = null;
  for (let root = 0; root < 12; root++) {
    for (const [scale, profile] of [
      ['major', MAJOR],
      ['minor', MINOR],
    ] as const) {
      const rotated = hist.map((_, i) => hist[(i + root) % 12]);
      const score = correlation(rotated, profile);
      if (!best || score > best.score) best = { key: { root, scale }, score };
    }
  }
  return best;
}
