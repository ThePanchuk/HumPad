import * as Tone from 'tone';
import { createStore } from 'zustand/vanilla';
import { mainClipIds, addInstrumentTrack } from '../model/ops/tracks';
import { gridTicks, secondsToTicks, ticksPerBar, ticksPerBeat, type GridId } from '../model/time';
import { clickDelays, medianDelay } from '../pitch/calibrate';
import { analyzeHum } from '../pitch/convert';
import { decodeAudioFile, MicRecorder, MicUnavailableError, type Recording } from '../pitch/recorder';
import { selectTrack } from './commands';
import { engine, projectStore, uiStore } from './singletons';

// Ablauf „Summen → Noten“: Einstellungen, Vorzähler, Aufnahme, Auswertung, neuer Clip.

export type RecPhase = 'setup' | 'arming' | 'countin' | 'recording' | 'analyzing' | 'calibrating';

export interface RecordState {
  open: boolean;
  phase: RecPhase;
  error: string | null;
  monitor: 'click' | 'tracks';
  /** 0 = frei (bis Stopp, auf ganze Takte aufgerundet). */
  lengthBars: number;
  presetId: string;
  grid: GridId;
  strength: number;
  snapKey: boolean;
  /** Manuelle Korrektur in ms (positiv = Noten früher setzen). */
  offsetMs: number;
  /** Gemessene Gesamtlatenz in ms (ersetzt die Schätzung), null = nicht gemessen. */
  calibratedMs: number | null;
  live: { midi: number | null; level: number };
  countdown: number | null;
  bar: number;
  set(partial: Partial<Omit<RecordState, 'set'>>): void;
}

const STORAGE_KEY = 'humpad.latency';

function loadLatency(): { offsetMs: number; calibratedMs: number | null } {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (v && typeof v.offsetMs === 'number') return { offsetMs: v.offsetMs, calibratedMs: v.calibratedMs ?? null };
  } catch {
    // Speicher gesperrt oder kaputt – Standardwerte
  }
  return { offsetMs: 0, calibratedMs: null };
}

function saveLatency(offsetMs: number, calibratedMs: number | null): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ offsetMs, calibratedMs }));
  } catch {
    // ohne Speicher geht es auch
  }
}

export const recordStore = createStore<RecordState>()((set) => ({
  open: false,
  phase: 'setup',
  error: null,
  monitor: 'click',
  lengthBars: 4,
  presetId: 'classic-piano',
  grid: '1/16',
  strength: 0.5,
  snapKey: false,
  ...loadLatency(),
  live: { midi: null, level: 0 },
  countdown: null,
  bar: 0,
  set: (partial) => set(partial),
}));

const rs = () => recordStore.getState();
let recorder: MicRecorder | null = null;
let raf = 0;

export function openRecordDialog(): void {
  if (rs().open) return;
  engine.stop();
  rs().set({ open: true, phase: 'setup', error: null, countdown: null });
}

export function closeRecordDialog(): void {
  if (rs().phase === 'analyzing') return;
  abort();
  rs().set({ open: false, phase: 'setup', error: null });
}

export function setLatency(offsetMs: number, calibratedMs = rs().calibratedMs): void {
  rs().set({ offsetMs, calibratedMs });
  saveLatency(offsetMs, calibratedMs);
}

/** Latenz, die beim Umrechnen abgezogen wird (Sekunden). */
export function effectiveLatency(inputLatency = 0): number {
  const { calibratedMs, offsetMs } = rs();
  const base = calibratedMs !== null ? calibratedMs / 1000 : engine.outputLatency() + inputLatency;
  return base + offsetMs / 1000;
}

function abort(): void {
  cancelAnimationFrame(raf);
  if (recorder) {
    recorder.close();
    recorder = null;
  }
  engine.stop();
}

export async function startRecording(): Promise<void> {
  if (rs().phase !== 'setup') return;
  rs().set({ phase: 'arming', error: null });
  try {
    recorder = await MicRecorder.open();
  } catch (e) {
    rs().set({ phase: 'setup', error: micMessage(e) });
    return;
  }
  const project = projectStore.getState().project;
  const bar = ticksPerBar(project.timeSig);
  const beat = ticksPerBeat(project.timeSig);
  const backing = rs().monitor === 'tracks' ? mainClipIds(project) : [];
  await engine.play({ mode: 'clips', clipIds: backing, loop: true, offset: bar, forceClick: true });
  recorder.start();
  rs().set({ phase: 'countin', countdown: project.timeSig[0], bar: 0 });

  const lengthBars = rs().lengthBars;
  const endTick = lengthBars > 0 ? bar + lengthBars * bar + secondsToTicks(0.15, project.bpm) : Infinity;
  let lastUi = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const g = engine.globalTick();
    if (g === null || !recorder) return;
    if (g >= endTick) {
      void finishRecording();
      return;
    }
    if (now - lastUi < 60) return;
    lastUi = now;
    if (g < bar) {
      rs().set({ phase: 'countin', countdown: project.timeSig[0] - Math.floor(g / beat) });
    } else {
      rs().set({ phase: 'recording', countdown: null, bar: Math.floor((g - bar) / bar) + 1, live: recorder.livePitch() });
    }
  };
  raf = requestAnimationFrame(loop);
}

export async function finishRecording(): Promise<void> {
  const rec = recorder;
  if (!rec) return;
  cancelAnimationFrame(raf);
  const project = projectStore.getState().project;
  const bar = ticksPerBar(project.timeSig);
  const endGlobal = engine.globalTick() ?? bar;
  const data = rec.stop();
  // Zuordnung Sample → Tick, solange der Transport noch läuft
  const startTick = engine.ticksAtTime(data.startTime) - bar;
  const latency = effectiveLatency(rec.inputLatency());
  rec.close();
  recorder = null;
  engine.stop();
  const bars = rs().lengthBars || Math.max(1, Math.ceil((endGlobal - bar) / bar));
  await createFromRecording(data, { startTick, latency, bars });
}

export async function analyzeFile(file: File): Promise<void> {
  if (rs().phase !== 'setup') return;
  rs().set({ phase: 'analyzing', error: null });
  try {
    const data = await decodeAudioFile(file);
    const project = projectStore.getState().project;
    const ticks = secondsToTicks(data.samples.length / data.sampleRate, project.bpm);
    const bars = Math.max(1, Math.ceil(ticks / ticksPerBar(project.timeSig)));
    await createFromRecording(data, { startTick: 0, latency: 0, bars: Math.min(bars, 32) });
  } catch {
    rs().set({ phase: 'setup', error: 'Die Datei konnte nicht gelesen werden. Geht z. B. WAV, MP3, M4A oder OGG.' });
  }
}

async function createFromRecording(
  data: Recording,
  m: { startTick: number; latency: number; bars: number },
): Promise<void> {
  rs().set({ phase: 'analyzing' });
  await new Promise((r) => setTimeout(r, 30)); // Anzeige „Werte aus…“ zuerst zeichnen
  const project = projectStore.getState().project;
  const clipLength = m.bars * ticksPerBar(project.timeSig);
  const { grid, strength, snapKey, presetId } = rs();
  const result = analyzeHum(data.samples, data.sampleRate, {
    bpm: project.bpm,
    startTick: m.startTick,
    latency: m.latency,
    clipLength,
    grid: gridTicks(grid),
    strength,
    snapKey: snapKey ? project.key : null,
  });
  if (result.notes.length === 0) {
    rs().set({
      phase: 'setup',
      error: 'Es wurden keine Töne erkannt. Etwas lauter, gleichmäßiger und näher am Mikrofon summen – z. B. „mmm“ oder „duu“.',
    });
    return;
  }
  const created = { trackId: '' };
  const n = project.tracks.filter((t) => t.name.startsWith('Gesummt')).length + 1;
  projectStore.getState().dispatch('Gesummte Melodie', (p) => {
    const ids = addInstrumentTrack(p, presetId, m.bars);
    const track = p.tracks.find((t) => t.id === ids.trackId)!;
    track.name = `Gesummt ${n}`;
    const clip = p.clips[ids.clipId];
    clip.name = `Gesummt ${n}`;
    clip.notes = result.notes;
    clip.pitchCurve = result.curve;
    created.trackId = ids.trackId;
  });
  selectTrack(created.trackId);
  uiStore.getState().set({
    showPitchCurve: true,
    status: `${result.notes.length} Noten erkannt – die blaue Linie zeigt die gesummte Tonhöhe`,
  });
  rs().set({ open: false, phase: 'setup', error: null });
}

/** Latenz messen: 8 Klicks über Lautsprecher, das Mikrofon hört mit. */
export async function calibrateLatency(): Promise<void> {
  if (rs().phase !== 'setup') return;
  rs().set({ phase: 'calibrating', error: null });
  let rec: MicRecorder;
  try {
    rec = await MicRecorder.open();
  } catch (e) {
    rs().set({ phase: 'setup', error: micMessage(e) });
    return;
  }
  rec.start();
  await engine.ensureStarted();
  const t0 = Tone.getContext().currentTime + 0.6;
  const times = Array.from({ length: 8 }, (_, i) => t0 + i * 0.5);
  await engine.clicksAt(times);
  await new Promise((r) => setTimeout(r, (0.6 + 8 * 0.5 + 0.6) * 1000));
  const data = rec.stop();
  rec.close();
  const delay = medianDelay(
    clickDelays({ samples: data.samples, sampleRate: data.sampleRate, startTime: data.startTime, clickTimes: times }),
  );
  if (delay === null) {
    rs().set({
      phase: 'setup',
      error: 'Die Klicks waren im Mikrofon nicht zu hören. Kopfhörer abnehmen, Lautsprecher lauter stellen und noch einmal messen.',
    });
    return;
  }
  setLatency(0, Math.round(delay * 1000));
  rs().set({ phase: 'setup' });
}

function micMessage(e: unknown): string {
  const base = e instanceof MicUnavailableError ? e.message : 'Das Mikrofon konnte nicht gestartet werden.';
  return `${base} Alternativ: eine Sprachaufnahme machen und unten mit „Audiodatei analysieren“ laden.`;
}
