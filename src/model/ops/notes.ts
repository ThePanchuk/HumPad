import { createId } from '../ids';
import type { Note, NoteId, Tick } from '../types';

// Reine Funktionen auf Notenlisten eines Clips. Geben immer neue Listen zurück.

export const MIN_PITCH = 0;
export const MAX_PITCH = 127;

export function clampPitch(p: number): number {
  return Math.min(MAX_PITCH, Math.max(MIN_PITCH, Math.round(p)));
}

export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch);
}

/**
 * Verschiebt die gewählten Noten. Die Verschiebung wird für die ganze Gruppe
 * begrenzt, damit keine Note vor den Clip-Anfang oder aus dem Tonumfang rutscht.
 */
export function moveNotes(notes: Note[], ids: Set<NoteId>, dTick: Tick, dPitch: number): Note[] {
  const sel = notes.filter((n) => ids.has(n.id));
  if (sel.length === 0) return notes;
  const minStart = Math.min(...sel.map((n) => n.start));
  const minP = Math.min(...sel.map((n) => n.pitch));
  const maxP = Math.max(...sel.map((n) => n.pitch));
  const dt = Math.max(dTick, -minStart);
  const dp = Math.min(Math.max(dPitch, MIN_PITCH - minP), MAX_PITCH - maxP);
  if (dt === 0 && dp === 0) return notes;
  return notes.map((n) => (ids.has(n.id) ? { ...n, start: n.start + dt, pitch: n.pitch + dp } : n));
}

/** Ändert die Länge der gewählten Noten um dDur, mindestens minDur. */
export function resizeNotes(notes: Note[], ids: Set<NoteId>, dDur: Tick, minDur: Tick): Note[] {
  return notes.map((n) => (ids.has(n.id) ? { ...n, duration: Math.max(minDur, n.duration + dDur) } : n));
}

export function deleteNotes(notes: Note[], ids: Set<NoteId>): Note[] {
  return notes.filter((n) => !ids.has(n.id));
}

/** Kopiert Noten mit neuen IDs und verschiebt sie um dTick. */
export function cloneNotes(source: Note[], dTick: Tick): Note[] {
  return source.map((n) => ({ ...n, id: createId('n'), start: n.start + dTick }));
}

/** Ende der letzten Note minus Anfang der ersten (für Duplizieren). */
export function selectionSpan(notes: Note[]): { start: Tick; end: Tick } | null {
  if (notes.length === 0) return null;
  return {
    start: Math.min(...notes.map((n) => n.start)),
    end: Math.max(...notes.map((n) => n.start + n.duration)),
  };
}

/** Noten, die ein Rechteck (Tick- und Tonhöhenbereich) berühren. */
export function notesInRect(notes: Note[], t0: Tick, t1: Tick, p0: number, p1: number): NoteId[] {
  const [ta, tb] = t0 <= t1 ? [t0, t1] : [t1, t0];
  const [pa, pb] = p0 <= p1 ? [p0, p1] : [p1, p0];
  return notes
    .filter((n) => n.pitch >= pa && n.pitch <= pb && n.start < tb && n.start + n.duration > ta)
    .map((n) => n.id);
}
