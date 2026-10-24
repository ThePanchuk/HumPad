import { drumPitch, type DrumVoiceId } from '../drums';
import { PATTERN_STEPS, STEP_VELOCITY, type DrumPattern } from '../drumPatterns';
import { createNote } from '../factory';
import { PPQ, ticksPerBar } from '../time';
import type { Note, NoteId, Tick, TimeSignature } from '../types';

// Step-Sequencer als Sicht auf die Noten eines Drum-Clips: ein Schritt = eine Sechzehntel.

export const STEP_TICKS: Tick = PPQ / 4;

export const stepOf = (n: Note) => Math.floor(n.start / STEP_TICKS);
export const cellKey = (pitch: number, step: number) => `${pitch}:${step}`;

/** Noten nach Zelle (Tonhöhe + Schritt); bei mehreren Noten in einer Zelle gewinnt die erste. */
export function stepMap(notes: Note[]): Map<string, Note> {
  const map = new Map<string, Note>();
  for (const n of notes) {
    const k = cellKey(n.pitch, stepOf(n));
    if (!map.has(k)) map.set(k, n);
  }
  return map;
}

/** Setzt eine Zelle: velocity = null löscht sie, sonst genau eine Note in der Zelle. */
export function setStep(notes: Note[], pitch: number, step: number, velocity: number | null): Note[] {
  const rest = notes.filter((n) => !(n.pitch === pitch && stepOf(n) === step));
  if (velocity === null) return rest;
  return [...rest, createNote(pitch, step * STEP_TICKS, STEP_TICKS, clampVelocity(velocity))];
}

export function setVelocity(notes: Note[], id: NoteId, velocity: number): Note[] {
  return notes.map((n) => (n.id === id ? { ...n, velocity: clampVelocity(velocity) } : n));
}

export function clampVelocity(v: number): number {
  return Math.round(Math.min(1, Math.max(0.05, v)) * 100) / 100;
}

/** Schritte je Takt (4/4 → 16, 3/4 und 6/8 → 12). */
export function stepsPerBar(timeSig: TimeSignature): number {
  return Math.round(ticksPerBar(timeSig) / STEP_TICKS);
}

/**
 * Füllt einen Clip Takt für Takt mit einer Vorlage. Hat der Takt weniger als
 * 16 Schritte (z. B. 3/4), wird die Vorlage am Taktende abgeschnitten.
 */
export function patternNotes(pattern: DrumPattern, clipLength: Tick, timeSig: TimeSignature): Note[] {
  const perBar = stepsPerBar(timeSig);
  const bars = Math.round(clipLength / ticksPerBar(timeSig));
  const out: Note[] = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const [voice, row] of Object.entries(pattern.rows) as [DrumVoiceId, string][]) {
      for (let i = 0; i < Math.min(perBar, PATTERN_STEPS); i++) {
        const v = STEP_VELOCITY[row[i]];
        if (v === undefined) continue;
        out.push(createNote(drumPitch(voice), (bar * perBar + i) * STEP_TICKS, STEP_TICKS, v));
      }
    }
  }
  return out;
}

/** Verschiebung einer Sechzehntel durch Swing: nur die zweite Sechzehntel jedes Achtels. */
export function swingOffset(start: Tick, swing: number): Tick {
  const eighth = STEP_TICKS * 2;
  return start % eighth === STEP_TICKS ? Math.round(Math.min(1, Math.max(0, swing)) * STEP_TICKS * 0.5) : 0;
}
