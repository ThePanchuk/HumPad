import { createClip, createTrack } from '../factory';
import { ticksPerBar } from '../time';
import type { ClipId, Project, TrackId } from '../types';

// Spur-Operationen. Arbeiten auf Immer-Drafts (mutierend) – außerhalb von Immer auf einer Kopie aufrufen.

/** Neue Instrument-Spur mit einem leeren Clip; gibt die neuen IDs zurück. */
export function addInstrumentTrack(
  p: Project,
  presetId: string,
  bars: number,
): { trackId: TrackId; clipId: ClipId } {
  const index = p.tracks.length;
  const track = createTrack('instrument', index, nextTrackName(p));
  track.instrument = { presetId };
  const clip = createClip(track, Math.max(1, Math.round(bars)), p.timeSig, `Melodie ${Object.keys(p.clips).length + 1}`);
  p.tracks.push(track);
  p.clips[clip.id] = clip;
  return { trackId: track.id, clipId: clip.id };
}

/** Neue Drum-Spur mit leerem Drum-Clip. */
export function addDrumTrack(p: Project, kitId: string, bars: number): { trackId: TrackId; clipId: ClipId } {
  const track = createTrack('drums', p.tracks.length, nextTrackName(p, 'Drums'));
  track.instrument = { presetId: kitId };
  const beats = Object.values(p.clips).filter((c) => c.kind === 'drums').length;
  const clip = createClip(track, Math.max(1, Math.round(bars)), p.timeSig, `Beat ${beats + 1}`);
  p.tracks.push(track);
  p.clips[clip.id] = clip;
  return { trackId: track.id, clipId: clip.id };
}

function nextTrackName(p: Project, base = 'Spur'): string {
  const used = new Set(p.tracks.map((t) => t.name));
  const start = base === 'Spur' ? p.tracks.length + 1 : 1;
  for (let i = start; ; i++) {
    const name = `${base} ${i}`;
    if (!used.has(name)) return name;
  }
}

/** Entfernt Spur samt Clips, Platzierungen und Pad-Belegungen. Die letzte Spur bleibt. */
export function removeTrack(p: Project, trackId: TrackId): boolean {
  if (p.tracks.length <= 1) return false;
  const idx = p.tracks.findIndex((t) => t.id === trackId);
  if (idx < 0) return false;
  p.tracks.splice(idx, 1);
  const gone = new Set(Object.values(p.clips).filter((c) => c.trackId === trackId).map((c) => c.id));
  for (const id of gone) delete p.clips[id];
  p.arrangement = p.arrangement.filter((pl) => !gone.has(pl.clipId));
  p.pads = p.pads.map((id) => (id && gone.has(id) ? null : id));
  return true;
}

export function setTrackPreset(p: Project, trackId: TrackId, presetId: string): void {
  const track = p.tracks.find((t) => t.id === trackId);
  if (track) track.instrument = { presetId };
}

export function renameTrack(p: Project, trackId: TrackId, name: string): void {
  const track = p.tracks.find((t) => t.id === trackId);
  if (!track) return;
  track.name = name;
}

/** Erster Clip je Spur in Spur-Reihenfolge (bis zur Bearbeitungsansicht: „der“ Clip der Spur). */
export function mainClipIds(p: Project): ClipId[] {
  const out: ClipId[] = [];
  for (const t of p.tracks) {
    const c = Object.values(p.clips).find((clip) => clip.trackId === t.id);
    if (c) out.push(c.id);
  }
  return out;
}

export function clipBars(p: Project, clipId: ClipId): number {
  const c = p.clips[clipId];
  return c ? Math.round(c.length / ticksPerBar(p.timeSig)) : 0;
}
