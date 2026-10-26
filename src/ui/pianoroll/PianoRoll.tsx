import { useEffect, useRef } from 'react';
import { activeClip, editNotes } from '../../app/commands';
import { engine, projectStore, uiStore } from '../../app/singletons';
import { createNote } from '../../model/factory';
import { cloneNotes, deleteNotes, moveNotes, notesInRect, resizeNotes } from '../../model/ops/notes';
import { floorTick, gridTicks, snapTick, ticksPerBar } from '../../model/time';
import type { Note, NoteId } from '../../model/types';
import {
  drawRoll,
  hitNote,
  KEY_W,
  maxScrollY,
  pxPerTick,
  RULER_H,
  visibleTicks,
  xToTick,
  yToPitch,
  type RollView,
} from './view';

type Drag =
  | {
      kind: 'move';
      x0: number;
      y0: number;
      orig: Note[];
      ids: Set<NoteId>;
      anchor: Note;
      lastDp: number;
      moved: boolean;
      collapseTo: NoteId | null; // Klick ohne Ziehen auf ausgewählte Note → nur diese wählen
    }
  | { kind: 'resize'; x0: number; orig: Note[]; ids: Set<NoteId>; anchor: Note }
  | { kind: 'draw'; noteId: NoteId; start: number }
  | { kind: 'band'; x0: number; y0: number; x1: number; y1: number; base: Set<NoteId> }
  | { kind: 'erase' }
  | { kind: 'keys'; pitch: number }
  | { kind: 'pan'; x0: number; y0: number; tick0: number; scrollY0: number }
  // Zwei Finger: verschieben + horizontal zoomen
  | { kind: 'pinch'; mid0: Pt; dist0: number; zoom0: number; tickAtMid: number; scrollY0: number }
  // Nach dem Pinch: restliche Finger ignorieren, bis alle oben sind
  | { kind: 'ignore' };

type Pt = { x: number; y: number };

const MIN_ZOOM_X = 12;
const MAX_ZOOM_X = 960;
const MIN_ROW = 8;
const MAX_ROW = 32;

export function PianoRoll() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef<RollView>({ scrollTick: 0, scrollY: 0, width: 0, height: 0, zoomX: 96, rowH: 16 });
  const drag = useRef<Drag | null>(null);
  const hover = useRef<number | null>(null);
  const dirty = useRef(true);
  const centered = useRef(false);
  const touches = useRef(new Map<number, Pt>());

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      view.current.width = r.width;
      view.current.height = r.height;
      if (!centered.current && r.height > 0) {
        centerOnNotes();
        centered.current = true;
      }
      clampScroll();
      dirty.current = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const markDirty = () => (dirty.current = true);
    const unsubP = projectStore.subscribe(markDirty);
    const unsubU = uiStore.subscribe((s, prev) => {
      if (s.zoomX !== prev.zoomX || s.zoomY !== prev.zoomY) zoomTo(s.zoomX, s.zoomY);
      if (s.activeClipId !== prev.activeClipId) centerOnNotes();
      markDirty();
    });

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const playhead = engine.playheadTick(uiStore.getState().activeClipId);
      if (playhead !== null) {
        followPlayhead(playhead);
        dirty.current = true;
      }
      if (!dirty.current) return;
      dirty.current = false;
      render(ctx, playhead);
    };
    raf = requestAnimationFrame(frame);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const ui = uiStore.getState();
      if (e.ctrlKey && e.shiftKey) {
        zoomTo(ui.zoomX, clamp(ui.zoomY * (e.deltaY < 0 ? 1.15 : 1 / 1.15), MIN_ROW, MAX_ROW), my);
        uiStore.getState().set({ zoomY: view.current.rowH });
      } else if (e.ctrlKey) {
        zoomTo(clamp(ui.zoomX * (e.deltaY < 0 ? 1.2 : 1 / 1.2), MIN_ZOOM_X, MAX_ZOOM_X), ui.zoomY, undefined, mx);
        uiStore.getState().set({ zoomX: view.current.zoomX });
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const d = e.shiftKey ? e.deltaY : e.deltaX;
        v.scrollTick += d / pxPerTick(v);
      } else {
        v.scrollY += e.deltaY;
      }
      clampScroll();
      dirty.current = true;
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      unsubP();
      unsubU();
      canvas.removeEventListener('wheel', onWheel);
    };
  }, []);

  // ── Ansicht ────────────────────────────────────────────────────────────

  function render(ctx: CanvasRenderingContext2D, playhead: number | null) {
    const { project } = projectStore.getState();
    const ui = uiStore.getState();
    const clip = activeClip();
    const track = clip ? project.tracks.find((t) => t.id === clip.trackId) : undefined;
    const d = drag.current;
    drawRoll(ctx, view.current, {
      notes: clip?.notes ?? [],
      selection: ui.selection,
      clipLength: clip?.length ?? 0,
      color: track?.color ?? '#f5a524',
      timeSig: project.timeSig,
      gridTicks: gridTicks(ui.grid),
      key: project.key,
      showScale: ui.showScale,
      loop: project.loop.enabled,
      playhead,
      hoverPitch: hover.current,
      pressedPitch: d?.kind === 'keys' ? d.pitch : null,
      band: d?.kind === 'band' ? d : null,
      pitchCurve: ui.showPitchCurve ? clip?.pitchCurve : undefined,
    });
  }

  function clampScroll() {
    const v = view.current;
    const clip = activeClip();
    const bar = ticksPerBar(projectStore.getState().project.timeSig);
    const maxTick = Math.max(0, (clip?.length ?? bar) + bar - visibleTicks(v));
    v.scrollTick = clamp(v.scrollTick, 0, maxTick);
    v.scrollY = clamp(v.scrollY, 0, maxScrollY(v));
  }

  function centerOnNotes() {
    const v = view.current;
    v.zoomX = uiStore.getState().zoomX;
    v.rowH = uiStore.getState().zoomY;
    const notes = activeClip()?.notes ?? [];
    const center = notes.length ? notes.reduce((s, n) => s + n.pitch, 0) / notes.length : 66;
    v.scrollY = (127 - center) * v.rowH - (v.height - RULER_H) / 2;
    v.scrollTick = 0;
    clampScroll();
    dirty.current = true;
  }

  /**
   * Zoomt um einen Ankerpunkt (Mausposition), damit der Inhalt dort stehen bleibt.
   * Ohne Anker (Buttons, Tasten) bleibt der linke Rand stehen.
   */
  function zoomTo(zoomX: number, rowH: number, anchorY?: number, anchorX?: number) {
    const v = view.current;
    const ax = anchorX ?? KEY_W;
    const ay = anchorY ?? RULER_H + (v.height - RULER_H) / 2;
    const tickAt = xToTick(v, ax);
    const rowAt = (ay - RULER_H + v.scrollY) / v.rowH;
    v.zoomX = zoomX;
    v.rowH = rowH;
    v.scrollTick = tickAt - (ax - KEY_W) / pxPerTick(v);
    v.scrollY = rowAt * v.rowH - (ay - RULER_H);
    clampScroll();
    dirty.current = true;
  }

  function followPlayhead(tick: number) {
    if (drag.current || !uiStore.getState().followPlayhead) return;
    const v = view.current;
    const vis = visibleTicks(v);
    if (tick < v.scrollTick || tick > v.scrollTick + vis * 0.95) {
      v.scrollTick = Math.max(0, tick - vis * 0.05);
      clampScroll();
    }
  }

  // ── Eingabe ────────────────────────────────────────────────────────────

  function local(e: React.PointerEvent | PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function snapOn(e: { altKey: boolean }) {
    return uiStore.getState().snap !== e.altKey; // Alt kehrt das Einrasten um
  }

  /** `edit`: Rückmeldung beim Bearbeiten (entfällt während der Wiedergabe); sonst bewusstes Vorhören (Klaviatur). */
  function preview(pitch: number, velocity = 0.8, edit = true) {
    const clip = activeClip();
    if (clip) void engine.preview(clip.trackId, pitch, velocity, 0.3, { edit });
  }

  function touchMid(): { mid: Pt; dist: number } {
    const [a, b] = [...touches.current.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const { x, y } = local(e);
    const v = view.current;
    const clip = activeClip();
    if (!clip) return;
    const ui = uiStore.getState();
    const ps = projectStore.getState();
    try {
      canvasRef.current!.setPointerCapture(e.pointerId);
    } catch {
      // Zeiger schon wieder weg (z. B. sehr kurzer Tipp) – ohne Capture weitermachen.
    }

    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x, y });
      if (touches.current.size >= 2) {
        // Zweiter Finger: angefangene Geste verwerfen, auf Verschieben/Zoomen wechseln.
        if (drag.current && drag.current.kind !== 'pinch') ps.cancel();
        const { mid, dist } = touchMid();
        drag.current = { kind: 'pinch', mid0: mid, dist0: dist, zoom0: v.zoomX, tickAtMid: xToTick(v, mid.x), scrollY0: v.scrollY };
        dirty.current = true;
        return;
      }
    }
    if (drag.current?.kind === 'ignore') return;

    if (e.button === 1) {
      e.preventDefault();
      drag.current = { kind: 'pan', x0: x, y0: y, tick0: v.scrollTick, scrollY0: v.scrollY };
      return;
    }
    if (y < RULER_H) return;
    if (x < KEY_W) {
      const pitch = yToPitch(v, y);
      drag.current = { kind: 'keys', pitch };
      preview(pitch, 0.8, false);
      dirty.current = true;
      return;
    }

    const hit = hitNote(v, clip.notes, x, y, e.pointerType === 'touch' ? 14 : 8);
    if (e.button === 2) {
      ps.begin('Delete notes');
      drag.current = { kind: 'erase' };
      if (hit) editNotes('Delete', (notes) => deleteNotes(notes, new Set([hit.note.id])));
      return;
    }
    if (e.button !== 0) return;

    const grid = gridTicks(ui.grid);
    const additive = e.shiftKey;

    if (hit) {
      let selection = new Set(ui.selection);
      let collapseTo: NoteId | null = null;
      if (additive) {
        if (selection.has(hit.note.id)) selection.delete(hit.note.id);
        else selection.add(hit.note.id);
      } else if (!selection.has(hit.note.id)) {
        selection = new Set([hit.note.id]);
      } else {
        collapseTo = hit.note.id;
      }
      if (!selection.has(hit.note.id)) {
        ui.set({ selection });
        return;
      }
      if (hit.zone === 'end') {
        ps.begin('Change length');
        ui.set({ selection });
        drag.current = { kind: 'resize', x0: x, orig: clip.notes, ids: selection, anchor: hit.note };
        return;
      }
      let orig = clip.notes;
      let anchor = hit.note;
      if (e.ctrlKey) {
        // Strg+Ziehen kopiert die Auswahl
        ps.begin('Copy notes');
        const copies = cloneNotes(
          clip.notes.filter((n) => selection.has(n.id)),
          0,
        );
        const anchorIdx = clip.notes.filter((n) => selection.has(n.id)).findIndex((n) => n.id === hit.note.id);
        editNotes('Copy notes', (notes) => [...notes, ...copies]);
        orig = activeClip()!.notes;
        anchor = copies[anchorIdx];
        selection = new Set(copies.map((n) => n.id));
        collapseTo = null;
      } else {
        ps.begin(selection.size > 1 ? 'Move notes' : 'Move note');
      }
      ui.set({ selection });
      drag.current = { kind: 'move', x0: x, y0: y, orig, ids: selection, anchor, lastDp: 0, moved: false, collapseTo };
      preview(anchor.pitch, anchor.velocity);
      return;
    }

    const wantsDraw = ui.tool === 'draw' ? !e.ctrlKey : e.detail >= 2;
    if (wantsDraw) {
      const raw = xToTick(v, x);
      const start = snapOn(e) ? floorTick(raw, grid) : Math.round(raw);
      if (start >= clip.length || start < 0) return;
      const pitch = yToPitch(v, y);
      const duration = Math.min(ui.lastNoteLength, clip.length - start);
      const note = createNote(pitch, start, Math.max(1, duration));
      ps.begin('Draw note');
      editNotes('Draw note', (notes) => [...notes, note]);
      ui.set({ selection: new Set([note.id]) });
      drag.current = { kind: 'draw', noteId: note.id, start };
      preview(pitch);
      return;
    }

    drag.current = { kind: 'band', x0: x, y0: y, x1: x, y1: y, base: additive ? new Set(ui.selection) : new Set() };
    if (!additive) ui.set({ selection: new Set() });
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const { x, y } = local(e);
    const v = view.current;
    const d = drag.current;
    const clip = activeClip();
    const canvas = canvasRef.current!;
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x, y });

    if (!d) {
      const p = y > RULER_H ? yToPitch(v, y) : null;
      if (p !== hover.current) {
        hover.current = p;
        dirty.current = true;
      }
      const hit = clip && x > KEY_W && y > RULER_H ? hitNote(v, clip.notes, x, y) : null;
      canvas.style.cursor = hit ? (hit.zone === 'end' ? 'ew-resize' : 'grab') : x < KEY_W ? 'pointer' : 'crosshair';
      return;
    }
    if (!clip) return;
    const ui = uiStore.getState();
    const grid = gridTicks(ui.grid);

    switch (d.kind) {
      case 'ignore':
        break;
      case 'pinch': {
        if (touches.current.size < 2) break;
        const { mid, dist } = touchMid();
        const zoomX = clamp(d.zoom0 * (dist / d.dist0), MIN_ZOOM_X, MAX_ZOOM_X);
        uiStore.getState().set({ zoomX });
        // Nach dem Store-Abgleich: der Tick unter der Fingermitte bleibt stehen.
        v.zoomX = zoomX;
        v.scrollTick = d.tickAtMid - (mid.x - KEY_W) / pxPerTick(v);
        v.scrollY = d.scrollY0 - (mid.y - d.mid0.y);
        clampScroll();
        dirty.current = true;
        break;
      }
      case 'pan': {
        v.scrollTick = d.tick0 - (x - d.x0) / pxPerTick(v);
        v.scrollY = d.scrollY0 - (y - d.y0);
        clampScroll();
        dirty.current = true;
        break;
      }
      case 'keys': {
        const p = yToPitch(v, y);
        if (p !== d.pitch) {
          d.pitch = p;
          preview(p, 0.8, false);
          dirty.current = true;
        }
        break;
      }
      case 'erase': {
        const hit = hitNote(v, clip.notes, x, y);
        if (hit) editNotes('Delete', (notes) => deleteNotes(notes, new Set([hit.note.id])));
        break;
      }
      case 'move': {
        if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 3) return;
        d.moved = true;
        canvas.style.cursor = 'grabbing';
        const rawStart = d.anchor.start + (x - d.x0) / pxPerTick(v);
        const newStart = snapOn(e) ? snapTick(rawStart, grid) : Math.round(rawStart);
        const dt = newStart - d.anchor.start;
        const dp = yToPitch(v, y) - yToPitch(v, d.y0);
        editNotes('Move notes', () => moveNotes(d.orig, d.ids, dt, dp));
        if (dp !== d.lastDp) {
          d.lastDp = dp;
          const moved = activeClip()!.notes.find((n) => n.id === d.anchor.id);
          if (moved) preview(moved.pitch, moved.velocity);
        }
        break;
      }
      case 'resize': {
        const origEnd = d.anchor.start + d.anchor.duration;
        const rawEnd = origEnd + (x - d.x0) / pxPerTick(v);
        let newEnd = snapOn(e) ? snapTick(rawEnd, grid) : Math.round(rawEnd);
        const minDur = snapOn(e) ? grid : 10;
        newEnd = Math.max(newEnd, d.anchor.start + minDur);
        editNotes('Length', () => resizeNotes(d.orig, d.ids, newEnd - origEnd, minDur));
        break;
      }
      case 'draw': {
        const rawEnd = xToTick(v, x);
        const minDur = snapOn(e) ? grid : 10;
        let end = snapOn(e) ? Math.ceil(rawEnd / grid) * grid : Math.round(rawEnd);
        end = clamp(end, d.start + minDur, clip.length);
        editNotes('Length', (notes) => notes.map((n) => (n.id === d.noteId ? { ...n, duration: end - d.start } : n)));
        break;
      }
      case 'band': {
        d.x1 = x;
        d.y1 = y;
        const ids = notesInRect(clip.notes, xToTick(v, d.x0), xToTick(v, x), yToPitch(v, d.y0), yToPitch(v, y));
        ui.set({ selection: new Set([...d.base, ...ids]) });
        dirty.current = true;
        break;
      }
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    touches.current.delete(e.pointerId);
    const d = drag.current;
    if (canvasRef.current!.hasPointerCapture(e.pointerId)) canvasRef.current!.releasePointerCapture(e.pointerId);
    if (d?.kind === 'pinch' || d?.kind === 'ignore') {
      drag.current = touches.current.size > 0 ? { kind: 'ignore' } : null;
      return;
    }
    drag.current = null;
    if (!d) return;
    const ps = projectStore.getState();
    const ui = uiStore.getState();
    switch (d.kind) {
      case 'move':
        ps.commit();
        if (!d.moved && d.collapseTo) ui.set({ selection: new Set([d.collapseTo]) });
        break;
      case 'draw': {
        ps.commit();
        const n = activeClip()?.notes.find((x) => x.id === d.noteId);
        if (n) ui.set({ lastNoteLength: n.duration });
        break;
      }
      case 'resize': {
        ps.commit();
        const n = activeClip()?.notes.find((x) => x.id === d.anchor.id);
        if (n) ui.set({ lastNoteLength: n.duration });
        break;
      }
      case 'erase':
        ps.commit();
        break;
    }
    dirty.current = true;
  }

  function onPointerLeave() {
    if (hover.current !== null) {
      hover.current = null;
      dirty.current = true;
    }
  }

  return (
    <div className="roll" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        data-testid="pianoroll"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onContextMenu={(e) => e.preventDefault()}
        onAuxClick={(e) => e.preventDefault()}
      />
    </div>
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
