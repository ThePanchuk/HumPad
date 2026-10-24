import { createId } from '../ids';
import { ticksPerBar } from '../time';
import type { Clip, ClipId, Note, PitchPoint, Placement, PlacementId, Project, Tick, TrackId } from '../types';
import { swingOffset } from './steps';

// Arrangement-Operationen. Platzierungen zeigen ein Fenster eines Clips:
// Position p ∈ [0, length) entspricht Clip-Tick (offset + p) mod clip.length.
// Schneiden und Trimmen ändern nur Platzierungen, Strecken/Stauchen ändert den Clip.
// Mutierende Funktionen arbeiten auf Immer-Drafts (außerhalb auf einer Kopie aufrufen).

export const MIN_PLACEMENT: Tick = 30;

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function placementTrack(p: Project, pl: Placement): TrackId | undefined {
  return p.clips[pl.clipId]?.trackId;
}

/** Ende des Arrangements (letzte Platzierung), 0 wenn leer. */
export function arrangementEnd(p: Project): Tick {
  return p.arrangement.reduce((m, pl) => Math.max(m, pl.start + pl.length), 0);
}

/** Wie oft ein Clip benutzt wird (Platzierungen + Pads). */
export function clipUsage(p: Project, clipId: ClipId): number {
  return p.arrangement.filter((pl) => pl.clipId === clipId).length + p.pads.filter((id) => id === clipId).length;
}

/**
 * Noten, die in einer Platzierung erklingen, in Platzierungs-Ticks (0 … length),
 * inkl. Wiederholungen und Versatz. Swing wird nicht eingerechnet.
 */
export function placementNotes(clip: Clip, pl: Placement): Note[] {
  const len = clip.length;
  const out: Note[] = [];
  if (len <= 0) return out;
  const base = -pl.offset; // Platzierungs-Tick, an dem Clip-Tick 0 des ersten Durchlaufs läge
  const firstCycle = Math.floor((0 - base) / len);
  const lastCycle = Math.floor((pl.length - 1 - base) / len);
  for (let c = firstCycle; c <= lastCycle; c++) {
    for (const n of clip.notes) {
      if (n.start >= len) continue;
      const t = base + c * len + n.start;
      if (t < 0 || t >= pl.length) continue;
      const duration = Math.min(n.duration, len - n.start, pl.length - t);
      out.push({ ...n, id: `${n.id}~${c}`, start: t, duration });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Tonhöhenkurve einer Platzierung in Platzierungs-Ticks. */
export function placementCurve(clip: Clip, pl: Placement): PitchPoint[] {
  if (!clip.pitchCurve?.length) return [];
  const len = clip.length;
  const out: PitchPoint[] = [];
  const base = -pl.offset;
  for (let c = Math.floor(-base / len); c <= Math.floor((pl.length - 1 - base) / len); c++) {
    for (const pt of clip.pitchCurve) {
      const t = base + c * len + pt.tick;
      if (t >= 0 && t <= pl.length) out.push({ ...pt, tick: t });
    }
    out.push({ tick: base + (c + 1) * len, midi: null, clarity: 0 }); // Naht nicht verbinden
  }
  return out;
}

export interface PlacementEvent {
  tick: Tick; // Song-Tick
  trackId: TrackId;
  pitch: number;
  duration: Tick;
  velocity: number;
}

/** Noten aller Platzierungen im Song-Fenster [from, to) – mit Swing für Drum-Clips. */
export function arrangementEvents(p: Project, from: Tick, to: Tick): PlacementEvent[] {
  const out: PlacementEvent[] = [];
  for (const pl of p.arrangement) {
    const clip = p.clips[pl.clipId];
    if (!clip || pl.start >= to || pl.start + pl.length <= from) continue;
    const len = clip.length;
    const base = pl.start - pl.offset;
    const x = Math.max(from, pl.start) - 60; // Swing kann bis 60 Ticks verschieben
    const y = Math.min(to, pl.start + pl.length);
    const swing = clip.kind === 'drums' && clip.swing ? clip.swing : 0;
    for (let c = Math.floor((x - base) / len); c <= Math.floor((y - 1 - base) / len); c++) {
      for (const n of clip.notes) {
        if (n.start >= len) continue;
        const raw = base + c * len + n.start;
        if (raw < pl.start || raw >= pl.start + pl.length) continue;
        const t = raw + (swing ? swingOffset(n.start, swing) : 0);
        if (t < from || t >= to) continue;
        out.push({
          tick: t,
          trackId: clip.trackId,
          pitch: n.pitch,
          duration: Math.min(n.duration, len - n.start, pl.start + pl.length - raw),
          velocity: n.velocity,
        });
      }
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

// ── Bearbeiten ───────────────────────────────────────────────────────────

export function placeClip(p: Project, clipId: ClipId, start: Tick, length?: Tick): PlacementId {
  const clip = p.clips[clipId];
  const pl: Placement = { id: createId('p'), clipId, start: Math.max(0, start), offset: 0, length: length ?? clip.length };
  p.arrangement.push(pl);
  return pl.id;
}

export function deletePlacements(p: Project, ids: Set<PlacementId>): void {
  p.arrangement = p.arrangement.filter((pl) => !ids.has(pl.id));
}

function find(p: Project, id: PlacementId): Placement | undefined {
  return p.arrangement.find((pl) => pl.id === id);
}

/**
 * Tiefe Kopie eines Clips. Bewusst ohne structuredClone: Das scheitert an
 * Immer-Entwürfen (Proxys), in denen diese Funktionen meistens laufen.
 */
export function cloneClip(c: Clip): Clip {
  const copy: Clip = { ...c, notes: c.notes.map((n) => ({ ...n })) };
  if (c.pitchCurve) copy.pitchCurve = c.pitchCurve.map((pt) => ({ ...pt }));
  return copy;
}

/** Kopie eines Clips auf einer anderen Spur (gleiche Art). */
export function copyClipToTrack(p: Project, clipId: ClipId, trackId: TrackId): ClipId {
  const src = p.clips[clipId];
  const track = p.tracks.find((t) => t.id === trackId)!;
  const copy: Clip = {
    ...cloneClip(src),
    id: createId('c'),
    trackId,
    color: track.color,
    name: `${src.name} (Kopie)`,
  };
  copy.notes = copy.notes.map((n) => ({ ...n, id: createId('n') }));
  p.clips[copy.id] = copy;
  return copy.id;
}

/**
 * Verschiebt eine Platzierung. Mit anderer Ziel-Spur (gleicher Art) wird der Clip
 * dort als Kopie angelegt – Clips gehören immer zu einer Spur.
 */
export function movePlacement(p: Project, id: PlacementId, start: Tick, targetTrackId?: TrackId): void {
  const pl = find(p, id);
  if (!pl) return;
  pl.start = Math.max(0, Math.round(start));
  const clip = p.clips[pl.clipId];
  if (!targetTrackId || !clip || clip.trackId === targetTrackId) return;
  const target = p.tracks.find((t) => t.id === targetTrackId);
  const kind = target?.kind === 'drums' ? 'drums' : 'notes';
  if (!target || kind !== clip.kind) return;
  pl.clipId = copyClipToTrack(p, clip.id, targetTrackId);
}

/** Teilt an einem Song-Tick. Gibt die IDs [links, rechts] zurück (oder null). */
export function splitPlacement(p: Project, id: PlacementId, at: Tick): [PlacementId, PlacementId] | null {
  const pl = find(p, id);
  const clip = pl && p.clips[pl.clipId];
  if (!pl || !clip) return null;
  const cut = Math.round(at) - pl.start;
  if (cut < MIN_PLACEMENT || pl.length - cut < MIN_PLACEMENT) return null;
  const right: Placement = {
    id: createId('p'),
    clipId: pl.clipId,
    start: pl.start + cut,
    offset: mod(pl.offset + cut, clip.length),
    length: pl.length - cut,
  };
  pl.length = cut;
  p.arrangement.push(right);
  return [pl.id, right.id];
}

/** Entfernt den Bereich [a, b) aus einer Platzierung (Schneiden mit Ziehen). */
export function removeRange(p: Project, id: PlacementId, a: Tick, b: Tick): void {
  const pl = find(p, id);
  if (!pl) return;
  const lo = Math.max(pl.start, Math.min(a, b));
  const hi = Math.min(pl.start + pl.length, Math.max(a, b));
  if (hi - lo < MIN_PLACEMENT) return;
  const end = pl.start + pl.length;
  if (lo <= pl.start + MIN_PLACEMENT && hi >= end - MIN_PLACEMENT) {
    deletePlacements(p, new Set([id]));
    return;
  }
  if (lo <= pl.start + MIN_PLACEMENT) {
    trimPlacement(p, id, 'start', hi);
    return;
  }
  if (hi >= end - MIN_PLACEMENT) {
    trimPlacement(p, id, 'end', lo);
    return;
  }
  const parts = splitPlacement(p, id, hi);
  if (parts) trimPlacement(p, id, 'end', lo);
}

/** Trimmt Anfang oder Ende auf einen Song-Tick, ohne das Tempo zu ändern. Das Ende darf über den Clip hinaus (Wiederholung). */
export function trimPlacement(p: Project, id: PlacementId, edge: 'start' | 'end', at: Tick): void {
  const pl = find(p, id);
  const clip = pl && p.clips[pl.clipId];
  if (!pl || !clip) return;
  const end = pl.start + pl.length;
  if (edge === 'end') {
    pl.length = Math.max(MIN_PLACEMENT, Math.round(at) - pl.start);
  } else {
    const start = Math.max(0, Math.min(Math.round(at), end - MIN_PLACEMENT));
    const d = start - pl.start;
    pl.start = start;
    pl.length = end - start;
    pl.offset = mod(pl.offset + d, clip.length);
  }
}

export function scaleNotes(notes: Note[], factor: number): Note[] {
  return notes.map((n) => ({
    ...n,
    start: Math.round(n.start * factor),
    duration: Math.max(1, Math.round(n.duration * factor)),
  }));
}

/**
 * Strecken/Stauchen: Der sichtbare Inhalt der Platzierung wird proportional auf die
 * neue Länge skaliert (Tonhöhen bleiben). Wird der Clip noch woanders benutzt, bekommt
 * die Platzierung eine eigene Kopie. Clip-Längen bleiben ganze Takte.
 */
export function stretchPlacement(p: Project, id: PlacementId, newLength: Tick): void {
  const pl = find(p, id);
  const clip = pl && p.clips[pl.clipId];
  if (!pl || !clip || newLength < MIN_PLACEMENT || newLength === pl.length) return;
  const factor = newLength / pl.length;
  const bar = ticksPerBar(p.timeSig);
  const notes = scaleNotes(
    placementNotes(clip, pl).map((n) => ({ ...n, id: createId('n') })),
    factor,
  );
  const curve = placementCurve(clip, pl).map((pt) => ({ ...pt, tick: Math.round(pt.tick * factor) }));
  const target: Clip =
    clipUsage(p, clip.id) > 1
      ? (() => {
          const copy: Clip = { ...cloneClip(clip), id: createId('c'), name: `${clip.name} (gestreckt)` };
          p.clips[copy.id] = copy;
          pl.clipId = copy.id;
          return copy;
        })()
      : clip;
  target.notes = notes;
  target.length = Math.max(bar, Math.ceil(newLength / bar) * bar);
  if (curve.length) target.pitchCurve = curve;
  else delete target.pitchCurve;
  pl.offset = 0;
  pl.length = Math.round(newLength);
}

/** Dupliziert Platzierungen direkt hinter die Auswahl (gleiche Spuren). */
export function duplicatePlacements(p: Project, ids: Set<PlacementId>, grid: Tick): PlacementId[] {
  const sel = p.arrangement.filter((pl) => ids.has(pl.id));
  if (sel.length === 0) return [];
  const start = Math.min(...sel.map((pl) => pl.start));
  const end = Math.max(...sel.map((pl) => pl.start + pl.length));
  const shift = Math.max(grid, Math.ceil((end - start) / grid) * grid);
  return sel.map((pl) => {
    const copy = { ...pl, id: createId('p'), start: pl.start + shift };
    p.arrangement.push(copy);
    return copy.id;
  });
}

/** Neuer leerer Clip auf einer Spur. */
export function addClip(p: Project, trackId: TrackId, bars: number): ClipId {
  const track = p.tracks.find((t) => t.id === trackId)!;
  const kind = track.kind === 'drums' ? 'drums' : 'notes';
  const sameKind = Object.values(p.clips).filter((c) => c.kind === kind).length;
  const clip: Clip = {
    id: createId('c'),
    name: `${kind === 'drums' ? 'Beat' : 'Melodie'} ${sameKind + 1}`,
    color: track.color,
    trackId,
    kind,
    length: Math.max(1, bars) * ticksPerBar(p.timeSig),
    notes: [],
  };
  p.clips[clip.id] = clip;
  return clip.id;
}

/** Kopie eines Clips auf derselben Spur. */
export function duplicateClip(p: Project, clipId: ClipId): ClipId {
  const src = p.clips[clipId];
  const id = copyClipToTrack(p, clipId, src.trackId);
  p.clips[id].name = `${src.name} – Kopie`;
  return id;
}

/** Löscht einen Clip samt Platzierungen und Pad-Belegung. Der letzte Clip einer Spur bleibt. */
export function deleteClip(p: Project, clipId: ClipId): boolean {
  const clip = p.clips[clipId];
  if (!clip) return false;
  if (Object.values(p.clips).filter((c) => c.trackId === clip.trackId).length <= 1) return false;
  delete p.clips[clipId];
  p.arrangement = p.arrangement.filter((pl) => pl.clipId !== clipId);
  p.pads = p.pads.map((id) => (id === clipId ? null : id));
  return true;
}
