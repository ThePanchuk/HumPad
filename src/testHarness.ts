import * as cmd from './app/commands';
import * as recording from './app/recording';
import { engine, projectStore, uiStore } from './app/singletons';
import { createProject } from './model/factory';

// Nur mit ?test aktiv: window.__hp für gezielte Browser-Checks.

export function installTestHarness(): void {
  const api = {
    projectStore,
    uiStore,
    engine,
    cmd,
    recording,
    /** Aktueller Projektzustand als Kopie. */
    project: () => structuredClone(projectStore.getState().project),
    clip: () => cmd.activeClip(),
    reset() {
      engine.stop();
      projectStore.getState().replaceProject(createProject());
    },
    /** Noten als [pitch, start, duration] setzen (ein Undo-Schritt). */
    notes(list: [number, number, number][]) {
      projectStore.getState().begin('Test notes');
      for (const [p, s, d] of list) cmd.addNote(p, s, d);
      projectStore.getState().commit();
    },
  };
  (window as unknown as { __hp: typeof api }).__hp = api;
  console.info('[HumPad] Test harness active: window.__hp');
}
