import { createNote, createProject } from '../model/factory';
import { ProjectFormatError } from '../model/schema';
import { cloneNotes, deleteNotes, moveNotes, selectionSpan, sortNotes } from '../model/ops/notes';
import { clampBpm, setClipBars, setTimeSignature } from '../model/ops/project';
import { quantizeNotes } from '../model/ops/quantize';
import { floorTick, gridTicks, ticksPerBar } from '../model/time';
import { getPattern } from '../model/drumPatterns';
import { patternNotes } from '../model/ops/steps';
import { addDrumTrack, addInstrumentTrack, removeTrack, renameTrack, setTrackPreset } from '../model/ops/tracks';
import type { Clip, Key, Note, TimeSignature, TrackId } from '../model/types';
import type { PlayState } from '../audio/events';
import { forgetFileHandle, openProjectFile, saveProjectFile } from '../persistence/fileio';
import { FOLLOW_KEY, PREVIEW_KEY, saveFlag, type View } from '../state/uiStore';
import { askConfirm, showMessage } from '../ui/common/dialog';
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

/**
 * Zeitleiste: Arrangement ab Startmarke (Loop-Bereich, falls an).
 * Clip-Editor: der aktive Clip – oder je Spur der zuletzt gewählte Clip, wenn „Alle Spuren“ an ist.
 */
function playState(): PlayState | null {
  const p = ps().project;
  if (ui().view === 'pads') return null; // Pads steuert die Loopstation selbst
  if (ui().view !== 'clip') {
    return {
      mode: 'arrangement',
      start: ui().arrStart,
      loop: p.loop.enabled ? { start: p.loop.start, end: p.loop.end } : null,
    };
  }
  const clip = activeClip();
  if (!clip) return null;
  const clipIds = ui().playAll ? p.tracks.map((t) => currentClipOf(t.id)).filter((id): id is string => !!id) : [clip.id];
  if (!clipIds.includes(clip.id)) clipIds.push(clip.id);
  return { mode: 'clips', clipIds, loop: p.loop.enabled };
}

/** Zuletzt gewählter Clip einer Spur (sonst ihr erster). */
export function currentClipOf(trackId: TrackId): string | undefined {
  const p = ps().project;
  const remembered = ui().trackClip[trackId];
  if (remembered && p.clips[remembered]?.trackId === trackId) return remembered;
  return Object.values(p.clips).find((c) => c.trackId === trackId)?.id;
}

/** Nach Spur- oder Clipwechsel die laufende Wiedergabe anpassen. */
function refreshPlayState(): void {
  const state = playState();
  if (state && engine.isPlaying) engine.updatePlayState(state);
}

export async function togglePlay(): Promise<void> {
  if (engine.isPlaying) {
    engine.stop();
    return;
  }
  if (ui().view === 'pads') {
    // In der Pad-Ansicht startet Play nur den durchlaufenden Takt (Metronom nach Einstellung)
    await engine.startPads();
    return;
  }
  const state = playState();
  if (state) await engine.play(state);
}

export function stop(): void {
  engine.stop();
}

export function toggleLoop(): void {
  ps().dispatch('Toggle loop', (p) => {
    p.loop.enabled = !p.loop.enabled;
  });
  refreshPlayState();
}

export function togglePlayAll(): void {
  ui().set({ playAll: !ui().playAll });
  refreshPlayState();
}

export function toggleMetronome(): void {
  ui().set({ metronome: !ui().metronome });
}

export function toggleFollow(): void {
  const on = !ui().followPlayhead;
  ui().set({ followPlayhead: on });
  saveFlag(FOLLOW_KEY, on);
  status(on ? 'Follow on: the view follows the playhead' : 'Follow off: the view stays put');
}

export function togglePreview(): void {
  const on = !ui().previewSounds;
  ui().set({ previewSounds: on });
  saveFlag(PREVIEW_KEY, on);
  if (!on) engine.stopPreviews();
  status(on ? 'Preview on: notes and sounds play when you place, move or choose them' : 'Preview off: only playback makes sound');
}

export function setBpm(bpm: number): void {
  const v = clampBpm(bpm);
  ps().dispatch(
    'Change tempo',
    (p) => {
      p.bpm = v;
    },
    { coalesceKey: 'bpm' },
  );
}

export function setTimeSig(ts: TimeSignature): void {
  ps().dispatch('Change time signature', (p) => setTimeSignature(p, ts));
}

export function setKey(key: Key): void {
  ps().dispatch('Change key', (p) => {
    p.key = key;
  });
}

export function setActiveClipBars(bars: number): void {
  const clip = activeClip();
  if (!clip) return;
  ps().dispatch('Change clip length', (p) => setClipBars(p, clip.id, bars));
}

export function renameProject(name: string): void {
  ps().dispatch(
    'Rename project',
    (p) => {
      p.name = name;
    },
    { coalesceKey: 'name' },
  );
}

// ── Spuren ───────────────────────────────────────────────────────────────

export function selectTrack(trackId: TrackId): void {
  ui().set({ activeTrackId: trackId, activeClipId: currentClipOf(trackId) ?? null, selection: new Set() });
  refreshPlayState();
}

/** Clip zum aktuellen machen (Spur folgt). Optional gleich im Editor öffnen. */
export function selectClip(clipId: string, open = false): void {
  const clip = ps().project.clips[clipId];
  if (!clip) return;
  const switching = open && ui().view !== 'clip';
  if (switching) engine.stop();
  ui().set({
    activeClipId: clipId,
    activeTrackId: clip.trackId,
    selection: new Set(),
    trackClip: { ...ui().trackClip, [clip.trackId]: clipId },
    ...(open ? { view: 'clip' as const } : {}),
  });
  refreshPlayState();
}

export function setView(view: View): void {
  if (ui().view === view) return;
  // Zeitleiste und Mixer spielen beide das Arrangement: dazwischen läuft die Musik weiter.
  const mode = (v: View) => (v === 'clip' ? 'clips' : v === 'pads' ? 'pads' : 'arrangement');
  if (mode(ui().view) !== mode(view)) engine.stop();
  ui().set({ view });
}

export function addTrack(presetId = 'classic-piano'): void {
  const bars = activeClip() ? Math.round(activeClip()!.length / ticksPerBar(ps().project.timeSig)) : 4;
  const created = { trackId: '' };
  ps().dispatch('Add track', (p) => {
    created.trackId = addInstrumentTrack(p, presetId, bars).trackId;
  });
  if (created.trackId) selectTrack(created.trackId);
}

export function addDrums(kitId = 'kit-808'): void {
  const bars = activeClip() ? Math.round(activeClip()!.length / ticksPerBar(ps().project.timeSig)) : 2;
  const created = { trackId: '' };
  ps().dispatch('Add drum track', (p) => {
    created.trackId = addDrumTrack(p, kitId, bars).trackId;
  });
  if (created.trackId) selectTrack(created.trackId);
}

/** Ersetzt den aktiven Drum-Clip durch eine Vorlage (ein Undo-Schritt). */
export function applyDrumPattern(patternId: string): void {
  const clip = activeClip();
  const pattern = getPattern(patternId);
  if (!clip || clip.kind !== 'drums' || !pattern) return;
  ps().dispatch('Insert beat pattern', (p) => {
    const c = p.clips[clip.id];
    c.notes = patternNotes(pattern, c.length, p.timeSig);
    c.swing = pattern.swing;
  });
  status(`Pattern “${pattern.name}” inserted – Ctrl+Z undoes it`);
}

export function setSwing(swing: number): void {
  const clip = activeClip();
  if (!clip) return;
  ps().dispatch(
    'Change swing',
    (p) => {
      p.clips[clip.id].swing = Math.min(1, Math.max(0, swing));
    },
    { coalesceKey: `swing-${clip.id}` },
  );
}

export function clearActiveClip(): void {
  const clip = activeClip();
  if (!clip || clip.notes.length === 0) return;
  editNotes('Clear clip', () => []);
  clearSelection();
  status('Clip cleared – Ctrl+Z brings the notes back');
}

export async function deleteTrack(trackId: TrackId): Promise<void> {
  const p = ps().project;
  const track = p.tracks.find((t) => t.id === trackId);
  if (!track || p.tracks.length <= 1) return;
  const hasNotes = Object.values(p.clips).some((c) => c.trackId === trackId && c.notes.length > 0);
  if (hasNotes && !(await askConfirm(`Delete track “${track.name}” with all its notes?`, 'Delete', { danger: true }))) {
    return;
  }
  ps().dispatch('Delete track', (d) => {
    removeTrack(d, trackId);
  });
  status(`Track “${track.name}” deleted (Ctrl+Z brings it back)`);
  refreshPlayState();
}

export function setTrackName(trackId: TrackId, name: string): void {
  ps().dispatch('Rename track', (p) => renameTrack(p, trackId, name), { coalesceKey: `name-${trackId}` });
}

export function chooseTrackPreset(trackId: TrackId, presetId: string): void {
  ps().dispatch('Choose sound', (p) => setTrackPreset(p, trackId, presetId));
}

export function previewPreset(presetId: string): void {
  void engine.previewPreset(presetId);
}

export function toggleTrackFlag(trackId: TrackId, flag: 'mute' | 'solo'): void {
  ps().dispatch(flag === 'mute' ? 'Toggle mute' : 'Toggle solo', (p) => {
    const t = p.tracks.find((x) => x.id === trackId);
    if (t) t[flag] = !t[flag];
  });
}

// ── Noten ────────────────────────────────────────────────────────────────

export function addNote(pitch: number, start: number, duration: number, velocity = 0.8): Note | null {
  const clip = activeClip();
  if (!clip) return null;
  const note = createNote(pitch, start, duration, velocity);
  editNotes('Add note', (notes) => [...notes, note]);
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
  editNotes(ids.size === 1 ? 'Delete note' : 'Delete notes', (notes) => deleteNotes(notes, ids));
  clearSelection();
}

/** Pfeiltasten: Tonhöhe bzw. Position der Auswahl. */
export function nudgeSelection(dTick: number, dPitch: number): void {
  const ids = selectedIds();
  if (ids.size === 0) return;
  editNotes(dPitch !== 0 ? 'Transpose' : 'Move', (notes) => moveNotes(notes, ids, dTick, dPitch), 'nudge');
  if (dPitch !== 0) {
    const clip = activeClip();
    const first = clip?.notes.find((n) => ids.has(n.id));
    if (clip && first) void engine.preview(clip.trackId, first.pitch, first.velocity, 0.2, { edit: true });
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
  editNotes('Quantize', (notes) =>
    quantizeNotes(notes, ids.size ? ids : null, {
      grid: gridTicks(grid),
      strength: quantizeStrength,
      quantizeEnd: quantizeEnds,
      clipLength: clip.length,
    }),
  );
  status(
    `${ids.size || clip.notes.length} notes quantized (${Math.round(quantizeStrength * 100)}%, grid ${grid})`,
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
  status(`${clipboard.length} notes copied`);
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
    : floorTick(engine.playheadTick(clip.id) ?? 0, ticksPerBar(ps().project.timeSig));
  const pasted = cloneNotes(clipboard, at);
  editNotes('Paste', (notes) => [...notes, ...pasted]);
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
  editNotes('Duplicate', (notes) => [...notes, ...copies]);
  ui().set({ selection: new Set(copies.map((n) => n.id)) });
}

// ── History ──────────────────────────────────────────────────────────────

export function undo(): void {
  const label = ps().past[ps().past.length - 1]?.label;
  ps().undo();
  if (label) status(`Undone: ${label}`);
}

export function redo(): void {
  const label = ps().future[0]?.label;
  ps().redo();
  if (label) status(`Redone: ${label}`);
}

// ── Datei ────────────────────────────────────────────────────────────────

async function confirmDiscard(): Promise<boolean> {
  const s = ps();
  return s.project === s.savedProject || askConfirm('Discard unsaved changes?', 'Discard', { danger: true });
}

export async function newProject(): Promise<void> {
  if (!(await confirmDiscard())) return;
  engine.stop();
  forgetFileHandle();
  ps().replaceProject(createProject());
  status('New project');
}

export async function openProject(): Promise<void> {
  if (!(await confirmDiscard())) return;
  try {
    const res = await openProjectFile();
    if (!res) return;
    engine.stop();
    ps().replaceProject(res.project);
    status(`Opened: ${res.name}`);
  } catch (e) {
    const msg = e instanceof ProjectFormatError ? e.message : e instanceof SyntaxError ? 'not a valid JSON file' : String(e);
    void showMessage(`The project could not be loaded: ${msg}`);
  }
}

export async function saveProject(saveAs = false): Promise<void> {
  try {
    const name = await saveProjectFile(ps().project, saveAs);
    if (!name) return;
    ps().markSaved();
    status(`Saved: ${name}`);
  } catch (e) {
    void showMessage(`Saving failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
