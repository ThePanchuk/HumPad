import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createProject } from '../model/factory';
import type { Project } from '../model/types';

enablePatches();

// Einzige Quelle der Wahrheit. Jede Änderung läuft über dispatch() und wird als
// Patch-Paar (vorwärts/rückwärts) in der History abgelegt.

export interface HistoryEntry {
  label: string;
  patches: Patch[];
  inverse: Patch[];
  coalesceKey?: string;
  time: number;
}

export interface DispatchOptions {
  /** Aufeinanderfolgende Änderungen mit gleichem Schlüssel werden zusammengefasst (z. B. Regler). */
  coalesceKey?: string;
}

export interface ProjectState {
  project: Project;
  past: HistoryEntry[];
  future: HistoryEntry[];
  /** Offene Transaktion (Ziehgeste): sammelt Patches, wird als ein Schritt abgelegt. */
  txn: HistoryEntry | null;
  /** Stand beim letzten Speichern – für „ungespeicherte Änderungen“. */
  savedProject: Project;

  dispatch(label: string, recipe: (draft: Draft<Project>) => void, opts?: DispatchOptions): void;
  begin(label: string): void;
  /** Schließt die Transaktion; optional mit genauerem Namen für den Undo-Schritt. */
  commit(label?: string): void;
  cancel(): void;
  undo(): void;
  redo(): void;
  replaceProject(project: Project): void;
  markSaved(): void;
}

export const HISTORY_LIMIT = 300;
const COALESCE_MS = 1500;

export type ProjectStore = StoreApi<ProjectState>;

export function createProjectStore(initial: Project = createProject()): ProjectStore {
  return createStore<ProjectState>()((set, get) => ({
    project: initial,
    past: [],
    future: [],
    txn: null,
    savedProject: initial,

    dispatch(label, recipe, opts) {
      const { project, txn, past } = get();
      const [next, patches, inverse] = produceWithPatches(project, recipe);
      if (patches.length === 0) return;
      const now = Date.now();
      if (txn) {
        set({
          project: next,
          txn: { ...txn, patches: [...txn.patches, ...patches], inverse: [...inverse, ...txn.inverse] },
        });
        return;
      }
      const last = past[past.length - 1];
      if (opts?.coalesceKey && last?.coalesceKey === opts.coalesceKey && now - last.time < COALESCE_MS) {
        const merged: HistoryEntry = {
          ...last,
          patches: [...last.patches, ...patches],
          inverse: [...inverse, ...last.inverse],
          time: now,
        };
        set({ project: next, past: [...past.slice(0, -1), merged], future: [] });
        return;
      }
      const entry: HistoryEntry = { label, patches, inverse, coalesceKey: opts?.coalesceKey, time: now };
      set({ project: next, past: [...past, entry].slice(-HISTORY_LIMIT), future: [] });
    },

    begin(label) {
      if (get().txn) get().commit();
      set({ txn: { label, patches: [], inverse: [], time: Date.now() } });
    },

    commit(label) {
      const { txn, past } = get();
      if (!txn) return;
      if (txn.patches.length === 0) {
        set({ txn: null });
        return;
      }
      const entry = label ? { ...txn, label } : txn;
      set({ txn: null, past: [...past, entry].slice(-HISTORY_LIMIT), future: [] });
    },

    cancel() {
      const { txn, project } = get();
      if (!txn) return;
      set({ txn: null, project: txn.inverse.length ? applyPatches(project, txn.inverse) : project });
    },

    undo() {
      if (get().txn) get().commit();
      const { past, future, project } = get();
      const entry = past[past.length - 1];
      if (!entry) return;
      set({
        project: applyPatches(project, entry.inverse),
        past: past.slice(0, -1),
        future: [entry, ...future],
      });
    },

    redo() {
      const { past, future, project, txn } = get();
      if (txn) return;
      const entry = future[0];
      if (!entry) return;
      set({
        project: applyPatches(project, entry.patches),
        past: [...past, { ...entry, coalesceKey: undefined }],
        future: future.slice(1),
      });
    },

    replaceProject(project) {
      set({ project, past: [], future: [], txn: null, savedProject: project });
    },

    markSaved() {
      set({ savedProject: get().project });
    },
  }));
}
