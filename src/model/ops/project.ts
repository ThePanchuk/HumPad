import { ticksPerBar } from '../time';
import type { Project, TimeSignature } from '../types';

// Projektweite Änderungen. Arbeiten auf Immer-Drafts (mutierend) –
// außerhalb von Immer auf einer Kopie aufrufen.

export const MIN_BPM = 40;
export const MAX_BPM = 240;

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm * 10) / 10));
}

/**
 * Neue Taktart: Clips behalten ihre Anzahl Takte, Noten ihre Position in Ticks.
 * Der Loop-Bereich wird ebenfalls in Takten umgerechnet.
 */
export function setTimeSignature(p: Project, timeSig: TimeSignature): void {
  const oldBar = ticksPerBar(p.timeSig);
  const newBar = ticksPerBar(timeSig);
  p.timeSig = timeSig;
  for (const clip of Object.values(p.clips)) {
    const bars = Math.max(1, Math.round(clip.length / oldBar));
    clip.length = bars * newBar;
  }
  p.loop.start = Math.round(p.loop.start / oldBar) * newBar;
  p.loop.end = Math.max(newBar, Math.round(p.loop.end / oldBar) * newBar);
}

export function setClipBars(p: Project, clipId: string, bars: number): void {
  const clip = p.clips[clipId];
  if (!clip) return;
  clip.length = Math.max(1, Math.min(64, Math.round(bars))) * ticksPerBar(p.timeSig);
}
