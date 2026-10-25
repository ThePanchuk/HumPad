import { clampParam, defaultParams, effectDef, type EffectType } from '../effects';
import { createId } from '../ids';
import { ticksPerBar } from '../time';
import type { AutomationPoint, Project, Tick, Track, TrackId } from '../types';
import { arrangementEnd } from './arrangement';

// Mixer, Effekte und Lautstärke-Automation. Mutierend auf Immer-Drafts.

export const MIN_DB = -60;
export const MAX_DB = 6;

function track(p: Project, id: TrackId): Track | undefined {
  return p.tracks.find((t) => t.id === id);
}

export function setTrackVolume(p: Project, id: TrackId, db: number): void {
  const t = track(p, id);
  if (t) t.volumeDb = Math.round(Math.min(MAX_DB, Math.max(MIN_DB, db)) * 10) / 10;
}

export function setTrackPan(p: Project, id: TrackId, pan: number): void {
  const t = track(p, id);
  if (t) t.pan = Math.round(Math.min(1, Math.max(-1, pan)) * 100) / 100;
}

export function setMasterVolume(p: Project, db: number): void {
  p.master.volumeDb = Math.round(Math.min(MAX_DB, Math.max(MIN_DB, db)) * 10) / 10;
}

// ── Effekte ──────────────────────────────────────────────────────────────

export function addEffect(p: Project, trackId: TrackId, type: EffectType): string | null {
  const t = track(p, trackId);
  if (!t || !effectDef(type)) return null;
  const id = createId('fx');
  t.effects.push({ id, type, enabled: true, params: defaultParams(type) });
  return id;
}

export function removeEffect(p: Project, trackId: TrackId, effectId: string): void {
  const t = track(p, trackId);
  if (t) t.effects = t.effects.filter((e) => e.id !== effectId);
}

export function toggleEffect(p: Project, trackId: TrackId, effectId: string): void {
  const e = track(p, trackId)?.effects.find((x) => x.id === effectId);
  if (e) e.enabled = !e.enabled;
}

/** Effekt in der Kette nach oben (-1) oder unten (+1) schieben. */
export function moveEffect(p: Project, trackId: TrackId, effectId: string, dir: -1 | 1): void {
  const t = track(p, trackId);
  if (!t) return;
  const i = t.effects.findIndex((e) => e.id === effectId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= t.effects.length) return;
  const [e] = t.effects.splice(i, 1);
  t.effects.splice(j, 0, e);
}

export function setEffectParam(p: Project, trackId: TrackId, effectId: string, key: string, value: number): void {
  const e = track(p, trackId)?.effects.find((x) => x.id === effectId);
  const def = e && effectDef(e.type)?.params.find((d) => d.key === key);
  if (e && def) e.params[key] = clampParam(def, value);
}

// ── Lautstärke-Automation ────────────────────────────────────────────────

/** Lautstärkefaktor (0–1) an einem Song-Tick: linear zwischen den Punkten, außerhalb gehalten. */
export function automationGain(points: AutomationPoint[], tick: Tick): number {
  if (points.length === 0) return 1;
  if (tick <= points[0].tick) return points[0].gain;
  const last = points[points.length - 1];
  if (tick >= last.tick) return last.gain;
  for (let i = 1; i < points.length; i++) {
    const b = points[i];
    if (tick <= b.tick) {
      const a = points[i - 1];
      return b.tick === a.tick ? b.gain : a.gain + ((b.gain - a.gain) * (tick - a.tick)) / (b.tick - a.tick);
    }
  }
  return last.gain;
}

const sortPoints = (pts: AutomationPoint[]) => pts.sort((a, b) => a.tick - b.tick);
const clampGain = (g: number) => Math.round(Math.min(1, Math.max(0, g)) * 1000) / 1000;

/** Fügt einen Punkt ein und gibt seinen Index (nach dem Sortieren) zurück. */
export function addAutomationPoint(p: Project, trackId: TrackId, tick: Tick, gain: number): number {
  const t = track(p, trackId);
  if (!t) return -1;
  const pt = { tick: Math.max(0, Math.round(tick)), gain: clampGain(gain) };
  t.automation.volume.push(pt);
  sortPoints(t.automation.volume);
  return t.automation.volume.indexOf(t.automation.volume.find((x) => x.tick === pt.tick && x.gain === pt.gain)!);
}

/** Verschiebt einen Punkt; gibt den neuen Index zurück. */
export function moveAutomationPoint(p: Project, trackId: TrackId, index: number, tick: Tick, gain: number): number {
  const t = track(p, trackId);
  const pts = t?.automation.volume;
  if (!pts || !pts[index]) return index;
  const pt = pts[index];
  pt.tick = Math.max(0, Math.round(tick));
  pt.gain = clampGain(gain);
  sortPoints(pts);
  return pts.indexOf(pt);
}

export function removeAutomationPoint(p: Project, trackId: TrackId, index: number): void {
  const t = track(p, trackId);
  if (t) t.automation.volume.splice(index, 1);
}

export function clearAutomation(p: Project, trackId: TrackId): void {
  const t = track(p, trackId);
  if (t) t.automation.volume = [];
}

/** Bereich, in dem eine Spur im Arrangement Clips hat (sonst das ganze Arrangement). */
function trackSpan(p: Project, trackId: TrackId): { start: Tick; end: Tick } {
  const pls = p.arrangement.filter((pl) => p.clips[pl.clipId]?.trackId === trackId);
  if (pls.length === 0) return { start: 0, end: Math.max(arrangementEnd(p), 4 * ticksPerBar(p.timeSig)) };
  return { start: Math.min(...pls.map((pl) => pl.start)), end: Math.max(...pls.map((pl) => pl.start + pl.length)) };
}

/** Fade-In über `bars` Takte ab dem ersten Clip der Spur (ersetzt Punkte in diesem Bereich). */
export function addFadeIn(p: Project, trackId: TrackId, bars: number): void {
  const t = track(p, trackId);
  if (!t) return;
  const { start } = trackSpan(p, trackId);
  const end = start + Math.max(1, bars) * ticksPerBar(p.timeSig);
  t.automation.volume = t.automation.volume.filter((pt) => pt.tick < start || pt.tick > end);
  t.automation.volume.push({ tick: start, gain: 0 }, { tick: end, gain: 1 });
  sortPoints(t.automation.volume);
}

/** Fade-Out über `bars` Takte bis zum Ende des letzten Clips der Spur. */
export function addFadeOut(p: Project, trackId: TrackId, bars: number): void {
  const t = track(p, trackId);
  if (!t) return;
  const { end } = trackSpan(p, trackId);
  const start = Math.max(0, end - Math.max(1, bars) * ticksPerBar(p.timeSig));
  t.automation.volume = t.automation.volume.filter((pt) => pt.tick < start || pt.tick > end);
  t.automation.volume.push({ tick: start, gain: 1 }, { tick: end, gain: 0 });
  sortPoints(t.automation.volume);
}
