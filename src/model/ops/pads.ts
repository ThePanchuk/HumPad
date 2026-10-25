import type { ClipId, PadMode, PadSlot, Project } from '../types';

// Pads der Loopstation: Jeder Clip liegt auf einem eigenen Pad. Gespeichert werden
// nur Reihenfolge und Startmodus; neue Clips erscheinen automatisch hinten (freies Pad).

export const PADS_PER_BANK = 10;

/** Alle Pads: gespeicherte zuerst, dann noch fehlende Clips in Spur-Reihenfolge. */
export function padList(p: Project): PadSlot[] {
  const seen = new Set<ClipId>();
  const out: PadSlot[] = [];
  for (const s of p.pads) {
    if (p.clips[s.clipId] && !seen.has(s.clipId)) {
      out.push({ clipId: s.clipId, mode: s.mode });
      seen.add(s.clipId);
    }
  }
  for (const t of p.tracks) {
    for (const c of Object.values(p.clips)) {
      if (c.trackId === t.id && !seen.has(c.id)) {
        out.push({ clipId: c.id, mode: 'start' });
        seen.add(c.id);
      }
    }
  }
  return out;
}

/** Aktuelle Belegung festschreiben – danach landen neue Clips auf dem nächsten freien Pad hinten. */
export function freezePads(p: Project): void {
  p.pads = padList(p);
}

/** Startmodus eines Pads setzen (schreibt die vollständige Liste fest). */
export function setPadMode(p: Project, clipId: ClipId, mode: PadMode): void {
  p.pads = padList(p).map((s) => (s.clipId === clipId ? { ...s, mode } : s));
}

export function padCount(p: Project): number {
  return padList(p).length;
}

export function bankCount(p: Project): number {
  return Math.max(1, Math.ceil(padCount(p) / PADS_PER_BANK));
}
