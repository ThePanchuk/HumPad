import { createNote } from '../model/factory';
import { quantizeNote } from '../model/ops/quantize';
import { snapToScale } from '../model/scales';
import { secondsToTicks, ticksToSeconds } from '../model/time';
import type { Key, Note, PitchPoint, Tick } from '../model/types';
import {
  classifyFrames,
  DEFAULT_DETECT,
  estimateNoise,
  measureFrames,
  smoothFrames,
  type ClassifyOptions,
  type MeasuredFrame,
  type PitchFrame,
} from './analyze';
import { guessKey, tuningOffset, type KeyGuess } from './intonation';
import { segmentNotes, type RawNote, type SegmentOptions } from './segment';

// Zeitachse: Sekunden der Aufnahme → Ticks im Clip, mit Latenzausgleich.

export interface TimeMapping {
  bpm: number;
  /** Clip-Tick, der zum ersten aufgenommenen Sample gehört (vor Latenzausgleich). */
  startTick: number;
  /** Gesamtlatenz (Ausgabe + Eingabe + Korrektur) in Sekunden: so viel später kommt der Gesang an. */
  latency: number;
}

export interface ConvertOptions extends TimeMapping {
  clipLength: Tick;
  grid: Tick;
  strength: number; // 0–1
  snapKey: Key | null;
}

export function secondsToClipTick(t: number, m: TimeMapping): number {
  return m.startTick + secondsToTicks(t - m.latency, m.bpm);
}

/** Erkannte Noten → Clip-Noten: in Ticks umrechnen, quantisieren, optional in die Tonart. */
export function rawToClipNotes(raw: RawNote[], o: ConvertOptions): Note[] {
  const loudest = Math.max(1e-6, ...raw.map((n) => n.rms));
  const notes: Note[] = [];
  for (const r of raw) {
    let start = Math.round(secondsToClipTick(r.start, o));
    let end = Math.round(secondsToClipTick(r.end, o));
    if (end <= 0 || start >= o.clipLength) continue;
    start = Math.max(0, start);
    end = Math.min(o.clipLength, end);
    const pitch = o.snapKey ? snapToScale(r.midi, o.snapKey) : r.midi;
    // Lautstärke grob in Anschlagstärke übersetzen (0,5–1)
    const velocity = Math.round((0.5 + 0.5 * Math.min(1, r.rms / loudest)) * 100) / 100;
    const q = quantizeNote(createNote(pitch, start, Math.max(1, end - start), velocity), {
      grid: o.grid,
      strength: o.strength,
      quantizeEnd: true,
      clipLength: o.clipLength,
    });
    if (q.start < o.clipLength) notes.push({ ...q, duration: Math.min(q.duration, o.clipLength - q.start) });
  }
  return dedupeOverlaps(notes);
}

/** Durch Quantisieren können Noten übereinanderrutschen: die frühere wird gekürzt. */
function dedupeOverlaps(notes: Note[]): Note[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const out: Note[] = [];
  for (const n of sorted) {
    const prev = out[out.length - 1];
    if (prev && n.start <= prev.start) {
      if (n.duration > prev.duration) out[out.length - 1] = n; // gleicher Start: längere gewinnt
      continue;
    }
    if (prev && prev.start + prev.duration > n.start) prev.duration = n.start - prev.start;
    out.push(n);
  }
  return out;
}

/** Tonhöhenkurve für die Piano-Roll (jeder zweite Frame reicht). */
export function framesToCurve(frames: PitchFrame[], m: TimeMapping, clipLength: Tick): PitchPoint[] {
  const out: PitchPoint[] = [];
  for (let i = 0; i < frames.length; i += 2) {
    const f = frames[i];
    const tick = Math.round(secondsToClipTick(f.time, m));
    if (tick < 0 || tick > clipLength) continue;
    out.push({ tick, midi: f.midi === null ? null : Math.round(f.midi * 100) / 100, clarity: Math.round(f.clarity * 100) / 100 });
  }
  return out;
}

/**
 * Das Analysefenster erkennt einen Ton schon, bevor er ganz drin ist (und noch kurz danach):
 * Einsätze kommen dadurch etwa 0,3 Fensterlängen zu früh, Enden zu spät. Hier ausgeglichen.
 */
export function windowBias(windowSize: number, sampleRate: number): number {
  return (0.3 * windowSize) / sampleRate;
}

/** Regler im Aufnahme-Dialog. 50 = bisherige Standardwerte. */
export interface HumSettings {
  /** 0–100: wie leicht etwas als Ton zählt (Klarheit, Pegel-Gate). */
  sensitivity: number;
  /** Kürzeste Note (ms). */
  minNoteMs: number;
  /** 0–100: wie leicht eine Note geteilt wird (Tonwechsel, erneutes Ansetzen). */
  splitting: number;
  /** Eigene Stimmung (gemeinsame Abweichung aller Töne) vor dem Runden herausrechnen. */
  correctTuning: boolean;
}

export const DEFAULT_HUM_SETTINGS: HumSettings = { sensitivity: 50, minNoteMs: 90, splitting: 50, correctTuning: true };

/** 0 → lo, 50 → mid, 100 → hi, dazwischen linear. */
function scale3(v: number, lo: number, mid: number, hi: number): number {
  const t = Math.min(100, Math.max(0, v));
  return t <= 50 ? lo + ((mid - lo) * t) / 50 : mid + ((hi - mid) * (t - 50)) / 50;
}

export function classifyParams(s: HumSettings): Partial<ClassifyOptions> {
  return {
    minClarity: scale3(s.sensitivity, 0.92, 0.8, 0.6),
    gateRatio: scale3(s.sensitivity, 0.25, 0.12, 0.04),
    noiseFactor: scale3(s.sensitivity, 4, 2.5, 1.5),
  };
}

export function segmentParams(s: HumSettings): Partial<SegmentOptions> {
  return {
    minDuration: s.minNoteMs / 1000,
    splitSemitones: scale3(s.splitting, 1.4, 0.8, 0.5),
    changeFrames: Math.round(scale3(s.splitting, 7, 4, 2)),
    gapFrames: Math.round(scale3(s.splitting, 6, 3, 2)),
    dipRatio: scale3(s.splitting, 0.2, 0.35, 0.55),
    reattackRatio: scale3(s.splitting, 0.8, 0.7, 0.6),
  };
}

/** Teurer Teil der Auswertung, einmal je Aufnahme: Messwerte je Frame und Grundrauschen. */
export interface HumMeasurement {
  frames: MeasuredFrame[];
  /** Grundrauschen aus dem Vorzähler (RMS), null ohne stille Vorlaufzeit (z. B. Audiodatei). */
  noise: number | null;
}

/** Wer im Vorzähler schon einatmet oder früh einsetzt, soll die Rauschmessung nicht stören. */
const NOISE_MARGIN = 0.15;

export function measureHum(samples: Float32Array, sampleRate: number, m: TimeMapping): HumMeasurement {
  const frames = measureFrames(samples, sampleRate);
  // Aufnahmezeit, zu der Clip-Tick 0 beim Mikrofon ankommt
  const zero = m.latency + ticksToSeconds(-m.startTick, m.bpm);
  const noise = estimateNoise(frames, zero - NOISE_MARGIN, DEFAULT_DETECT.windowSize / sampleRate);
  return { frames, noise };
}

export interface HumOptions extends Omit<ConvertOptions, 'snapKey'> {
  /** 'detected' = in die erkannte Tonart der Aufnahme einrasten. */
  snapKey: Key | 'detected' | null;
  settings?: HumSettings;
}

export interface HumResult {
  notes: Note[];
  curve: PitchPoint[];
  frames: PitchFrame[];
  raw: RawNote[];
  /** Gemessene eigene Stimmung (Halbtöne, −0,5 … +0,5), unabhängig davon, ob ausgeglichen wurde. */
  tuning: number;
  noise: number | null;
  key: KeyGuess | null;
}

/** Billiger Teil: Messwerte mit den Reglern zu Noten auswerten (beliebig oft wiederholbar). */
export function interpretHum(meas: HumMeasurement, sampleRate: number, o: HumOptions): HumResult {
  const s = o.settings ?? DEFAULT_HUM_SETTINGS;
  const frames = smoothFrames(classifyFrames(meas.frames, { ...classifyParams(s), noise: meas.noise }));
  const bias = windowBias(DEFAULT_DETECT.windowSize, sampleRate);
  const segmented = segmentNotes(frames, segmentParams(s)).map((r) => ({
    ...r,
    start: r.start + bias,
    end: Math.max(r.start + bias + 0.01, r.end - bias),
  }));
  const tuning = tuningOffset(segmented);
  const shift = s.correctTuning ? tuning : 0;
  const raw = segmented.map((r) => ({ ...r, midi: Math.round(r.meanMidi - shift) }));
  const key = guessKey(raw.map((r) => ({ pitch: r.midi, duration: r.end - r.start })));
  const snapKey = o.snapKey === 'detected' ? (key?.key ?? null) : o.snapKey;
  return {
    notes: rawToClipNotes(raw, { ...o, snapKey }),
    curve: framesToCurve(frames, o, o.clipLength),
    frames,
    raw,
    tuning,
    noise: meas.noise,
    key,
  };
}

/** Gesamte Kette: Samples → Frames → Glättung → Noten → Clip. */
export function analyzeHum(samples: Float32Array, sampleRate: number, o: HumOptions): HumResult {
  return interpretHum(measureHum(samples, sampleRate, o), sampleRate, o);
}
