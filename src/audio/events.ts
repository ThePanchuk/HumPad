import { ticksPerBar, ticksPerBeat } from '../model/time';
import { STEP_TICKS, swingOffset } from '../model/ops/steps';
import type { Clip, ClipId, Project, Tick, TimeSignature, TrackId } from '../model/types';

const SWING_MAX = STEP_TICKS / 2;

// Reine Ereignislogik: Welche Noten/Klicks fallen in ein Fenster der globalen
// Transport-Zeit? Der Transport läuft linear (ohne Tone-Loop); Wiederholungen
// werden hier berechnet. Dieselbe Logik dient später Offline-Export und Pads.

/** Mehrere Clips gleichzeitig ab Tick 0; jeder wiederholt sich nach seiner eigenen Länge. */
export type PlayState = {
  mode: 'clips';
  clipIds: ClipId[];
  loop: boolean;
  /** Clips beginnen erst bei diesem globalen Tick (z. B. nach einem Vorzähler). */
  offset?: Tick;
  /** Metronom unabhängig von der Einstellung (Aufnahme). */
  forceClick?: boolean;
};

export interface NoteEvent {
  kind: 'note';
  tick: Tick; // global
  trackId: TrackId;
  pitch: number;
  duration: Tick;
  velocity: number;
}

export interface ClickEvent {
  kind: 'click';
  tick: Tick;
  accent: boolean;
}

export type ScheduledEvent = NoteEvent | ClickEvent;

/** Noten eines Clips im globalen Fenster [from, to). Der Clip beginnt bei Tick 0. */
export function clipEvents(clip: Clip, from: Tick, to: Tick, loop: boolean): NoteEvent[] {
  const len = clip.length;
  const out: NoteEvent[] = [];
  if (to <= from || len <= 0) return out;
  // Swing verschiebt nur Drum-Noten auf der zweiten Sechzehntel eines Achtels (höchstens 60 Ticks).
  const swing = (start: Tick) => (clip.kind === 'drums' && clip.swing ? swingOffset(start, clip.swing) : 0);
  const firstCycle = loop ? Math.floor((from - SWING_MAX) / len) : 0;
  const lastCycle = loop ? Math.floor((to - 1) / len) : 0;
  for (let c = firstCycle; c <= lastCycle; c++) {
    const base = c * len;
    for (const n of clip.notes) {
      if (n.start >= len) continue; // hinter dem Clip-Ende: stumm
      const t = base + n.start + swing(n.start);
      if (t < from || t >= to) continue;
      out.push({
        kind: 'note',
        tick: t,
        trackId: clip.trackId,
        pitch: n.pitch,
        duration: Math.min(n.duration, len - n.start),
        velocity: n.velocity,
      });
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Metronom-Klicks auf jeder Zählzeit, betont auf der Eins. */
export function metronomeEvents(timeSig: TimeSignature, from: Tick, to: Tick): ClickEvent[] {
  const beat = ticksPerBeat(timeSig);
  const bar = ticksPerBar(timeSig);
  const out: ClickEvent[] = [];
  for (let t = Math.ceil(from / beat) * beat; t < to; t += beat) {
    out.push({ kind: 'click', tick: t, accent: t % bar === 0 });
  }
  return out;
}

/** Ende der Wiedergabe (globaler Tick) oder null bei Endlosschleife: Länge des längsten Clips. */
export function playbackEnd(project: Project, state: PlayState): Tick | null {
  if (state.loop) return null;
  return (state.offset ?? 0) + Math.max(0, ...state.clipIds.map((id) => project.clips[id]?.length ?? 0));
}

/** Position innerhalb eines Clips für den Abspielkopf. */
export function clipPosition(globalTick: Tick, clipLength: Tick, loop: boolean): Tick {
  if (clipLength <= 0) return 0;
  return loop ? ((globalTick % clipLength) + clipLength) % clipLength : Math.min(globalTick, clipLength);
}

export function collectEvents(
  project: Project,
  state: PlayState,
  from: Tick,
  to: Tick,
  metronome: boolean,
): ScheduledEvent[] {
  const events: ScheduledEvent[] = [];
  const end = playbackEnd(project, state);
  const until = end === null ? to : Math.min(to, end);
  const offset = state.offset ?? 0;
  for (const id of state.clipIds) {
    const clip = project.clips[id];
    if (clip && project.tracks.some((t) => t.id === clip.trackId) && until > offset) {
      const evs = clipEvents(clip, Math.max(0, from - offset), until - offset, state.loop);
      events.push(...evs.map((e) => ({ ...e, tick: e.tick + offset })));
    }
  }
  if (metronome || state.forceClick) events.push(...metronomeEvents(project.timeSig, from, until));
  return events.sort((a, b) => a.tick - b.tick);
}
