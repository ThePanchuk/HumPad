import * as Tone from 'tone';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { AudioEngine, type PadSnapshot } from '../audio/engine';
import { createDemoProject } from '../model/demo';
import type { Project } from '../model/types';
import { createProjectStore } from '../state/projectStore';
import { createUiStore, type UiState } from '../state/uiStore';

// Anwendungsweite Instanzen. Komponenten lesen über die Hooks, schreiben über commands.ts.

// Größerer Audio-Puffer („playback“ statt „interactive“): Der Audio-Thread hat mehr Zeit je Durchgang und
// knackt bei hoher Last seltener; kostet nur einige Millisekunden Verzögerung beim Vorhören.
Tone.setContext(new Tone.Context({ latencyHint: 'playback' }));

// Die Handy-Testversion (Artefakt) startet mit einem Beispiel, sonst leeres Projekt.
export const projectStore = createProjectStore(import.meta.env.MODE === 'artifact' ? createDemoProject() : undefined);
export const uiStore = createUiStore();
export const engine = new AudioEngine(projectStore, {
  metronome: () => uiStore.getState().metronome,
  previews: () => uiStore.getState().previewSounds,
});

/** Hält aktive Spur/Clip gültig, z. B. nach Laden oder Undo. */
function ensureActive(project: Project): void {
  const ui = uiStore.getState();
  const clipOk = ui.activeClipId !== null && project.clips[ui.activeClipId];
  const trackOk = ui.activeTrackId !== null && project.tracks.some((t) => t.id === ui.activeTrackId);
  if (clipOk && trackOk) return;
  const clip = Object.values(project.clips)[0] ?? null;
  ui.set({
    activeClipId: clip?.id ?? null,
    activeTrackId: clip?.trackId ?? project.tracks[0]?.id ?? null,
    selection: new Set(),
  });
}

ensureActive(projectStore.getState().project);
uiStore.getState().set({ view: projectStore.getState().project.arrangement.length ? 'timeline' : 'clip' });
projectStore.subscribe((s, prev) => {
  if (s.project !== prev.project) ensureActive(s.project);
  // Neues oder geladenes Projekt: passende Ansicht wählen, Auswahl leeren
  if (s.savedProject !== prev.savedProject && s.past.length === 0 && s.project === s.savedProject) {
    uiStore.getState().set({
      view: s.project.arrangement.length ? 'timeline' : 'clip',
      arrSelection: new Set(),
      arrStart: 0,
      trackClip: {},
    });
  }
});

export function useProject<T>(selector: (p: Project) => T): T {
  return useStore(projectStore, (s) => selector(s.project));
}

export function useUi<T>(selector: (s: UiState) => T): T {
  return useStore(uiStore, selector);
}

export function useHistory() {
  const past = useStore(projectStore, (s) => s.past);
  const future = useStore(projectStore, (s) => s.future);
  const dirty = useStore(projectStore, (s) => s.project !== s.savedProject);
  return {
    undoLabel: past[past.length - 1]?.label ?? null,
    redoLabel: future[0]?.label ?? null,
    dirty,
  };
}

// Kleiner Store, der den Wiedergabezustand der Engine für React spiegelt.
const playingStore = createStore<{ playing: boolean }>()(() => ({ playing: false }));
engine.subscribe(() => playingStore.setState({ playing: engine.isPlaying }));

// Pad-Zustand der Engine (laufend/wartend, Performance-Aufnahme) für die Pad-Ansicht.
const padStore = createStore<{ pads: PadSnapshot; perf: boolean }>()(() => ({
  pads: { active: [], pending: [] },
  perf: false,
}));
engine.subscribe(() => padStore.setState({ pads: engine.pads(), perf: engine.performanceRunning }));

export function usePads(): { pads: PadSnapshot; perf: boolean } {
  return useStore(padStore);
}

export function useIsPlaying(): boolean {
  return useStore(playingStore, (s) => s.playing);
}
