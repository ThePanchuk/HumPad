import { isInScale, isRoot, noteName } from '../../model/scales';
import { PPQ, ticksPerBar, ticksPerBeat } from '../../model/time';
import type { Key, Note, NoteId, PitchPoint, Tick, TimeSignature } from '../../model/types';

// Geometrie und Zeichnen der Piano-Roll (Canvas 2D). Keine React-Abhängigkeit.

export const KEY_W = 64;
export const RULER_H = 26;
export const PITCHES = 128;

export interface RollView {
  scrollTick: number;
  scrollY: number;
  width: number;
  height: number;
  zoomX: number; // Pixel pro Viertelnote
  rowH: number;
}

export const pxPerTick = (v: RollView) => v.zoomX / PPQ;
export const tickToX = (v: RollView, t: number) => KEY_W + (t - v.scrollTick) * pxPerTick(v);
export const xToTick = (v: RollView, x: number) => v.scrollTick + (x - KEY_W) / pxPerTick(v);
export const pitchToY = (v: RollView, p: number) => RULER_H + (PITCHES - 1 - p) * v.rowH - v.scrollY;
export const yToPitch = (v: RollView, y: number) =>
  Math.min(PITCHES - 1, Math.max(0, PITCHES - 1 - Math.floor((y - RULER_H + v.scrollY) / v.rowH)));
export const visibleTicks = (v: RollView) => (v.width - KEY_W) / pxPerTick(v);
export const maxScrollY = (v: RollView) => Math.max(0, PITCHES * v.rowH - (v.height - RULER_H));

const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlackKey = (p: number) => BLACK.has(p % 12);

export type NoteHit = { note: Note; zone: 'body' | 'end' };

/** Oberste Note unter dem Punkt; rechter Rand = Längenänderung. */
export function hitNote(v: RollView, notes: Note[], x: number, y: number, maxEdge = 8): NoteHit | null {
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i];
    const x0 = tickToX(v, n.start);
    const x1 = tickToX(v, n.start + n.duration);
    const y0 = pitchToY(v, n.pitch);
    if (x >= x0 && x <= x1 && y >= y0 && y < y0 + v.rowH) {
      const edge = Math.min(maxEdge, Math.max(3, (x1 - x0) / 3));
      return { note: n, zone: x >= x1 - edge ? 'end' : 'body' };
    }
  }
  return null;
}

export const COLORS = {
  bg: '#14161b',
  rowWhite: '#1d2027',
  rowBlack: '#171a20',
  rowOutOfScale: '#141619',
  rowInScale: '#20242c',
  rowRoot: '#28283a',
  rowHover: 'rgba(255,255,255,0.035)',
  lineBar: 'rgba(255,255,255,0.24)',
  lineBeat: 'rgba(255,255,255,0.11)',
  lineGrid: 'rgba(255,255,255,0.045)',
  lineOctave: 'rgba(255,255,255,0.08)',
  beyondClip: 'rgba(0,0,0,0.45)',
  ruler: '#1b1e25',
  rulerText: '#9aa3b2',
  accent: '#f5a524',
  playhead: '#ffdf6b',
  keyWhite: '#d9dce3',
  keyBlack: '#2a2d35',
  keyLabel: '#555b68',
  keyPressed: '#f5a524',
  band: 'rgba(79,179,255,0.15)',
  bandStroke: '#4fb3ff',
  curve: 'rgba(120,220,255,0.55)',
};

export interface DrawInput {
  notes: Note[];
  selection: Set<NoteId>;
  clipLength: Tick;
  color: string;
  timeSig: TimeSignature;
  gridTicks: Tick;
  key: Key;
  showScale: boolean;
  loop: boolean;
  playhead: Tick | null;
  hoverPitch: number | null;
  pressedPitch: number | null;
  band: { x0: number; y0: number; x1: number; y1: number } | null;
  pitchCurve?: PitchPoint[];
}

export function drawRoll(ctx: CanvasRenderingContext2D, v: RollView, d: DrawInput): void {
  const { width: W, height: H, rowH } = v;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  const pTop = yToPitch(v, RULER_H);
  const pBottom = yToPitch(v, H);

  // Zeilen
  ctx.save();
  ctx.beginPath();
  ctx.rect(KEY_W, RULER_H, W - KEY_W, H - RULER_H);
  ctx.clip();
  for (let p = pBottom; p <= pTop; p++) {
    const y = pitchToY(v, p);
    let fill: string;
    if (d.showScale) fill = isRoot(p, d.key) ? COLORS.rowRoot : isInScale(p, d.key) ? COLORS.rowInScale : COLORS.rowOutOfScale;
    else fill = isBlackKey(p) ? COLORS.rowBlack : COLORS.rowWhite;
    ctx.fillStyle = fill;
    ctx.fillRect(KEY_W, y, W - KEY_W, rowH);
    if (p === d.hoverPitch) {
      ctx.fillStyle = COLORS.rowHover;
      ctx.fillRect(KEY_W, y, W - KEY_W, rowH);
    }
    if (p % 12 === 0) {
      ctx.fillStyle = COLORS.lineOctave;
      ctx.fillRect(KEY_W, y + rowH - 1, W - KEY_W, 1);
    }
  }

  // Senkrechte Linien
  const ppt = pxPerTick(v);
  const bar = ticksPerBar(d.timeSig);
  const beat = ticksPerBeat(d.timeSig);
  const step = d.gridTicks * ppt >= 5 ? d.gridTicks : beat * ppt >= 5 ? beat : bar;
  const t0 = Math.floor(v.scrollTick / step) * step;
  const t1 = v.scrollTick + visibleTicks(v);
  for (let t = t0; t <= t1; t += step) {
    const x = Math.round(tickToX(v, t)) + 0.5;
    ctx.fillStyle = t % bar === 0 ? COLORS.lineBar : t % beat === 0 ? COLORS.lineBeat : COLORS.lineGrid;
    ctx.fillRect(x, RULER_H, 1, H - RULER_H);
  }

  // Tonhöhenkurve (aus der Summ-Erkennung) hinter den Noten
  if (d.pitchCurve?.length) {
    ctx.strokeStyle = COLORS.curve;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let pen = false;
    for (const pt of d.pitchCurve) {
      if (pt.midi === null) {
        pen = false;
        continue;
      }
      const x = tickToX(v, pt.tick);
      const y = pitchToY(v, pt.midi) + rowH / 2;
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.stroke();
  }

  // Noten
  const fontPx = Math.min(11, rowH - 4);
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  for (const n of d.notes) {
    const x = tickToX(v, n.start);
    const w = Math.max(3, n.duration * ppt - 1);
    if (x > W || x + w < KEY_W) continue;
    const y = pitchToY(v, n.pitch);
    if (y > H || y + rowH < RULER_H) continue;
    const sel = d.selection.has(n.id);
    const muted = n.start >= d.clipLength;
    ctx.globalAlpha = muted ? 0.3 : 0.55 + 0.45 * n.velocity;
    ctx.fillStyle = sel ? '#ffffff' : d.color;
    roundRect(ctx, x, y + 1, w, rowH - 2, 3);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = sel ? d.color : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.stroke();
    if (w > 30 && rowH >= 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillText(noteName(n.pitch), x + 4, y + rowH / 2 + 0.5);
    }
  }

  // Bereich hinter dem Clip-Ende
  const xEnd = tickToX(v, d.clipLength);
  if (xEnd < W) {
    ctx.fillStyle = COLORS.beyondClip;
    ctx.fillRect(Math.max(KEY_W, xEnd), RULER_H, W - Math.max(KEY_W, xEnd), H - RULER_H);
  }

  // Auswahlrahmen
  if (d.band) {
    const { x0, y0, x1, y1 } = d.band;
    ctx.fillStyle = COLORS.band;
    ctx.strokeStyle = COLORS.bandStroke;
    ctx.lineWidth = 1;
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.strokeRect(Math.min(x0, x1) + 0.5, Math.min(y0, y1) + 0.5, Math.abs(x1 - x0), Math.abs(y1 - y0));
  }
  ctx.restore();

  drawRuler(ctx, v, d, bar, beat);
  drawKeys(ctx, v, d, pTop, pBottom);

  // Abspielkopf
  if (d.playhead !== null) {
    const x = Math.round(tickToX(v, d.playhead)) + 0.5;
    if (x >= KEY_W && x <= W) {
      ctx.fillStyle = COLORS.playhead;
      ctx.fillRect(x - 0.5, 0, 2, H);
    }
  }
}

function drawRuler(ctx: CanvasRenderingContext2D, v: RollView, d: DrawInput, bar: Tick, beat: Tick): void {
  const W = v.width;
  ctx.fillStyle = COLORS.ruler;
  ctx.fillRect(0, 0, W, RULER_H);
  // Loop-Bereich = Clip
  const xa = Math.max(KEY_W, tickToX(v, 0));
  const xb = Math.min(W, tickToX(v, d.clipLength));
  if (xb > xa) {
    ctx.fillStyle = d.loop ? 'rgba(245,165,36,0.22)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(xa, RULER_H - 6, xb - xa, 6);
  }
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const barPx = bar * pxPerTick(v);
  const every = barPx < 28 ? Math.ceil(28 / barPx) : 1;
  const t1 = v.scrollTick + visibleTicks(v);
  const first = Math.floor(v.scrollTick / beat) * beat;
  for (let t = first; t <= t1; t += beat) {
    const x = Math.round(tickToX(v, t)) + 0.5;
    if (x < KEY_W) continue;
    if (t % bar === 0) {
      const n = t / bar;
      ctx.fillStyle = COLORS.lineBar;
      ctx.fillRect(x, 4, 1, RULER_H - 4);
      if (n % every === 0) {
        ctx.fillStyle = COLORS.rulerText;
        ctx.fillText(String(n + 1), x + 4, 11);
      }
    } else if (beat * pxPerTick(v) >= 8) {
      ctx.fillStyle = COLORS.lineBeat;
      ctx.fillRect(x, RULER_H - 8, 1, 8);
    }
  }
  // Clip-Ende
  const xe = tickToX(v, d.clipLength);
  if (xe >= KEY_W && xe <= W) {
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(xe - 1, 0, 2, RULER_H);
    ctx.beginPath();
    ctx.moveTo(xe - 7, 0);
    ctx.lineTo(xe + 1, 0);
    ctx.lineTo(xe + 1, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLORS.ruler;
  ctx.fillRect(0, 0, KEY_W, RULER_H);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, RULER_H - 1, W, 1);
}

function drawKeys(ctx: CanvasRenderingContext2D, v: RollView, d: DrawInput, pTop: number, pBottom: number): void {
  const { rowH } = v;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, RULER_H, KEY_W, v.height - RULER_H);
  ctx.clip();
  ctx.fillStyle = COLORS.keyWhite;
  ctx.fillRect(0, RULER_H, KEY_W, v.height - RULER_H);
  ctx.font = `600 ${Math.min(10, rowH - 3)}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  for (let p = pBottom; p <= pTop; p++) {
    const y = pitchToY(v, p);
    const black = isBlackKey(p);
    const pressed = p === d.pressedPitch;
    if (black) {
      ctx.fillStyle = pressed ? COLORS.keyPressed : COLORS.keyBlack;
      ctx.fillRect(0, y, KEY_W * 0.62, rowH);
    } else if (pressed) {
      ctx.fillStyle = COLORS.keyPressed;
      ctx.fillRect(0, y, KEY_W, rowH);
    }
    // Trennlinie zwischen E/F und H/C
    if (p % 12 === 4 || p % 12 === 11) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, y, KEY_W, 1);
    }
    if (d.showScale && isInScale(p, d.key)) {
      ctx.fillStyle = isRoot(p, d.key) ? COLORS.accent : 'rgba(245,165,36,0.45)';
      ctx.fillRect(KEY_W - 5, y + 1, 4, rowH - 2);
    }
    if (p % 12 === 0 && rowH >= 8) {
      ctx.fillStyle = COLORS.keyLabel;
      ctx.fillText(noteName(p), KEY_W * 0.66, y + rowH / 2 + 0.5);
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(KEY_W - 1, RULER_H, 1, v.height - RULER_H);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
