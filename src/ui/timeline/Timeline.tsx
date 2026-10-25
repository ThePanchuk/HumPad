import { useEffect, useRef } from 'react';
import { arrGridTicks, setArrStart, setLoopRange } from '../../app/arrangeCommands';
import { currentClipOf, selectClip, selectTrack } from '../../app/commands';
import { engine, projectStore, uiStore } from '../../app/singletons';
import {
  deletePlacements,
  movePlacement,
  placeClip,
  removeRange,
  splitPlacement,
  stretchPlacement,
  trimPlacement,
} from '../../model/ops/arrangement';
import { createId } from '../../model/ids';
import { addAutomationPoint, moveAutomationPoint, removeAutomationPoint } from '../../model/ops/mixer';
import { ticksPerBar } from '../../model/time';
import type { PlacementId, Tick } from '../../model/types';
import {
  drawArrangement,
  hitAutomationPoint,
  hitPlacement,
  ppt,
  RULER_H,
  visibleTicks,
  xToTick,
  yToGain,
  yToLane,
  type ArrView,
  type Overlay,
} from './view';

type Pt = { x: number; y: number };

type Drag =
  | {
      kind: 'move';
      x0: number;
      y0: number;
      anchorId: PlacementId;
      grab: Tick; // Abstand Zeiger ↔ Anfang der Ankerplatzierung
      orig: Map<PlacementId, Tick>;
      lane0: number;
      moved: boolean;
      collapseTo: PlacementId | null;
    }
  | { kind: 'trim'; id: PlacementId; edge: 'start' | 'end' }
  | { kind: 'stretch'; id: PlacementId; start: Tick; length: Tick; newLength: Tick }
  | { kind: 'cut'; id: PlacementId; a: Tick; b: Tick; x0: number }
  | { kind: 'erase' }
  | { kind: 'auto'; trackId: string; lane: number; index: number }
  | { kind: 'ruler'; a: Tick; b: Tick; x0: number }
  | { kind: 'pan'; x0: number; y0: number; tick0: number; scrollY0: number }
  | { kind: 'pinch'; mid0: Pt; dist0: number; zoom0: number; tickAtMid: number; scrollY0: number }
  | { kind: 'ignore' };

const MIN_ZOOM = 4;
const MAX_ZOOM = 240;

export function Timeline() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef<ArrView>({ scrollTick: 0, scrollY: 0, width: 0, height: 0, zoom: 24, laneH: 52, headW: 120 });
  const drag = useRef<Drag | null>(null);
  const overlay = useRef<Overlay>({});
  const dirty = useRef(true);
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
      const v = view.current;
      v.width = r.width;
      v.height = r.height;
      const narrow = r.width < 600;
      v.headW = narrow ? 88 : 120;
      v.laneH = narrow ? 58 : 52;
      v.zoom = uiStore.getState().arrZoom;
      clamp();
      dirty.current = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const unsubP = projectStore.subscribe(() => (dirty.current = true));
    const unsubU = uiStore.subscribe((s, prev) => {
      if (s.arrZoom !== prev.arrZoom && s.arrZoom !== view.current.zoom) {
        view.current.zoom = s.arrZoom;
        clamp();
      }
      dirty.current = true;
    });
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const playhead = engine.songTick();
      if (playhead !== null) {
        follow(playhead);
        dirty.current = true;
      }
      if (!dirty.current) return;
      dirty.current = false;
      const ui = uiStore.getState();
      drawArrangement(ctx, view.current, {
        project: projectStore.getState().project,
        selection: ui.arrSelection,
        activeTrackId: ui.activeTrackId,
        playhead,
        start: ui.arrStart,
        overlay: overlay.current,
        showAutomation: ui.showAutomation,
      });
    };
    raf = requestAnimationFrame(frame);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      if (e.ctrlKey) {
        const at = xToTick(v, mx);
        v.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
        v.scrollTick = at - (mx - v.headW) / ppt(v);
        uiStore.getState().set({ arrZoom: v.zoom });
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        v.scrollTick += (e.shiftKey ? e.deltaY : e.deltaX) / ppt(v);
      } else {
        v.scrollY += e.deltaY;
      }
      clamp();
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

  function clamp() {
    const v = view.current;
    const p = projectStore.getState().project;
    const bar = ticksPerBar(p.timeSig);
    const end = p.arrangement.reduce((m, pl) => Math.max(m, pl.start + pl.length), 0);
    const maxTick = Math.max(0, end + 8 * bar - visibleTicks(v));
    v.scrollTick = Math.min(maxTick, Math.max(0, v.scrollTick));
    const maxY = Math.max(0, p.tracks.length * v.laneH - (v.height - RULER_H) + 20);
    v.scrollY = Math.min(maxY, Math.max(0, v.scrollY));
  }

  function follow(tick: number) {
    if (drag.current || !uiStore.getState().followPlayhead) return;
    const v = view.current;
    const vis = visibleTicks(v);
    if (tick < v.scrollTick || tick > v.scrollTick + vis * 0.95) {
      v.scrollTick = Math.max(0, tick - vis * 0.05);
      clamp();
    }
  }

  function local(e: React.PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  const snap = (t: number, e: { altKey: boolean }, grid = arrGridTicks()) => (e.altKey ? Math.round(t) : Math.round(t / grid) * grid);
  const floorSnap = (t: number, e: { altKey: boolean }) => {
    const g = arrGridTicks();
    return e.altKey ? Math.round(t) : Math.floor(t / g) * g;
  };

  function touchMid() {
    const [a, b] = [...touches.current.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  function setOverlay(o: Overlay) {
    overlay.current = o;
    dirty.current = true;
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const { x, y } = local(e);
    const v = view.current;
    const ps = projectStore.getState();
    const ui = uiStore.getState();
    const project = ps.project;
    try {
      canvasRef.current!.setPointerCapture(e.pointerId);
    } catch {
      // Zeiger bereits weg
    }
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x, y });
      if (touches.current.size >= 2) {
        if (drag.current && drag.current.kind !== 'pinch') ps.cancel();
        setOverlay({});
        const { mid, dist } = touchMid();
        drag.current = { kind: 'pinch', mid0: mid, dist0: dist, zoom0: v.zoom, tickAtMid: xToTick(v, mid.x), scrollY0: v.scrollY };
        return;
      }
    }
    if (drag.current?.kind === 'ignore') return;
    if (e.button === 1) {
      drag.current = { kind: 'pan', x0: x, y0: y, tick0: v.scrollTick, scrollY0: v.scrollY };
      return;
    }

    // Lineal: Klick = Startmarke, Ziehen = Loop-Bereich
    if (y < RULER_H && x > v.headW) {
      const t = snap(xToTick(v, x), e, ticksPerBar(project.timeSig));
      drag.current = { kind: 'ruler', a: t, b: t, x0: x };
      return;
    }
    // Spurkopf: Spur wählen
    if (x < v.headW) {
      const track = project.tracks[yToLane(v, y)];
      if (track) selectTrack(track.id);
      return;
    }

    // Lautstärke-Kurven: Punkte setzen, ziehen, löschen (Rechtsklick/Doppelklick)
    if (ui.showAutomation) {
      const lane = yToLane(v, y);
      const track = project.tracks[lane];
      if (!track) return;
      const radius = e.pointerType === 'touch' ? 14 : 8;
      const pt = hitAutomationPoint(v, project, x, y, radius);
      if (pt && (e.button === 2 || e.detail >= 2)) {
        ps.dispatch('Lautstärke-Punkt löschen', (p) => removeAutomationPoint(p, track.id, pt.index));
        return;
      }
      if (e.button !== 0) return;
      const tick = Math.max(0, snap(xToTick(v, x), e));
      const gain = yToGain(v, lane, y);
      if (pt) {
        ps.begin('Lautstärke-Punkt verschieben');
        drag.current = { kind: 'auto', trackId: track.id, lane, index: pt.index };
      } else {
        ps.begin('Lautstärke-Punkt setzen');
        const out = { index: -1 };
        ps.dispatch('setzen', (p) => {
          out.index = addAutomationPoint(p, track.id, tick, gain);
        });
        drag.current = { kind: 'auto', trackId: track.id, lane, index: out.index };
      }
      ui.set({ status: `Lautstärke ${Math.round(gain * 100)} %` });
      return;
    }

    const edge = e.pointerType === 'touch' ? 16 : 8;
    const hit = hitPlacement(v, project, x, y, edge);
    const tick = xToTick(v, x);

    if (e.button === 2 || ui.arrTool === 'erase') {
      ps.begin('Clips entfernen');
      drag.current = { kind: 'erase' };
      if (hit) ps.dispatch('x', (p) => deletePlacements(p, new Set([hit.pl.id])));
      return;
    }
    if (e.button !== 0) return;

    if (hit && e.detail >= 2 && ui.arrTool === 'pointer') {
      selectClip(hit.pl.clipId, true);
      return;
    }

    if (ui.arrTool === 'cut') {
      if (!hit) return;
      const a = snap(tick, e);
      drag.current = { kind: 'cut', id: hit.pl.id, a, b: a, x0: x };
      setOverlay({ cut: { id: hit.pl.id, a, b: a } });
      return;
    }
    if (ui.arrTool === 'stretch') {
      if (!hit) return;
      ui.set({ arrSelection: new Set([hit.pl.id]) });
      drag.current = { kind: 'stretch', id: hit.pl.id, start: hit.pl.start, length: hit.pl.length, newLength: hit.pl.length };
      setOverlay({ stretch: { id: hit.pl.id, length: hit.pl.length, factor: 1 } });
      return;
    }
    if (ui.arrTool === 'trim' && hit) {
      const mid = hit.pl.start + hit.pl.length / 2;
      const edgeSide = hit.zone === 'body' ? (tick < mid ? 'start' : 'end') : hit.zone;
      ps.begin(edgeSide === 'start' ? 'Anfang trimmen' : 'Ende trimmen');
      ui.set({ arrSelection: new Set([hit.pl.id]) });
      drag.current = { kind: 'trim', id: hit.pl.id, edge: edgeSide };
      return;
    }

    // Zeiger
    if (hit && hit.zone !== 'body' && ui.arrTool === 'pointer') {
      ps.begin(hit.zone === 'start' ? 'Anfang trimmen' : 'Ende trimmen');
      ui.set({ arrSelection: new Set([hit.pl.id]) });
      drag.current = { kind: 'trim', id: hit.pl.id, edge: hit.zone };
      return;
    }

    if (hit) {
      let sel = new Set(ui.arrSelection);
      let collapseTo: PlacementId | null = null;
      if (e.shiftKey) {
        if (sel.has(hit.pl.id)) sel.delete(hit.pl.id);
        else sel.add(hit.pl.id);
        ui.set({ arrSelection: sel });
        if (!sel.has(hit.pl.id)) return;
      } else if (!sel.has(hit.pl.id)) sel = new Set([hit.pl.id]);
      else collapseTo = hit.pl.id;
      let anchorId = hit.pl.id;
      if (e.ctrlKey || e.metaKey) {
        // Strg+Ziehen kopiert: Kopien an gleicher Stelle anlegen und diese verschieben
        ps.begin('In Zeitleiste kopieren');
        const out = { ids: [] as string[] };
        ps.dispatch('kopieren', (p) => {
          for (const q of p.arrangement.filter((r) => sel.has(r.id))) {
            const copy = { ...q, id: createId('p') };
            p.arrangement.push(copy);
            out.ids.push(copy.id);
          }
        });
        const order = [...sel];
        anchorId = out.ids[order.indexOf(hit.pl.id)];
        sel = new Set(out.ids);
        collapseTo = null;
      } else {
        ps.begin(sel.size > 1 ? 'Clips verschieben' : 'Clip verschieben');
      }
      ui.set({ arrSelection: sel });
      const current = projectStore.getState().project;
      const orig = new Map(current.arrangement.filter((q) => sel.has(q.id)).map((q) => [q.id, q.start]));
      drag.current = {
        kind: 'move',
        x0: x,
        y0: y,
        anchorId,
        grab: tick - (orig.get(anchorId) ?? 0),
        orig,
        lane0: hit.lane,
        moved: false,
        collapseTo,
      };
      selectClip(hit.pl.clipId);
      return;
    }

    // Leere Stelle in einer Spur: gewählten Clip dieser Spur ablegen
    const track = project.tracks[yToLane(v, y)];
    if (!track) {
      ui.set({ arrSelection: new Set() });
      return;
    }
    const clipId = currentClipOf(track.id);
    if (!clipId) return;
    const start = floorSnap(tick, e);
    ps.begin('Clip platzieren');
    const out = { id: '' };
    ps.dispatch('platzieren', (p) => {
      out.id = placeClip(p, clipId, start);
    });
    selectClip(clipId);
    ui.set({ arrSelection: new Set([out.id]) });
    drag.current = {
      kind: 'move',
      x0: x,
      y0: y,
      anchorId: out.id,
      grab: tick - start,
      orig: new Map([[out.id, start]]),
      lane0: yToLane(v, y),
      moved: true,
      collapseTo: null,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const { x, y } = local(e);
    const v = view.current;
    const d = drag.current;
    const canvas = canvasRef.current!;
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x, y });
    const project = projectStore.getState().project;

    if (!d && uiStore.getState().showAutomation) {
      const onPoint = y > RULER_H && x > v.headW && hitAutomationPoint(v, project, x, y, 8);
      canvas.style.cursor = y < RULER_H || x < v.headW ? 'pointer' : onPoint ? 'move' : 'crosshair';
      return;
    }
    if (!d) {
      const tool = uiStore.getState().arrTool;
      const hit = y > RULER_H && x > v.headW ? hitPlacement(v, project, x, y, 8) : null;
      canvas.style.cursor =
        y < RULER_H || x < v.headW
          ? 'pointer'
          : tool === 'cut'
            ? 'text'
            : tool === 'erase'
              ? 'not-allowed'
              : tool === 'stretch'
                ? hit
                  ? 'col-resize'
                  : 'default'
                : hit && hit.zone !== 'body'
                  ? 'ew-resize'
                  : hit
                    ? 'grab'
                    : 'copy';
      return;
    }
    const ps = projectStore.getState();
    const tick = xToTick(v, x);
    switch (d.kind) {
      case 'ignore':
        break;
      case 'pinch': {
        if (touches.current.size < 2) break;
        const { mid, dist } = touchMid();
        v.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, d.zoom0 * (dist / d.dist0)));
        uiStore.getState().set({ arrZoom: v.zoom });
        v.scrollTick = d.tickAtMid - (mid.x - v.headW) / ppt(v);
        v.scrollY = d.scrollY0 - (mid.y - d.mid0.y);
        clamp();
        dirty.current = true;
        break;
      }
      case 'pan':
        v.scrollTick = d.tick0 - (x - d.x0) / ppt(v);
        v.scrollY = d.scrollY0 - (y - d.y0);
        clamp();
        dirty.current = true;
        break;
      case 'ruler':
        d.b = snap(tick, e, ticksPerBar(project.timeSig));
        setOverlay({ loopDrag: Math.abs(x - d.x0) > 4 ? { a: d.a, b: d.b } : undefined });
        break;
      case 'auto': {
        const gain = yToGain(v, d.lane, y);
        const at = Math.max(0, snap(tick, e));
        const out = { index: d.index };
        ps.dispatch('verschieben', (p) => {
          out.index = moveAutomationPoint(p, d.trackId, d.index, at, gain);
        });
        d.index = out.index;
        uiStore.getState().set({ status: `Lautstärke ${Math.round(gain * 100)} %` });
        break;
      }
      case 'erase': {
        const hit = hitPlacement(v, project, x, y, 0);
        if (hit) ps.dispatch('x', (p) => deletePlacements(p, new Set([hit.pl.id])));
        break;
      }
      case 'move': {
        if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 4) return;
        d.moved = true;
        canvas.style.cursor = 'grabbing';
        const anchorStart = d.orig.get(d.anchorId) ?? 0;
        const newStart = Math.max(0, snap(tick - d.grab, e));
        const delta = Math.max(-Math.min(...d.orig.values()), newStart - anchorStart);
        ps.dispatch('verschieben', (p) => {
          for (const [id, s] of d.orig) movePlacement(p, id, s + delta);
        });
        const laneDelta = yToLane(v, y) - d.lane0;
        setOverlay(laneDelta ? { moveIds: new Set(d.orig.keys()), moveLaneDelta: laneDelta } : {});
        break;
      }
      case 'trim': {
        const at = snap(tick, e);
        ps.dispatch('trimmen', (p) => trimPlacement(p, d.id, d.edge, at));
        break;
      }
      case 'stretch': {
        const ui = uiStore.getState();
        const raw = tick - d.start;
        const grid = ui.stretchBars && !e.altKey ? ticksPerBar(project.timeSig) : arrGridTicks();
        d.newLength = Math.max(grid, Math.round(raw / grid) * grid);
        setOverlay({ stretch: { id: d.id, length: d.newLength, factor: d.newLength / d.length } });
        break;
      }
      case 'cut':
        d.b = snap(tick, e);
        setOverlay({ cut: { id: d.id, a: d.a, b: Math.abs(x - d.x0) > 4 ? d.b : d.a } });
        break;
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
    setOverlay({});
    if (!d) return;
    const ps = projectStore.getState();
    const ui = uiStore.getState();
    const v = view.current;
    const project = ps.project;
    switch (d.kind) {
      case 'ruler': {
        if (Math.abs(d.b - d.a) >= ticksPerBar(project.timeSig) / 2 && Math.abs(local(e).x - d.x0) > 4) setLoopRange(d.a, d.b);
        else setArrStart(Math.max(0, Math.round(d.a)));
        break;
      }
      case 'move': {
        const laneDelta = yToLane(v, local(e).y) - d.lane0;
        if (laneDelta && d.moved) {
          ps.dispatch('Spur wechseln', (p) => {
            for (const id of d.orig.keys()) {
              const pl = p.arrangement.find((q) => q.id === id);
              const clip = pl && p.clips[pl.clipId];
              const lane = clip ? p.tracks.findIndex((t) => t.id === clip.trackId) : -1;
              const target = p.tracks[lane + laneDelta];
              if (pl && target) movePlacement(p, id, pl.start, target.id);
            }
          });
        }
        ps.commit();
        if (!d.moved && d.collapseTo) ui.set({ arrSelection: new Set([d.collapseTo]) });
        break;
      }
      case 'trim':
      case 'auto':
        ps.commit();
        break;
      case 'erase':
        ps.commit();
        break;
      case 'stretch':
        if (d.newLength !== d.length) {
          const factor = d.newLength / d.length;
          ps.dispatch(factor > 1 ? 'Clip strecken' : 'Clip stauchen', (p) => stretchPlacement(p, d.id, d.newLength));
          ui.set({ status: `${factor > 1 ? 'Gestreckt' : 'Gestaucht'} auf ×${factor.toFixed(2).replace('.', ',')} – Tonhöhen bleiben gleich` });
        }
        break;
      case 'cut': {
        const moved = Math.abs(local(e).x - d.x0) > 4;
        if (moved && d.a !== d.b) ps.dispatch('Bereich herausschneiden', (p) => removeRange(p, d.id, d.a, d.b));
        else ps.dispatch('Clip schneiden', (p) => void splitPlacement(p, d.id, d.a));
        break;
      }
    }
    dirty.current = true;
  }

  function onPointerCancel() {
    const d = drag.current;
    drag.current = null;
    touches.current.clear();
    setOverlay({});
    if (d && (d.kind === 'move' || d.kind === 'trim' || d.kind === 'erase' || d.kind === 'auto')) projectStore.getState().cancel();
  }

  return (
    <div className="timeline" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        data-testid="timeline"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        onAuxClick={(e) => e.preventDefault()}
      />
    </div>
  );
}
