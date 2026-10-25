import {
  addClip,
  deleteClip,
  deletePlacements,
  duplicateClip,
  duplicatePlacements,
} from '../model/ops/arrangement';
import { gridTicks, ticksPerBar } from '../model/time';
import type { ClipId, Tick } from '../model/types';
import type { ArrGrid } from '../state/uiStore';
import { askConfirm } from '../ui/common/dialog';
import { activeClip, selectClip } from './commands';
import { engine, projectStore, uiStore } from './singletons';

// Befehle der Zeitleiste (Arrangement) und der Clip-Leiste.

const ps = () => projectStore.getState();
const ui = () => uiStore.getState();

export function arrGridTicks(grid: ArrGrid = ui().arrGrid): Tick {
  return grid === 'bar' ? ticksPerBar(ps().project.timeSig) : gridTicks(grid);
}

export function setLoopRange(a: Tick, b: Tick): void {
  const start = Math.max(0, Math.min(a, b));
  const end = Math.max(a, b);
  ps().dispatch('Loop-Bereich setzen', (p) => {
    p.loop = { enabled: true, start, end };
  });
  restartIfPlaying();
}

export function setArrStart(tick: Tick): void {
  ui().set({ arrStart: Math.max(0, tick) });
  restartIfPlaying();
}

function restartIfPlaying(): void {
  if (engine.isPlaying && (ui().view === 'timeline' || ui().view === 'mixer')) {
    const p = ps().project;
    void engine.play({
      mode: 'arrangement',
      start: ui().arrStart,
      loop: p.loop.enabled ? { start: p.loop.start, end: p.loop.end } : null,
    });
  }
}

export function selectAllPlacements(): void {
  ui().set({ arrSelection: new Set(ps().project.arrangement.map((pl) => pl.id)) });
}

export function deleteSelectedPlacements(): void {
  const ids = ui().arrSelection;
  if (ids.size === 0) return;
  ps().dispatch(ids.size === 1 ? 'Clip aus Zeitleiste entfernen' : 'Clips aus Zeitleiste entfernen', (p) =>
    deletePlacements(p, ids),
  );
  ui().set({ arrSelection: new Set() });
}

export function duplicateSelectedPlacements(): void {
  const ids = ui().arrSelection;
  if (ids.size === 0) return;
  const out = { ids: [] as string[] };
  ps().dispatch('In Zeitleiste duplizieren', (p) => {
    out.ids = duplicatePlacements(p, ids, arrGridTicks('bar'));
  });
  ui().set({ arrSelection: new Set(out.ids) });
}

// ── Clip-Leiste ──────────────────────────────────────────────────────────

export function newClipOnActiveTrack(): void {
  const trackId = ui().activeTrackId;
  if (!trackId) return;
  const track = ps().project.tracks.find((t) => t.id === trackId);
  const created = { id: '' };
  ps().dispatch('Neuer Clip', (p) => {
    created.id = addClip(p, trackId, track?.kind === 'drums' ? 2 : 4);
  });
  selectClip(created.id);
}

export function duplicateActiveClip(): void {
  const clip = activeClip();
  if (!clip) return;
  const created = { id: '' };
  ps().dispatch('Clip duplizieren', (p) => {
    created.id = duplicateClip(p, clip.id);
  });
  selectClip(created.id);
}

export function renameClip(clipId: ClipId, name: string): void {
  ps().dispatch(
    'Clip umbenennen',
    (p) => {
      if (p.clips[clipId]) p.clips[clipId].name = name;
    },
    { coalesceKey: `clipname-${clipId}` },
  );
}

export async function deleteActiveClip(): Promise<void> {
  const clip = activeClip();
  if (!clip) return;
  const p = ps().project;
  const siblings = Object.values(p.clips).filter((c) => c.trackId === clip.trackId);
  if (siblings.length <= 1) {
    ui().set({ status: 'Der letzte Clip einer Spur kann nicht gelöscht werden.' });
    return;
  }
  const uses = p.arrangement.filter((pl) => pl.clipId === clip.id).length;
  if (uses > 0 && !(await askConfirm(`„${clip.name}“ ist ${uses}× in der Zeitleiste. Clip und Platzierungen löschen?`, 'Löschen', { danger: true }))) {
    return;
  }
  ps().dispatch('Clip löschen', (d) => {
    deleteClip(d, clip.id);
  });
  const next = siblings.find((c) => c.id !== clip.id)!;
  selectClip(next.id);
}
