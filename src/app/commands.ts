import { createNote, createProject } from '../model/factory';
import { ProjectFormatError } from '../model/schema';
import { cloneNotes, deleteNotes, moveNotes, selectionSpan, sortNotes } from '../model/ops/notes';
import { clampBpm, setClipBars, setTimeSignature } from '../model/ops/project';
import { quantizeNotes } from '../model/ops/quantize';
import { floorTick, gridTicks, ticksPerBar } from '../model/time';
import type { Clip, Key, Note, TimeSignature } from '../model/types';
import { forgetFileHandle, openProjectFile, saveProjectFile } from '../persistence/fileio';
import { engine, projectStore, uiStore } from './singletons';

// Befehle, die UI, Tastatur und Test-Harness gemeinsam nutzen.

const ps = () => projectStore.getState();
const ui = () => uiStore.getState();

export function activeClip(): Clip | null {
  const id = ui().activeClipId;
  return id ? (ps().project.clips[id] ?? null) : null;
}

function status(msg: string): void {
  ui().set({ status: msg });
}

/** Ändert die Noten des aktiven Clips über eine reine Funktion. */
export function editNotes(label: string, fn: (notes: Note[], clip: Clip) => Note[], coalesceKey?: string): void {
  const clip = activeClip();
  if (!clip) return;
  ps().dispatch(
    label,
    (p) => {
      const c = p.clips[clip.id];
      c.notes = fn(c.notes as Note[], c as Clip);
    },
    coalesceKey ? { coalesceKey } : undefined,
  );
}

function selectedIds(): Set<string> {
  const clip = activeClip();
  if (!clip) return new Set();
  const sel = ui().selection;
  return new Set(clip.notes.filter((n) => sel.has(n.id)).map((n) => n.id));
}

// ── Transport ────────────────────────────────────────────────────────────

function playState() {
  const clip = activeClip();
  return clip ? { mode: 'clip' as const, clipId: clip.id, loop: ps().project.loop.enabled } : null;
}

export async function togglePlay(): Promise<void> {
  if (engine.isPlaying) {
    engine.stop();
    return;
  }
  const state = playState();
  if (state) await engine.play(state);
}

export function stop(): void {
  engine.stop();
}

export function toggleLoop(): void {
  ps().dispatch('Loop umschalten', (p) => {
    p.loop.enabled = !p.loop.enabled;
  });
  const state = playState();
  if (state) engine.updatePlayState(state);
}

export function toggleMetronome(): void {
  ui().set({ metronome: !ui().metronome });
}

export function setBpm(bpm: number): void {
  const v = clampBpm(bpm);
  ps().dispatch(
    'Tempo ändern',
    (p) => {
      p.bpm = v;
    },
    { coalesceKey: 'bpm' },
  );
}

export function setTimeSig(ts: TimeSignature): void {
  ps().dispatch('Taktart ändern', (p) => setTimeSignature(p, ts));
}

export function setKey(key: Key): void {
  ps().dispatch('Tonart ändern', (p) => {
    p.key = key;
  });
}

export function setActiveClipBars(bars: number): void {
  const clip = activeClip();
  if (!clip) return;
  ps().dispatch('Clip-Länge ändern', (p) => setClipBars(p, clip.id, bars));
}

export function renameProject(name: string): void {
  ps().dispatch(
    'Projekt umbenennen',
    (p) => {
      p.name = name;
    },
    { coalesceKey: 'name' },
  );
}

// ── Noten ────────────────────────────────────────────────────────────────

export function addNote(pitch: number, start: number, duration: number, velocity = 0.8): Note | null {
  const clip = activeClip();
  if (!clip) return null;
  const note = createNote(pitch, start, duration, velocity);
  editNotes('Note setzen', (notes) => [...notes, note]);
  return note;
}

export function selectAll(): void {
  const clip = activeClip();
  if (clip) ui().set({ selection: new Set(clip.notes.map((n) => n.id)) });
}

export function clearSelection(): void {
  ui().set({ selection: new Set() });
}

export function deleteSelection(): void {
  const ids = selectedIds();
  if (ids.size === 0) return;
  editNotes(ids.size === 1 ? 'Note löschen' : 'Noten löschen', (notes) => deleteNotes(notes, ids));
  clearSelection();
}

/** Pfeiltasten: Tonhöhe bzw. Position der Auswahl. */
export function nudgeSelection(dTick: number, dPitch: number): void {
  const ids = selectedIds();
  if (ids.size === 0) return;
  editNotes(dPitch !== 0 ? 'Transponieren' : 'Verschieben', (notes) => moveNotes(notes, ids, dTick, dPitch), 'nudge');
  if (dPitch !== 0) {
    const clip = activeClip();
    const first = clip?.notes.find((n) => ids.has(n.id));
    if (clip && first) void engine.preview(clip.trackId, first.pitch, first.velocity, 0.2);
  }
}

export function nudgeByGrid(dir: -1 | 1, bar = false): void {
  const step = bar ? ticksPerBar(ps().project.timeSig) : gridTicks(ui().grid);
  nudgeSelection(dir * step, 0);
}

export function quantize(): void {
  const clip = activeClip();
  if (!clip || clip.notes.length === 0) return;
  const ids = selectedIds();
  const { grid, quantizeStrength, quantizeEnds } = ui();
  editNotes('Quantisieren', (notes) =>
    quantizeNotes(notes, ids.size ? ids : null, {
      grid: gridTicks(grid),
      strength: quantizeStrength,
      quantizeEnd: quantizeEnds,
      clipLength: clip.length,
    }),
  );
  status(
    `${ids.size || clip.notes.length} Noten quantisiert (${Math.round(quantizeStrength * 100)} %, Raster ${grid})`,
  );
}

// ── Zwischenablage ───────────────────────────────────────────────────────

let clipboard: Note[] = [];

export function copySelection(): void {
  const clip = activeClip();
  const ids = selectedIds();
  if (!clip || ids.size === 0) return;
  const sel = clip.notes.filter((n) => ids.has(n.id));
  const span = selectionSpan(sel)!;
  clipboard = sortNotes(sel).map((n) => ({ ...n, start: n.start - span.start }));
  status(`${clipboard.length} Noten kopiert`);
}

export function cutSelection(): void {
  copySelection();
  deleteSelection();
}

/** Fügt am Abspielkopf bzw. hinter der aktuellen Auswahl ein. */
export function paste(): void {
  const clip = activeClip();
  if (!clip || clipboard.length === 0) return;
  const ids = selectedIds();
  const span = selectionSpan(clip.notes.filter((n) => ids.has(n.id)));
  const grid = gridTicks(ui().grid);
  const at = span
    ? Math.ceil(span.end / grid) * grid
    : floorTick(engine.playheadTick() ?? 0, ticksPerBar(ps().project.timeSig));
  const pasted = cloneNotes(clipboard, at);
  editNotes('Einfügen', (notes) => [...notes, ...pasted]);
  ui().set({ selection: new Set(pasted.map((n) => n.id)) });
}

/** Auswahl direkt dahinter wiederholen (Strg+D). */
export function duplicateSelection(): void {
  const clip = activeClip();
  const ids = selectedIds();
  if (!clip || ids.size === 0) return;
  const sel = clip.notes.filter((n) => ids.has(n.id));
  const span = selectionSpan(sel)!;
  const grid = gridTicks(ui().grid);
  const len = Math.max(grid, Math.ceil((span.end - span.start) / grid) * grid);
  const copies = cloneNotes(sel, len);
  editNotes('Duplizieren', (notes) => [...notes, ...copies]);
  ui().set({ selection: new Set(copies.map((n) => n.id)) });
}

// ── History ──────────────────────────────────────────────────────────────

export function undo(): void {
  const label = ps().past[ps().past.length - 1]?.label;
  ps().undo();
  if (label) status(`Rückgängig: ${label}`);
}

export function redo(): void {
  const label = ps().future[0]?.label;
  ps().redo();
  if (label) status(`Wiederholt: ${label}`);
}

// ── Datei ────────────────────────────────────────────────────────────────

function confirmDiscard(): boolean {
  const s = ps();
  return s.project === s.savedProject || window.confirm('Ungespeicherte Änderungen verwerfen?');
}

export function newProject(): void {
  if (!confirmDiscard()) return;
  engine.stop();
  forgetFileHandle();
  ps().replaceProject(createProject());
  status('Neues Projekt');
}

export async function openProject(): Promise<void> {
  if (!confirmDiscard()) return;
  try {
    const res = await openProjectFile();
    if (!res) return;
    engine.stop();
    ps().replaceProject(res.project);
    status(`Geöffnet: ${res.name}`);
  } catch (e) {
    const msg = e instanceof ProjectFormatError ? e.message : e instanceof SyntaxError ? 'keine gültige JSON-Datei' : String(e);
    window.alert(`Projekt konnte nicht geladen werden:\n${msg}`);
  }
}

export async function saveProject(saveAs = false): Promise<void> {
  try {
    const name = await saveProjectFile(ps().project, saveAs);
    if (!name) return;
    ps().markSaved();
    status(`Gespeichert: ${name}`);
  } catch (e) {
    window.alert(`Speichern fehlgeschlagen:\n${String(e)}`);
  }
}
