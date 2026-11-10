import * as Tone from 'tone';
import * as cmd from './app/commands';
import { LATE_TOLERANCE } from './audio/scheduler';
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
    /**
     * Pünktlichkeit des Schedulers messen (Desktop-Selbsttest, docs/PROGRESS.md „Desktop-App“): je 1/16
     * der Vorlauf = geplante Zeit − Audiozeit (negativ = zu spät, catchUp greift) und der Abstand der
     * Rückrufe auf dem Hauptthread. Liefert eine Funktion, die die bisherigen Werte zurückgibt und neu zählt.
     */
    probeTiming() {
      const transport = Tone.getTransport();
      const ctx = Tone.getContext();
      let leads: number[] = [];
      let gaps: number[] = [];
      let last = performance.now();
      const id = transport.scheduleRepeat((time) => {
        const now = performance.now();
        leads.push(time - ctx.currentTime);
        gaps.push(now - last);
        last = now;
      }, '120i');
      const read = (stop = false) => {
        if (stop) transport.clear(id);
        const sorted = [...gaps].sort((a, b) => a - b);
        const r = {
          callbacks: leads.length,
          late: leads.filter((l) => l < -LATE_TOLERANCE).length,
          minLeadMs: Math.round(Math.min(...leads) * 1000),
          maxGapMs: Math.round(sorted[sorted.length - 1] ?? 0),
          p50GapMs: Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0),
          lookAheadMs: Math.round(ctx.lookAhead * 1000),
          visibility: document.visibilityState,
        };
        leads = [];
        gaps = [];
        return r;
      };
      return read;
    },
  };
  (window as unknown as { __hp: typeof api }).__hp = api;
  console.info('[HumPad] Test harness active: window.__hp');
}
