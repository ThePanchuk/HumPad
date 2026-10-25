import { createStore } from 'zustand/vanilla';
import { createId } from '../model/ids';
import { arrangementEnd } from '../model/ops/arrangement';
import { freezePads, padList, PADS_PER_BANK, bankCount, setPadMode } from '../model/ops/pads';
import { addInstrumentTrack } from '../model/ops/tracks';
import { gridTicks, secondsToTicks, ticksPerBar, ticksPerBeat } from '../model/time';
import type { PadMode } from '../model/types';
import { nextBoundary, performanceToPlacements } from '../loopstation/padLogic';
import { analyzeHum } from '../pitch/convert';
import { MicRecorder, MicUnavailableError } from '../pitch/recorder';
import { effectiveLatency, recordStore } from './recording';
import { engine, projectStore, uiStore } from './singletons';

// Loopstation: Pads schalten, Bänke, Performance mitschneiden, Loops live einsummen.

const ps = () => projectStore.getState();
const ui = () => uiStore.getState();
const status = (msg: string) => ui().set({ status: msg });

export function togglePadAt(index: number): void {
  const slot = padList(ps().project)[index];
  if (slot) void engine.togglePad(slot.clipId, slot.mode);
}

/** Taste 1–9, 0 → Pad 1–10 der angezeigten Bank. */
export function togglePadKey(digit: number): void {
  const pos = digit === 0 ? 9 : digit - 1;
  togglePadAt(ui().padBank * PADS_PER_BANK + pos);
}

export function setPadStartMode(clipId: string, mode: PadMode): void {
  ps().dispatch(mode === 'sync' ? 'Pad: synchron starten' : 'Pad: von vorn starten', (p) => setPadMode(p, clipId, mode));
}

export function setBank(bank: number): void {
  const max = bankCount(ps().project) - 1;
  ui().set({ padBank: Math.max(0, Math.min(max, bank)) });
}

export function stopAllPads(): void {
  engine.stopAllPads();
}

// ── Performance aufnehmen ────────────────────────────────────────────────

export async function togglePerformance(): Promise<void> {
  if (!engine.performanceRunning) {
    await engine.startPads();
    engine.startPerformance();
    status('Performance-Aufnahme beginnt mit dem nächsten Takt – schalte jetzt deine Pads');
    return;
  }
  const res = engine.stopPerformance();
  if (!res) {
    status('Performance-Aufnahme abgebrochen (noch nicht begonnen)');
    return;
  }
  const project = ps().project;
  const bar = ticksPerBar(project.timeSig);
  const songStart = Math.ceil(arrangementEnd(project) / bar) * bar;
  const placements = performanceToPlacements(
    res.activeAtStart,
    res.events,
    res.from,
    res.to,
    (id) => project.clips[id]?.length ?? 0,
    songStart,
  );
  if (placements.length === 0) {
    status('In der Performance lief kein Pad – nichts übernommen');
    return;
  }
  ps().dispatch('Performance übernehmen', (p) => {
    for (const pl of placements) p.arrangement.push({ id: createId('p'), ...pl });
  });
  const bars = Math.round((res.to - res.from) / bar);
  status(`Performance (${bars} Takte, ${placements.length} Clips) liegt in der Zeitleiste ab Takt ${songStart / bar + 1}`);
}

// ── Loop live einsummen ──────────────────────────────────────────────────

export type LoopPhase = 'idle' | 'arming' | 'waiting' | 'recording' | 'analyzing';

export interface LoopRecState {
  phase: LoopPhase;
  /** 0 = frei: läuft bis Stopp, wird auf ganze Takte aufgerundet. */
  lengthBars: number;
  monitor: 'pads' | 'click';
  countdown: number | null;
  bar: number;
  /** Bei „frei“: Stopp gedrückt, endet an diesem Takt. */
  stopping: boolean;
  set(partial: Partial<Omit<LoopRecState, 'set'>>): void;
}

export const loopRecStore = createStore<LoopRecState>()((set) => ({
  phase: 'idle',
  lengthBars: 2,
  monitor: 'pads',
  countdown: null,
  bar: 0,
  stopping: false,
  set: (partial) => set(partial),
}));

const ls = () => loopRecStore.getState();
let rec: MicRecorder | null = null;
let raf = 0;
let startTick = 0;
let endTick = Infinity;

/** Knopf „Loop einsummen“: startet, beendet (frei) oder bricht ab. */
export async function toggleLoopRecording(): Promise<void> {
  const phase = ls().phase;
  if (phase === 'recording' && ls().lengthBars === 0) {
    const g = engine.globalTick() ?? startTick;
    const bar = ticksPerBar(ps().project.timeSig);
    endTick = Math.max(startTick + bar, nextBoundary(g, bar));
    ls().set({ stopping: true });
    return;
  }
  if (phase === 'waiting' || phase === 'recording') {
    cancelLoopRecording();
    return;
  }
  if (phase !== 'idle') return;

  ls().set({ phase: 'arming', stopping: false });
  try {
    rec = await MicRecorder.open();
  } catch (e) {
    ls().set({ phase: 'idle' });
    const msg = e instanceof MicUnavailableError ? e.message : 'Das Mikrofon konnte nicht gestartet werden.';
    status(`${msg} In der Pad-Ansicht geht Einsummen nur mit Mikrofon.`);
    return;
  }
  await engine.startPads({ forceClick: true });
  if (ls().monitor === 'click') engine.setPadsMuted(true, true);
  rec.start();

  const project = ps().project;
  const bar = ticksPerBar(project.timeSig);
  const beat = ticksPerBeat(project.timeSig);
  const g0 = engine.globalTick() ?? 0;
  // Mindestens eine Viertelsekunde Vorlauf, damit man den Einsatz nicht verpasst
  startTick = nextBoundary(g0 + secondsToTicks(0.25, project.bpm), bar);
  endTick = ls().lengthBars > 0 ? startTick + ls().lengthBars * bar : Infinity;
  const tail = secondsToTicks(0.15, project.bpm);
  let lastUi = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (!rec) return;
    if (!engine.isPlaying) {
      cancelLoopRecording(); // Transport wurde gestoppt
      return;
    }
    const g = engine.globalTick();
    if (g === null) return;
    if (g >= endTick + tail) {
      void finishLoopRecording();
      return;
    }
    if (now - lastUi < 60) return;
    lastUi = now;
    if (g < startTick) ls().set({ phase: 'waiting', countdown: Math.ceil((startTick - g) / beat) });
    else ls().set({ phase: 'recording', countdown: null, bar: Math.floor((g - startTick) / bar) + 1 });
  };
  raf = requestAnimationFrame(loop);
}

function restoreMonitoring(): void {
  engine.setPadsMuted(false, false);
}

export function cancelLoopRecording(): void {
  cancelAnimationFrame(raf);
  rec?.close();
  rec = null;
  restoreMonitoring();
  ls().set({ phase: 'idle', countdown: null, stopping: false });
  status('Einsummen abgebrochen');
}

async function finishLoopRecording(): Promise<void> {
  const r = rec;
  if (!r) return;
  cancelAnimationFrame(raf);
  rec = null;
  const data = r.stop();
  const sampleStartTick = engine.ticksAtTime(data.startTime) - startTick;
  const latency = effectiveLatency(r.inputLatency());
  r.close();
  restoreMonitoring();
  ls().set({ phase: 'analyzing', stopping: false });
  await new Promise((res) => setTimeout(res, 20));

  const project = ps().project;
  const bar = ticksPerBar(project.timeSig);
  const bars = Math.max(1, Math.round((endTick - startTick) / bar));
  const { grid, strength, snapKey, presetId } = recordStore.getState();
  const result = analyzeHum(data.samples, data.sampleRate, {
    bpm: project.bpm,
    startTick: sampleStartTick,
    latency,
    clipLength: bars * bar,
    grid: gridTicks(grid),
    strength,
    snapKey: snapKey ? project.key : null,
  });
  if (result.notes.length === 0) {
    ls().set({ phase: 'idle' });
    status('Keine Töne erkannt – etwas lauter und gleichmäßiger summen („mmm“ oder „duu“).');
    return;
  }
  const created = { clipId: '' };
  const n = project.tracks.filter((t) => t.name.startsWith('Loop')).length + 1;
  ps().dispatch('Loop eingesummt', (p) => {
    freezePads(p); // neuer Clip landet auf dem nächsten freien Pad
    const ids = addInstrumentTrack(p, presetId, bars);
    p.tracks.find((t) => t.id === ids.trackId)!.name = `Loop ${n}`;
    const clip = p.clips[ids.clipId];
    clip.name = `Loop ${n}`;
    clip.notes = result.notes;
    clip.pitchCurve = result.curve;
    p.pads.push({ clipId: ids.clipId, mode: 'start' });
    created.clipId = ids.clipId;
  });
  // Nahtlos weiterspielen: der Loop läuft, als hätte er bei Aufnahmebeginn gestartet.
  engine.startPadAt(created.clipId, 'start', startTick);
  const index = padList(ps().project).findIndex((s) => s.clipId === created.clipId);
  setBank(Math.floor(index / PADS_PER_BANK));
  ls().set({ phase: 'idle' });
  status(`Loop ${n} (${bars} Takt${bars === 1 ? '' : 'e'}, ${result.notes.length} Noten) liegt auf Pad ${index + 1} und läuft`);
}
