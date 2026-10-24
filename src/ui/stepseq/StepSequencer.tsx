import { useEffect, useMemo, useRef, useState } from 'react';
import { activeClip, editNotes } from '../../app/commands';
import { engine, projectStore, uiStore, useProject, useUi } from '../../app/singletons';
import { DRUM_VOICES } from '../../model/drums';
import { cellKey, setStep, setVelocity, stepMap, stepsPerBar, STEP_TICKS } from '../../model/ops/steps';
import type { NoteId } from '../../model/types';

// Step-Sequencer für Drum-Clips: Zeilen = Drum-Stimmen, Spalten = Sechzehntel.
// Klick schaltet, Ziehen in der Zeile malt bzw. löscht, senkrechtes Ziehen auf
// einem gesetzten Schritt ändert die Anschlagstärke.

type Gesture = {
  mode: 'paint' | 'erase' | 'pending' | 'velocity';
  pitch: number;
  step: number;
  x0: number;
  y0: number;
  v0: number;
  noteId: NoteId | null;
  touched: Set<number>;
};

const DEFAULT_VELOCITY = 0.8;

export function StepSequencer() {
  const clipId = useUi((s) => s.activeClipId);
  const clip = useProject((p) => (clipId ? p.clips[clipId] : undefined));
  const timeSig = useProject((p) => p.timeSig);
  const trackColor = useProject((p) => p.tracks.find((t) => t.id === clip?.trackId)?.color ?? '#f5a524');
  const wrapRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [cellW, setCellW] = useState(28);

  const steps = clip ? Math.round(clip.length / STEP_TICKS) : 0;
  const perBar = stepsPerBar(timeSig);
  const cells = useMemo(() => stepMap(clip?.notes ?? []), [clip?.notes]);

  // Zellbreite an den Platz anpassen; bei vielen Schritten wird gescrollt.
  useEffect(() => {
    const wrap = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const headW = headRef.current?.getBoundingClientRect().width ?? 100;
      const avail = wrap.clientWidth - headW - 4;
      // Schmale Bildschirme: ein Takt (16 Schritte) soll ohne Scrollen passen.
      const minW = wrap.clientWidth < 500 ? 17 : 22;
      setCellW(Math.max(minW, Math.min(44, Math.floor(avail / Math.max(1, steps)))));
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [steps]);

  // Abspielkopf per rAF, ohne React-Renders.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = playheadRef.current;
      if (!el) return;
      const t = engine.playheadTick(uiStore.getState().activeClipId);
      if (t === null) {
        el.style.display = 'none';
        return;
      }
      const headW = headRef.current?.getBoundingClientRect().width ?? 0;
      el.style.display = 'block';
      el.style.transform = `translateX(${headW + (t / STEP_TICKS) * cellW}px)`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cellW]);

  if (!clip) return null;

  const preview = (pitch: number, velocity: number) => void engine.preview(clip.trackId, pitch, velocity, 0.3);

  function cellAt(x: number, y: number): { pitch: number; step: number } | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.ss-cell');
    if (!el || !gridRef.current?.contains(el)) return null;
    return { pitch: Number(el.dataset.pitch), step: Number(el.dataset.step) };
  }

  function current() {
    return stepMap(activeClip()?.notes ?? []);
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();
    try {
      gridRef.current!.setPointerCapture(e.pointerId);
    } catch {
      // Zeiger bereits weg – ohne Capture weiter
    }
    const ps = projectStore.getState();
    const note = current().get(cellKey(cell.pitch, cell.step));
    ps.begin('Schritte bearbeiten');
    if (!note) {
      const v = e.shiftKey ? 1 : DEFAULT_VELOCITY;
      editNotes('Schritt setzen', (n) => setStep(n, cell.pitch, cell.step, v));
      preview(cell.pitch, v);
      gesture.current = { mode: 'paint', ...cell, x0: e.clientX, y0: e.clientY, v0: v, noteId: null, touched: new Set([cell.step]) };
    } else {
      gesture.current = {
        mode: 'pending',
        ...cell,
        x0: e.clientX,
        y0: e.clientY,
        v0: note.velocity,
        noteId: note.id,
        touched: new Set([cell.step]),
      };
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (g.mode === 'pending') {
      if (Math.abs(dy) > 5 && Math.abs(dy) > Math.abs(dx)) g.mode = 'velocity';
      else {
        const cell = cellAt(e.clientX, e.clientY);
        if (cell && cell.pitch === g.pitch && cell.step !== g.step) {
          g.mode = 'erase';
          editNotes('Schritt löschen', (n) => setStep(n, g.pitch, g.step, null));
        } else return;
      }
    }
    if (g.mode === 'velocity') {
      const v = Math.min(1, Math.max(0.05, g.v0 - dy / 90));
      editNotes('Anschlag', (n) => setVelocity(n, g.noteId!, v));
      uiStore.getState().set({ status: `Anschlag ${Math.round(v * 100)} %` });
      return;
    }
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell || cell.pitch !== g.pitch || g.touched.has(cell.step)) return;
    g.touched.add(cell.step);
    const filled = current().has(cellKey(cell.pitch, cell.step));
    if (g.mode === 'paint' && !filled) editNotes('Schritt setzen', (n) => setStep(n, cell.pitch, cell.step, g.v0));
    if (g.mode === 'erase' && filled) editNotes('Schritt löschen', (n) => setStep(n, cell.pitch, cell.step, null));
  }

  function onPointerUp() {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.mode === 'pending') editNotes('Schritt löschen', (n) => setStep(n, g.pitch, g.step, null));
    const many = g.touched.size > 1;
    const label = {
      paint: many ? 'Schritte setzen' : 'Schritt setzen',
      erase: 'Schritte löschen',
      pending: 'Schritt löschen',
      velocity: 'Anschlag ändern',
    }[g.mode];
    projectStore.getState().commit(label);
  }

  function onPointerCancel() {
    gesture.current = null;
    projectStore.getState().cancel();
  }

  const bars = Math.max(1, Math.round(steps / perBar));

  return (
    <div className="stepseq" ref={wrapRef}>
      <div
        className="ss-grid"
        ref={gridRef}
        style={
          {
            '--cell-w': `${cellW}px`,
            '--track': trackColor,
            gridTemplateColumns: `var(--ss-head-w) repeat(${steps}, var(--cell-w))`,
          } as React.CSSProperties
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="ss-corner" ref={headRef}>
          Takt
        </div>
        {Array.from({ length: bars }, (_, b) => (
          <div key={`bar${b}`} className="ss-bar" style={{ gridColumn: `span ${perBar}` }}>
            {b + 1}
          </div>
        ))}
        {DRUM_VOICES.map((voice) => (
          <Row key={voice.id} voice={voice} steps={steps} perBar={perBar} cells={cells} onPreview={preview} />
        ))}
        <div className="ss-playhead" ref={playheadRef} aria-hidden="true" />
      </div>
    </div>
  );
}

function Row({
  voice,
  steps,
  perBar,
  cells,
  onPreview,
}: {
  voice: (typeof DRUM_VOICES)[number];
  steps: number;
  perBar: number;
  cells: Map<string, { velocity: number }>;
  onPreview(pitch: number, velocity: number): void;
}) {
  return (
    <>
      <button className="ss-head" onClick={() => onPreview(voice.pitch, 0.9)} title={`${voice.label} anhören`}>
        {voice.label}
      </button>
      {Array.from({ length: steps }, (_, step) => {
        const note = cells.get(cellKey(voice.pitch, step));
        const cls = [
          'ss-cell',
          note ? 'on' : '',
          step % perBar === 0 ? 'bar-start' : step % 4 === 0 ? 'beat-start' : '',
          Math.floor((step % perBar) / 4) % 2 === 1 ? 'alt' : '',
        ].join(' ');
        return (
          <div
            key={step}
            className={cls}
            data-pitch={voice.pitch}
            data-step={step}
            role="gridcell"
            aria-label={`${voice.label}, Schritt ${step + 1}`}
            aria-pressed={!!note}
          >
            {note && <span className="ss-vel" style={{ height: `${Math.round(note.velocity * 100)}%` }} />}
          </div>
        );
      })}
    </>
  );
}
