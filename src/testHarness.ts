import * as cmd from './app/commands';
import { engine, projectStore, uiStore } from './app/singletons';
import { createProject } from './model/factory';

// Nur mit ?test aktiv: window.__sw für gezielte Browser-Checks.

export function installTestHarness(): void {
  const api = {
    projectStore,
    uiStore,
    engine,
    cmd,
    /** Aktueller Projektzustand als Kopie. */
    project: () => structuredClone(projectStore.getState().project),
    clip: () => cmd.activeClip(),
    reset() {
      engine.stop();
      projectStore.getState().replaceProject(createProject());
    },
    /** Noten als [pitch, start, duration] setzen (ein Undo-Schritt). */
    notes(list: [number, number, number][]) {
      projectStore.getState().begin('Testnoten');
      for (const [p, s, d] of list) cmd.addNote(p, s, d);
      projectStore.getState().commit();
    },
  };
  (window as unknown as { __sw: typeof api }).__sw = api;
  console.info('[Summwerk] Test-Harness aktiv: window.__sw');
}
