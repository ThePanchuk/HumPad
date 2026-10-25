import type { NoteEvent } from '../audio/events';
import { swingOffset } from '../model/ops/steps';
import type { Clip, ClipId, PadMode, Placement, Project, Tick } from '../model/types';

// Loopstation als reine Logik. Ein globaler Takt läuft durch; jeder aktive Clip
// wiederholt sich nach seiner eigenen Länge. Start/Stopp-Wünsche werden erst an
// der nächsten Taktgrenze ausgeführt – das ruft der Scheduler auf, nicht die Oberfläche.

export interface ActivePad {
  clipId: ClipId;
  mode: PadMode;
  /** Globaler Tick, an dem das Pad gestartet wurde (Taktanfang). */
  startTick: Tick;
}

export interface PadRequest {
  action: 'start' | 'stop';
  mode: PadMode;
}

export interface PadRuntime {
  active: Map<ClipId, ActivePad>;
  pending: Map<ClipId, PadRequest>;
}

export function createPadRuntime(): PadRuntime {
  return { active: new Map(), pending: new Map() };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Pad gedrückt: startet (wartend), stoppt (wartend) oder nimmt einen wartenden
 * Wunsch zurück. Gibt zurück, was nun ansteht.
 */
export function requestToggle(rt: PadRuntime, clipId: ClipId, mode: PadMode): 'start' | 'stop' | 'cancel' {
  if (rt.pending.has(clipId)) {
    rt.pending.delete(clipId);
    return 'cancel';
  }
  const action = rt.active.has(clipId) ? 'stop' : 'start';
  rt.pending.set(clipId, { action, mode });
  return action;
}

/** Alle laufenden Pads zum nächsten Takt stoppen, wartende Starts verwerfen. */
export function requestStopAll(rt: PadRuntime): void {
  rt.pending.clear();
  for (const id of rt.active.keys()) rt.pending.set(id, { action: 'stop', mode: rt.active.get(id)!.mode });
}

/** An einer Taktgrenze: wartende Wünsche ausführen. */
export function applyBoundary(rt: PadRuntime, tick: Tick): { started: ActivePad[]; stopped: ActivePad[] } {
  const started: ActivePad[] = [];
  const stopped: ActivePad[] = [];
  for (const [clipId, req] of rt.pending) {
    if (req.action === 'start') {
      const pad = { clipId, mode: req.mode, startTick: tick };
      rt.active.set(clipId, pad);
      started.push(pad);
    } else {
      const pad = rt.active.get(clipId);
      if (pad) stopped.push(pad);
      rt.active.delete(clipId);
    }
  }
  rt.pending.clear();
  return { started, stopped };
}

/** Nächste Taktgrenze ab einem Tick (liegt der Tick genau auf einer, zählt sie). */
export function nextBoundary(tick: Tick, bar: Tick): Tick {
  return Math.ceil(tick / bar) * bar;
}

/** Position im Clip für ein aktives Pad zum globalen Tick. */
export function padClipPosition(pad: ActivePad, clipLength: Tick, global: Tick): Tick {
  return pad.mode === 'sync' ? mod(global, clipLength) : mod(global - pad.startTick, clipLength);
}

/** Tick, an dem Clip-Tick 0 im ersten Durchlauf läge (Ursprung der Wiederholungen). */
function origin(pad: ActivePad): Tick {
  return pad.mode === 'sync' ? 0 : pad.startTick;
}

/** Noten aller aktiven Pads im globalen Fenster [from, to). */
export function padEvents(p: Project, rt: PadRuntime, from: Tick, to: Tick): NoteEvent[] {
  const out: NoteEvent[] = [];
  for (const pad of rt.active.values()) {
    const clip: Clip | undefined = p.clips[pad.clipId];
    if (!clip || clip.length <= 0) continue;
    const len = clip.length;
    const base = origin(pad);
    const lo = Math.max(from, pad.startTick) - 60; // Swing kann bis 60 Ticks verschieben
    const swing = clip.kind === 'drums' && clip.swing ? clip.swing : 0;
    for (let c = Math.floor((lo - base) / len); c <= Math.floor((to - 1 - base) / len); c++) {
      for (const n of clip.notes) {
        if (n.start >= len) continue;
        const raw = base + c * len + n.start;
        if (raw < pad.startTick) continue;
        const t = raw + (swing ? swingOffset(n.start, swing) : 0);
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
  }
  return out.sort((a, b) => a.tick - b.tick);
}

// ── Performance aufnehmen ────────────────────────────────────────────────

export interface PerfEvent {
  tick: Tick; // globaler Tick (Taktgrenze)
  type: 'start' | 'stop';
  pad: ActivePad;
}

/**
 * Wandelt eine mitgeschnittene Performance in Platzierungen um. `from`/`to` sind die
 * globalen Ticks von Aufnahmebeginn und -ende; Platzierungen beginnen bei `songStart`.
 * Ein „synchron“ gestartetes Pad bekommt den passenden Versatz.
 */
export function performanceToPlacements(
  activeAtStart: ActivePad[],
  events: PerfEvent[],
  from: Tick,
  to: Tick,
  clipLength: (id: ClipId) => Tick,
  songStart: Tick,
): Omit<Placement, 'id'>[] {
  const open = new Map<ClipId, { pad: ActivePad; since: Tick }>();
  for (const pad of activeAtStart) open.set(pad.clipId, { pad, since: from });
  const out: Omit<Placement, 'id'>[] = [];
  const close = (clipId: ClipId, at: Tick) => {
    const o = open.get(clipId);
    if (!o) return;
    open.delete(clipId);
    const a = Math.max(from, o.since);
    const b = Math.min(to, at);
    const len = clipLength(clipId);
    if (b <= a || len <= 0) return;
    out.push({ clipId, start: songStart + (a - from), offset: padClipPosition(o.pad, len, a), length: b - a });
  };
  for (const ev of [...events].sort((x, y) => x.tick - y.tick)) {
    if (ev.tick < from || ev.tick > to) continue;
    if (ev.type === 'start') {
      close(ev.pad.clipId, ev.tick);
      open.set(ev.pad.clipId, { pad: ev.pad, since: ev.tick });
    } else {
      close(ev.pad.clipId, ev.tick);
    }
  }
  for (const id of [...open.keys()]) close(id, to);
  return out.sort((a, b) => a.start - b.start);
}
