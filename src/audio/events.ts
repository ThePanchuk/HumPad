import { ticksPerBar, ticksPerBeat } from '../model/time';
import { arrangementEnd, arrangementEvents } from '../model/ops/arrangement';
import { STEP_TICKS, swingOffset } from '../model/ops/steps';
import { padEvents, type PadRuntime } from '../loopstation/padLogic';
import type { Clip, ClipId, Project, Tick, TimeSignature, TrackId } from '../model/types';

const SWING_MAX = STEP_TICKS / 2;

// Reine Ereignislogik: Welche Noten/Klicks fallen in ein Fenster der globalen
// Transport-Zeit? Der Transport läuft linear (ohne Tone-Loop); Wiederholungen
// werden hier berechnet. Dieselbe Logik dient später Offline-Export und Pads.

/** Mehrere Clips gleichzeitig ab Tick 0; jeder wiederholt sich nach seiner eigenen Länge. */
export type PlayState = ClipsPlayState | ArrangementPlayState | PadsPlayState;

/** Loopstation: globaler Takt läuft durch, aktive Pads spielen nach eigener Länge. */
export type PadsPlayState = {
  mode: 'pads';
  runtime: PadRuntime;
  /** Pads stumm (z. B. beim Einsummen mit „nur Metronom“). */
  mutePads?: boolean;
  forceClick?: boolean;
};

/** Zeitleiste: Song ab `start`, optional in einer Schleife [loop.start, loop.end). */
export type ArrangementPlayState = {
  mode: 'arrangement';
  start: Tick;
  loop: { start: Tick; end: Tick } | null;
  forceClick?: boolean;
};

export type ClipsPlayState = {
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
  if (state.mode === 'pads') return null;
  if (state.mode === 'arrangement') {
    return state.loop ? null : Math.max(0, arrangementEnd(project) - state.start);
  }
  if (state.loop) return null;
  return (state.offset ?? 0) + Math.max(0, ...state.clipIds.map((id) => project.clips[id]?.length ?? 0));
}

/** Position innerhalb eines Clips für den Abspielkopf. */
export function clipPosition(globalTick: Tick, clipLength: Tick, loop: boolean): Tick {
  if (clipLength <= 0) return 0;
  return loop ? ((globalTick % clipLength) + clipLength) % clipLength : Math.min(globalTick, clipLength);
}

/** Gültige Schleife (mindestens ein Takt lang) oder null. */
function loopOf(state: ArrangementPlayState): { start: Tick; end: Tick } | null {
  const l = state.loop;
  return l && l.end - l.start >= 120 ? l : null;
}

/** Startpunkt im Song: bei Schleife innerhalb der Schleife. */
function songStart(state: ArrangementPlayState): Tick {
  const l = loopOf(state);
  return l && (state.start < l.start || state.start >= l.end) ? l.start : state.start;
}

/** Song-Position zum globalen Transport-Tick. */
export function songPosition(state: ArrangementPlayState, global: Tick): Tick {
  const l = loopOf(state);
  const s = songStart(state);
  if (!l) return s + global;
  const len = l.end - l.start;
  return l.start + ((((s - l.start + global) % len) + len) % len);
}

interface SongSegment {
  a: Tick; // Song-Bereich [a, b)
  b: Tick;
  globalAt: Tick; // globaler Tick, zu dem Song-Tick a erklingt
}

/** Zerlegt ein globales Fenster in Song-Abschnitte (an der Schleifengrenze getrennt). */
export function songSegments(state: ArrangementPlayState, from: Tick, to: Tick): SongSegment[] {
  const l = loopOf(state);
  if (!l) {
    const s = songStart(state);
    return [{ a: s + from, b: s + to, globalAt: from }];
  }
  const out: SongSegment[] = [];
  let g = from;
  let pos = songPosition(state, from);
  while (g < to) {
    const len = Math.min(to - g, l.end - pos);
    out.push({ a: pos, b: pos + len, globalAt: g });
    g += len;
    pos = l.start;
  }
  return out;
}

function arrangementCollect(project: Project, state: ArrangementPlayState, from: Tick, to: Tick, metronome: boolean) {
  const events: ScheduledEvent[] = [];
  const end = playbackEnd(project, state);
  const until = end === null ? to : Math.min(to, end);
  if (until <= from) return events;
  for (const seg of songSegments(state, from, until)) {
    const shift = seg.globalAt - seg.a;
    for (const e of arrangementEvents(project, seg.a, seg.b)) events.push({ kind: 'note', ...e, tick: e.tick + shift });
    if (metronome || state.forceClick) {
      for (const c of metronomeEvents(project.timeSig, seg.a, seg.b)) events.push({ ...c, tick: c.tick + shift });
    }
  }
  return events.sort((a, b) => a.tick - b.tick);
}

export function collectEvents(
  project: Project,
  state: PlayState,
  from: Tick,
  to: Tick,
  metronome: boolean,
): ScheduledEvent[] {
  if (state.mode === 'arrangement') return arrangementCollect(project, state, from, to, metronome);
  if (state.mode === 'pads') {
    const events: ScheduledEvent[] = state.mutePads ? [] : padEvents(project, state.runtime, from, to);
    if (metronome || state.forceClick) events.push(...metronomeEvents(project.timeSig, from, to));
    return events.sort((a, b) => a.tick - b.tick);
  }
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
