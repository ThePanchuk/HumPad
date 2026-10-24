import type { Note, Tick } from '../types';

export interface QuantizeOptions {
  grid: Tick; // Rasterweite in Ticks
  strength: number; // 0 = unverändert, 1 = exakt aufs Raster
  quantizeEnd: boolean; // Notenenden ebenfalls ausrichten
  clipLength?: Tick; // Starts bleiben innerhalb des Clips
}

/** Verschiebt einen Wert anteilig (strength) zur nächsten Rasterlinie. */
export function quantizeValue(t: number, grid: Tick, strength: number): Tick {
  const s = Math.min(1, Math.max(0, strength));
  const target = Math.round(t / grid) * grid;
  return Math.round(t + (target - t) * s);
}

export function quantizeNote(note: Note, opts: QuantizeOptions): Note {
  const { grid, strength, quantizeEnd, clipLength } = opts;
  let start = quantizeValue(note.start, grid, strength);
  if (clipLength !== undefined && start >= clipLength) {
    // Auf die letzte Rasterlinie im Clip statt über das Ende hinaus.
    const lastGrid = Math.max(0, Math.ceil(clipLength / grid) * grid - grid);
    start = Math.round(note.start + (lastGrid - note.start) * strength);
  }
  start = Math.max(0, start);

  let duration = note.duration;
  if (quantizeEnd) {
    const end = quantizeValue(note.start + note.duration, grid, strength);
    duration = end - start;
    if (duration < 1) {
      // Note würde verschwinden: Länge Richtung eine Rasterweite ziehen.
      duration = Math.max(1, Math.round(note.duration + (grid - note.duration) * strength));
    }
  }
  return { ...note, start, duration };
}

export function quantizeNotes(notes: Note[], ids: Set<string> | null, opts: QuantizeOptions): Note[] {
  return notes.map((n) => (ids === null || ids.has(n.id) ? quantizeNote(n, opts) : n));
}
