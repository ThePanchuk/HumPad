import { drumVoiceForPitch, DRUM_VOICES } from '../../model/drums';
import { placementNotes } from '../../model/ops/arrangement';
import { PPQ, ticksPerBar, ticksPerBeat } from '../../model/time';
import type { Placement, PlacementId, Project, Tick } from '../../model/types';

// Geometrie und Zeichnen der Zeitleiste (Canvas 2D). Keine React-Abhängigkeit.

export const RULER_H = 26;

export interface ArrView {
  scrollTick: number;
  scrollY: number;
  width: number;
  height: number;
  zoom: number; // Pixel pro Viertelnote
  laneH: number;
  headW: number;
}

export const ppt = (v: ArrView) => v.zoom / PPQ;
export const tickToX = (v: ArrView, t: number) => v.headW + (t - v.scrollTick) * ppt(v);
export const xToTick = (v: ArrView, x: number) => v.scrollTick + (x - v.headW) / ppt(v);
export const laneTop = (v: ArrView, i: number) => RULER_H + i * v.laneH - v.scrollY;
export const yToLane = (v: ArrView, y: number) => Math.floor((y - RULER_H + v.scrollY) / v.laneH);
export const visibleTicks = (v: ArrView) => (v.width - v.headW) / ppt(v);

export type PlacementHit = { pl: Placement; lane: number; zone: 'start' | 'end' | 'body' };

export function hitPlacement(v: ArrView, project: Project, x: number, y: number, edge: number): PlacementHit | null {
  const lane = yToLane(v, y);
  const track = project.tracks[lane];
  if (!track) return null;
  for (let i = project.arrangement.length - 1; i >= 0; i--) {
    const pl = project.arrangement[i];
    if (project.clips[pl.clipId]?.trackId !== track.id) continue;
    const x0 = tickToX(v, pl.start);
    const x1 = tickToX(v, pl.start + pl.length);
    if (x < x0 || x > x1) continue;
    const e = Math.min(edge, (x1 - x0) / 3);
    return { pl, lane, zone: x <= x0 + e ? 'start' : x >= x1 - e ? 'end' : 'body' };
  }
  return null;
}

export interface Overlay {
  /** Verschieben: Zielspur-Versatz (Geisterrahmen). */
  moveLaneDelta?: number;
  moveIds?: Set<PlacementId>;
  /** Strecken: neue Länge als Geisterrahmen. */
  stretch?: { id: PlacementId; length: Tick; factor: number };
  /** Schneiden: Bereich bzw. Schnittlinie. */
  cut?: { id: PlacementId; a: Tick; b: Tick };
  /** Ruler: Loop-Auswahl beim Ziehen. */
  loopDrag?: { a: Tick; b: Tick };
}

/** Senkrechter Bereich der Lautstärke-Kurve in einer Spur. */
export function automationBand(v: ArrView, lane: number): { top: number; height: number } {
  return { top: laneTop(v, lane) + 7, height: v.laneH - 14 };
}

export const gainToY = (v: ArrView, lane: number, gain: number) => {
  const b = automationBand(v, lane);
  return b.top + (1 - gain) * b.height;
};

export const yToGain = (v: ArrView, lane: number, y: number) => {
  const b = automationBand(v, lane);
  return Math.min(1, Math.max(0, (b.top + b.height - y) / b.height));
};

/** Punkt der Lautstärke-Kurve unter dem Zeiger. */
export function hitAutomationPoint(v: ArrView, project: Project, x: number, y: number, radius: number): { lane: number; index: number } | null {
  const lane = yToLane(v, y);
  const track = project.tracks[lane];
  if (!track) return null;
  const pts = track.automation.volume;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (Math.hypot(tickToX(v, pts[i].tick) - x, gainToY(v, lane, pts[i].gain) - y) <= radius) return { lane, index: i };
  }
  return null;
}

export interface ArrDrawInput {
  project: Project;
  showAutomation: boolean;
  selection: Set<PlacementId>;
  activeTrackId: string | null;
  playhead: Tick | null;
  start: Tick;
  overlay: Overlay;
}

const C = {
  bg: '#14161b',
  laneA: '#1a1d23',
  laneB: '#171a1f',
  laneActive: '#20242c',
  head: '#1b1e25',
  headActive: '#262b35',
  lineBar: 'rgba(255,255,255,0.18)',
  lineBeat: 'rgba(255,255,255,0.06)',
  ruler: '#1b1e25',
  text: '#e6e9ef',
  muted: '#8d95a5',
  accent: '#f5a524',
  playhead: '#ffdf6b',
};

export function drawArrangement(ctx: CanvasRenderingContext2D, v: ArrView, d: ArrDrawInput): void {
  const { project } = d;
  const W = v.width;
  const H = v.height;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  const bar = ticksPerBar(project.timeSig);
  const beat = ticksPerBeat(project.timeSig);
  const t1 = v.scrollTick + visibleTicks(v);

  // Spuren-Hintergründe
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.headW, RULER_H, W - v.headW, H - RULER_H);
  ctx.clip();
  project.tracks.forEach((t, i) => {
    const y = laneTop(v, i);
    if (y > H || y + v.laneH < RULER_H) return;
    ctx.fillStyle = t.id === d.activeTrackId ? C.laneActive : i % 2 ? C.laneB : C.laneA;
    ctx.fillRect(v.headW, y, W - v.headW, v.laneH);
  });
  // Raster
  const step = beat * ppt(v) >= 10 ? beat : bar;
  for (let t = Math.floor(v.scrollTick / step) * step; t <= t1; t += step) {
    const x = Math.round(tickToX(v, t)) + 0.5;
    ctx.fillStyle = t % bar === 0 ? C.lineBar : C.lineBeat;
    ctx.fillRect(x, RULER_H, 1, H - RULER_H);
  }
  // Loop-Bereich
  if (project.loop.enabled) {
    const xa = tickToX(v, project.loop.start);
    const xb = tickToX(v, project.loop.end);
    ctx.fillStyle = 'rgba(245,165,36,0.06)';
    ctx.fillRect(xa, RULER_H, xb - xa, H - RULER_H);
  }

  // Platzierungen
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  const laneOf = new Map(project.tracks.map((t, i) => [t.id, i]));
  for (const pl of project.arrangement) {
    const clip = project.clips[pl.clipId];
    if (!clip) continue;
    const lane = laneOf.get(clip.trackId);
    if (lane === undefined) continue;
    const track = project.tracks[lane];
    drawPlacement(ctx, v, d, pl, lane, track.color, clip.name, false);
    if (d.overlay.moveIds?.has(pl.id) && d.overlay.moveLaneDelta) {
      drawGhost(ctx, v, pl.start, pl.length, lane + d.overlay.moveLaneDelta);
    }
    if (d.overlay.stretch?.id === pl.id) {
      drawGhost(ctx, v, pl.start, d.overlay.stretch.length, lane, `×${d.overlay.stretch.factor.toFixed(2).replace('.', ',')}`);
    }
    if (d.overlay.cut?.id === pl.id) {
      const { a, b } = d.overlay.cut;
      const y = laneTop(v, lane);
      const xa = tickToX(v, Math.min(a, b));
      const xb = tickToX(v, Math.max(a, b));
      ctx.fillStyle = 'rgba(255,77,94,0.35)';
      ctx.fillRect(xa, y + 2, Math.max(2, xb - xa), v.laneH - 4);
      ctx.fillStyle = '#ff4d5e';
      ctx.fillRect(xa - 1, y, 2, v.laneH);
      if (xb - xa > 2) ctx.fillRect(xb - 1, y, 2, v.laneH);
    }
  }

  if (d.showAutomation) drawAutomation(ctx, v, project);

  if (project.arrangement.length === 0 && !d.showAutomation) {
    ctx.fillStyle = C.muted;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('Klick in eine Spur setzt dort den gewählten Clip ab.', v.headW + 16, RULER_H + Math.min(H - RULER_H, project.tracks.length * v.laneH) / 2);
  }
  ctx.restore();

  drawRuler(ctx, v, d, bar, beat);
  drawHeads(ctx, v, d);

  if (d.playhead !== null) {
    const x = Math.round(tickToX(v, d.playhead)) + 0.5;
    if (x >= v.headW && x <= W) {
      ctx.fillStyle = C.playhead;
      ctx.fillRect(x - 0.5, 0, 2, H);
    }
  }
}

function drawPlacement(
  ctx: CanvasRenderingContext2D,
  v: ArrView,
  d: ArrDrawInput,
  pl: Placement,
  lane: number,
  color: string,
  name: string,
  ghost: boolean,
): void {
  const x0 = tickToX(v, pl.start);
  const w = pl.length * ppt(v);
  const y = laneTop(v, lane) + 3;
  const h = v.laneH - 6;
  if (x0 > v.width || x0 + w < v.headW) return;
  const sel = d.selection.has(pl.id);
  ctx.globalAlpha = ghost ? 0.4 : 1;
  ctx.fillStyle = `${color}40`;
  ctx.fillRect(x0, y, w, h);
  ctx.fillStyle = `${color}cc`;
  ctx.fillRect(x0, y, w, 15);

  // Nähte, an denen sich der Clip wiederholt
  const clip = d.project.clips[pl.clipId];
  if (clip && clip.length > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (let t = clip.length - pl.offset; t < pl.length; t += clip.length) {
      if (t <= 0) continue;
      ctx.fillRect(Math.round(x0 + t * ppt(v)), y + 15, 1, h - 15);
    }
    // Mini-Inhalt
    const notes = placementNotes(clip, pl);
    const top = y + 18;
    const inner = h - 21;
    if (clip.kind === 'drums') {
      const rowH = inner / DRUM_VOICES.length;
      ctx.fillStyle = color;
      for (const n of notes) {
        const row = DRUM_VOICES.findIndex((dv) => dv.pitch === drumVoiceForPitch(n.pitch)?.pitch);
        if (row < 0) continue;
        ctx.fillRect(x0 + n.start * ppt(v), top + row * rowH, Math.max(1.5, 60 * ppt(v)), Math.max(1, rowH - 0.5));
      }
    } else if (notes.length) {
      const lo = Math.min(...clip.notes.map((n) => n.pitch));
      const hi = Math.max(...clip.notes.map((n) => n.pitch));
      const span = Math.max(6, hi - lo + 1);
      const nh = Math.max(1.5, Math.min(4, inner / span));
      ctx.fillStyle = color;
      for (const n of notes) {
        const ny = top + inner - ((n.pitch - lo + 0.5) / span) * inner - nh / 2;
        ctx.fillRect(x0 + n.start * ppt(v), ny, Math.max(1.5, n.duration * ppt(v) - 1), nh);
      }
    }
  }

  ctx.strokeStyle = sel ? '#ffffff' : color;
  ctx.lineWidth = sel ? 2 : 1;
  ctx.strokeRect(x0 + 0.5, y + 0.5, w - 1, h - 1);
  if (w > 24) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 2, y, w - 4, 15);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(name, x0 + 5, y + 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawAutomation(ctx: CanvasRenderingContext2D, v: ArrView, project: Project): void {
  // Clips abdunkeln, damit die Kurven im Vordergrund stehen
  ctx.fillStyle = 'rgba(12,13,16,0.55)';
  ctx.fillRect(v.headW, RULER_H, v.width - v.headW, v.height - RULER_H);
  project.tracks.forEach((t, lane) => {
    const top = laneTop(v, lane);
    if (top > v.height || top + v.laneH < RULER_H) return;
    const pts = t.automation.volume;
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 2;
    if (pts.length === 0) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(v.headW, gainToY(v, lane, 1));
      ctx.lineTo(v.width, gainToY(v, lane, 1));
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = C.muted;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText('100 % – Klick setzt einen Punkt', v.headW + 8, gainToY(v, lane, 1) + 4);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(v.headW, gainToY(v, lane, pts[0].gain));
    for (const pt of pts) ctx.lineTo(tickToX(v, pt.tick), gainToY(v, lane, pt.gain));
    ctx.lineTo(v.width, gainToY(v, lane, pts[pts.length - 1].gain));
    ctx.stroke();
    for (const pt of pts) {
      ctx.beginPath();
      ctx.arc(tickToX(v, pt.tick), gainToY(v, lane, pt.gain), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });
}

function drawGhost(ctx: CanvasRenderingContext2D, v: ArrView, start: Tick, length: Tick, lane: number, label?: string): void {
  const x0 = tickToX(v, start);
  const y = laneTop(v, lane) + 3;
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0 + 0.5, y + 0.5, length * ppt(v) - 1, v.laneH - 7);
  ctx.restore();
  if (label) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x0 + length * ppt(v) + 6, y + (v.laneH - 6) / 2);
  }
}

function drawRuler(ctx: CanvasRenderingContext2D, v: ArrView, d: ArrDrawInput, bar: Tick, beat: Tick): void {
  const W = v.width;
  ctx.fillStyle = C.ruler;
  ctx.fillRect(0, 0, W, RULER_H);
  const loop = d.overlay.loopDrag
    ? { start: Math.min(d.overlay.loopDrag.a, d.overlay.loopDrag.b), end: Math.max(d.overlay.loopDrag.a, d.overlay.loopDrag.b), enabled: true }
    : d.project.loop;
  const xa = Math.max(v.headW, tickToX(v, loop.start));
  const xb = Math.min(W, tickToX(v, loop.end));
  if (xb > xa) {
    ctx.fillStyle = loop.enabled ? 'rgba(245,165,36,0.32)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(xa, RULER_H - 7, xb - xa, 7);
  }
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const barPx = bar * ppt(v);
  const every = barPx < 30 ? Math.ceil(30 / barPx) : 1;
  const t1 = v.scrollTick + visibleTicks(v);
  for (let t = Math.floor(v.scrollTick / beat) * beat; t <= t1; t += beat) {
    const x = Math.round(tickToX(v, t)) + 0.5;
    if (x < v.headW) continue;
    if (t % bar === 0) {
      ctx.fillStyle = C.lineBar;
      ctx.fillRect(x, 4, 1, RULER_H - 4);
      const n = t / bar;
      if (n % every === 0) {
        ctx.fillStyle = C.muted;
        ctx.fillText(String(n + 1), x + 4, 11);
      }
    }
  }
  // Startmarke
  const xs = tickToX(v, d.start);
  if (xs >= v.headW && xs <= W) {
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.moveTo(xs - 6, 2);
    ctx.lineTo(xs + 6, 2);
    ctx.lineTo(xs, 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = C.ruler;
  ctx.fillRect(0, 0, v.headW, RULER_H);
  ctx.fillStyle = C.muted;
  ctx.fillText('Spuren', 10, RULER_H / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, RULER_H - 1, W, 1);
}

function drawHeads(ctx: CanvasRenderingContext2D, v: ArrView, d: ArrDrawInput): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, RULER_H, v.headW, v.height - RULER_H);
  ctx.clip();
  ctx.fillStyle = C.head;
  ctx.fillRect(0, RULER_H, v.headW, v.height - RULER_H);
  ctx.textBaseline = 'middle';
  d.project.tracks.forEach((t, i) => {
    const y = laneTop(v, i);
    const active = t.id === d.activeTrackId;
    ctx.fillStyle = active ? C.headActive : C.head;
    ctx.fillRect(0, y, v.headW, v.laneH);
    ctx.fillStyle = t.color;
    ctx.fillRect(0, y + 3, 4, v.laneH - 6);
    ctx.fillStyle = t.mute ? C.muted : C.text;
    ctx.font = '600 12px system-ui, sans-serif';
    clipText(ctx, t.name, 12, y + v.laneH / 2 - 7, v.headW - 18);
    ctx.fillStyle = C.muted;
    ctx.font = '11px system-ui, sans-serif';
    clipText(ctx, t.kind === 'drums' ? 'Drums' : t.mute ? 'stumm' : 'Instrument', 12, y + v.laneH / 2 + 8, v.headW - 18);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + v.laneH - 1, v.headW, 1);
  });
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(v.headW - 1, RULER_H, 1, v.height - RULER_H);
  ctx.restore();
}

function clipText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number): void {
  let t = text;
  while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
  ctx.fillText(t === text ? t : `${t.slice(0, -1)}…`, x, y);
}
