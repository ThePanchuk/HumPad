import * as Tone from 'tone';
import { createStore } from 'zustand/vanilla';
import { mainClipIds, addInstrumentTrack } from '../model/ops/tracks';
import { gridTicks, secondsToTicks, ticksPerBar, ticksPerBeat, ticksToSeconds, type GridId } from '../model/time';
import type { Key, Note, PitchPoint, Project } from '../model/types';
import { clickDelays, medianDelay } from '../pitch/calibrate';
import {
  DEFAULT_HUM_SETTINGS,
  interpretHum,
  measureHum,
  type HumMeasurement,
  type HumOptions,
  type HumSettings,
} from '../pitch/convert';
import type { KeyGuess } from '../pitch/intonation';
import { decodeAudioFile, MicRecorder, MicUnavailableError, type Recording } from '../pitch/recorder';
import { selectTrack, setKey } from './commands';
import { engine, projectStore, uiStore } from './singletons';

// Ablauf „Summen → Noten“: Einstellungen, Vorzähler, Aufnahme, Auswertung, Prüfansicht, neuer Clip.

export type RecPhase = 'setup' | 'arming' | 'countin' | 'recording' | 'analyzing' | 'review' | 'calibrating';

/** Einrasten: aus, in die Tonart des Projekts oder in die aus der Aufnahme erkannte. */
export type SnapMode = 'off' | 'project' | 'detected';

/** Ergebnis der aktuellen Auswertung, solange der Dialog in der Prüfansicht ist. */
export interface ReviewState {
  notes: Note[];
  curve: PitchPoint[];
  clipLength: number;
  bars: number;
  /** Gemessene eigene Stimmung in Cent (negativ = zu tief). */
  tuningCents: number;
  /** Grundrauschen in dBFS, null ohne Vorzähler (Audiodatei). */
  noiseDb: number | null;
  key: KeyGuess | null;
}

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
  snap: SnapMode;
  settings: HumSettings;
  review: ReviewState | null;
  /** Läuft gerade ein Probehören? */
  auditioning: 'notes' | 'hum' | 'both' | null;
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
const HUM_KEY = 'humpad.humSettings';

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

type HumPrefs = Pick<RecordState, 'grid' | 'strength' | 'snap' | 'settings'>;

/** Auswertungs-Einstellungen bleiben im Browser – sie gelten auch für das Live-Einsummen in der Pad-Ansicht. */
function loadHumPrefs(): HumPrefs {
  const fallback: HumPrefs = { grid: '1/16', strength: 0.5, snap: 'off', settings: { ...DEFAULT_HUM_SETTINGS } };
  try {
    const v = JSON.parse(localStorage.getItem(HUM_KEY) ?? 'null');
    if (v && typeof v === 'object') {
      return {
        grid: ['1/4', '1/8', '1/16'].includes(v.grid) ? v.grid : fallback.grid,
        strength: typeof v.strength === 'number' ? v.strength : fallback.strength,
        snap: ['off', 'project', 'detected'].includes(v.snap) ? v.snap : fallback.snap,
        settings: { ...DEFAULT_HUM_SETTINGS, ...(v.settings ?? {}) },
      };
    }
  } catch {
    // Speicher gesperrt oder kaputt – Standardwerte
  }
  return fallback;
}

function saveHumPrefs(): void {
  const { grid, strength, snap, settings } = rs();
  try {
    localStorage.setItem(HUM_KEY, JSON.stringify({ grid, strength, snap, settings }));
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
  ...loadHumPrefs(),
  review: null,
  auditioning: null,
  ...loadLatency(),
  live: { midi: null, level: 0 },
  countdown: null,
  bar: 0,
  set: (partial) => set(partial),
}));

const rs = () => recordStore.getState();
let recorder: MicRecorder | null = null;
let raf = 0;

/** Die letzte Aufnahme samt teurer Messung – bleibt für das Neu-Auswerten in der Prüfansicht erhalten. */
interface Take {
  data: Recording;
  measurement: HumMeasurement;
  startTick: number;
  latency: number;
  bars: number;
}
let take: Take | null = null;

/** Einrast-Einstellung → Option der Auswertung (auch für das Live-Einsummen in der Pad-Ansicht). */
export function snapOption(project: Project): Key | 'detected' | null {
  const { snap } = rs();
  return snap === 'project' ? project.key : snap === 'detected' ? 'detected' : null;
}

export function openRecordDialog(): void {
  if (rs().open) return;
  engine.stop();
  rs().set({ open: true, phase: 'setup', error: null, countdown: null });
}

export function closeRecordDialog(): void {
  if (rs().phase === 'analyzing') return;
  abort();
  take = null;
  rs().set({ open: false, phase: 'setup', error: null, review: null });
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
  engine.stopAudition();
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
  // Die Aufnahme läuft schon im Vorzähler mit: daraus wird das Grundrauschen des Raums gemessen.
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
    rs().set({ phase: 'setup', error: 'The file could not be read. Try e.g. WAV, MP3, M4A or OGG.' });
  }
}

async function createFromRecording(
  data: Recording,
  m: { startTick: number; latency: number; bars: number },
): Promise<void> {
  rs().set({ phase: 'analyzing' });
  await new Promise((r) => setTimeout(r, 30)); // Anzeige „Werte aus…“ zuerst zeichnen
  const bpm = projectStore.getState().project.bpm;
  const measurement = measureHum(data.samples, data.sampleRate, { bpm, startTick: m.startTick, latency: m.latency });
  take = { data, measurement, ...m };
  rs().set({ phase: 'review' });
  reinterpret();
}

function humOptions(t: Take): HumOptions {
  const project = projectStore.getState().project;
  const { grid, strength, settings } = rs();
  return {
    bpm: project.bpm,
    startTick: t.startTick,
    latency: t.latency,
    clipLength: t.bars * ticksPerBar(project.timeSig),
    grid: gridTicks(grid),
    strength,
    snapKey: snapOption(project),
    settings,
  };
}

/** Aktuelle Aufnahme mit den aktuellen Reglern neu auswerten (billig, ohne neue Messung). */
function reinterpret(): void {
  if (!take || rs().phase !== 'review') return;
  const o = humOptions(take);
  const r = interpretHum(take.measurement, take.data.sampleRate, o);
  rs().set({
    review: {
      notes: r.notes,
      curve: r.curve,
      clipLength: o.clipLength,
      bars: take.bars,
      tuningCents: Math.round(r.tuning * 100),
      noiseDb: r.noise !== null ? Math.round(20 * Math.log10(Math.max(1e-6, r.noise))) : null,
      key: r.key,
    },
  });
}

type HumUpdate = Partial<Pick<RecordState, 'grid' | 'strength' | 'snap'>> & { settings?: Partial<HumSettings> };

/** Einstellung der Prüfansicht ändern: im Browser merken und sofort neu auswerten. */
export function updateHum(partial: HumUpdate): void {
  const { settings, ...rest } = partial;
  rs().set({ ...rest, ...(settings ? { settings: { ...rs().settings, ...settings } } : {}) });
  saveHumPrefs();
  reinterpret();
}

export function resetHumSettings(): void {
  updateHum({ settings: { ...DEFAULT_HUM_SETTINGS } });
}

/** Erkannte Tonart als Projekt-Tonart übernehmen (eigener Undo-Schritt). */
export function adoptDetectedKey(): void {
  const key = rs().review?.key?.key;
  if (!key) return;
  setKey(key);
  reinterpret();
}

/** Probehören in der Prüfansicht: Noten, eigene Aufnahme oder beides gleichzeitig. Erneut drücken = Stopp. */
export async function auditionTake(what: 'notes' | 'hum' | 'both'): Promise<void> {
  const review = rs().review;
  if (!take || !review) return;
  const wasSame = rs().auditioning === what;
  engine.stopAudition();
  if (wasSame) return;
  const project = projectStore.getState().project;
  const sec = (ticks: number) => ticksToSeconds(ticks, project.bpm);
  const t = take;
  rs().set({ auditioning: what });
  await engine.audition({
    presetId: rs().presetId,
    notes:
      what === 'hum'
        ? []
        : review.notes.map((n) => ({ pitch: n.pitch, time: sec(n.start), duration: sec(n.duration), velocity: n.velocity })),
    // Aufnahmezeit, zu der Clip-Tick 0 beim Mikrofon ankam (wie bei der Auswertung)
    recording:
      what === 'notes'
        ? undefined
        : { samples: t.data.samples, sampleRate: t.data.sampleRate, offset: t.latency + sec(-t.startTick) },
    duration: sec(review.clipLength),
    onEnd: () => {
      if (rs().auditioning === what) rs().set({ auditioning: null });
    },
  });
}

/** Neue Aufnahme: zurück zu den Einstellungen, die alte wird verworfen. */
export function retake(): void {
  engine.stopAudition();
  take = null;
  rs().set({ phase: 'setup', review: null, error: null });
}

/** Ergebnis der Prüfansicht als neue Spur anlegen. */
export function acceptTake(): void {
  const review = rs().review;
  if (!take || !review || review.notes.length === 0) return;
  engine.stopAudition();
  const { presetId } = rs();
  const project = projectStore.getState().project;
  const bars = take.bars;
  const created = { trackId: '' };
  const n = project.tracks.filter((t) => t.name.startsWith('Hummed')).length + 1;
  projectStore.getState().dispatch('Hummed melody', (p) => {
    const ids = addInstrumentTrack(p, presetId, bars);
    const track = p.tracks.find((t) => t.id === ids.trackId)!;
    track.name = `Hummed ${n}`;
    const clip = p.clips[ids.clipId];
    clip.name = `Hummed ${n}`;
    clip.notes = review.notes;
    clip.pitchCurve = review.curve;
    created.trackId = ids.trackId;
  });
  selectTrack(created.trackId);
  uiStore.getState().set({
    showPitchCurve: true,
    status: `${review.notes.length} notes detected – the blue line shows the hummed pitch`,
  });
  take = null;
  rs().set({ open: false, phase: 'setup', error: null, review: null });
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
      error: 'The clicks could not be heard in the microphone. Take off your headphones, turn the speakers up and measure again.',
    });
    return;
  }
  setLatency(0, Math.round(delay * 1000));
  rs().set({ phase: 'setup' });
}

function micMessage(e: unknown): string {
  const base = e instanceof MicUnavailableError ? e.message : 'The microphone could not be started.';
  return `${base} Alternatively: make a voice recording and load it below with “Analyze audio file”.`;
}
