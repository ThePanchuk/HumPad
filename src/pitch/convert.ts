import { createNote } from '../model/factory';
import { quantizeNote } from '../model/ops/quantize';
import { snapToScale } from '../model/scales';
import { secondsToTicks } from '../model/time';
import type { Key, Note, PitchPoint, Tick } from '../model/types';
import { DEFAULT_DETECT, detectPitchFrames, smoothFrames, type PitchFrame } from './analyze';
import { segmentNotes, type RawNote } from './segment';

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

export interface HumResult {
  notes: Note[];
  curve: PitchPoint[];
  frames: PitchFrame[];
  raw: RawNote[];
}

/**
 * Das Analysefenster erkennt einen Ton schon, bevor er ganz drin ist (und noch kurz danach):
 * Einsätze kommen dadurch etwa 0,3 Fensterlängen zu früh, Enden zu spät. Hier ausgeglichen.
 */
export function windowBias(windowSize: number, sampleRate: number): number {
  return (0.3 * windowSize) / sampleRate;
}

/** Gesamte Kette: Samples → Frames → Glättung → Noten → Clip. */
export function analyzeHum(samples: Float32Array, sampleRate: number, o: ConvertOptions): HumResult {
  const frames = smoothFrames(detectPitchFrames(samples, sampleRate));
  const bias = windowBias(DEFAULT_DETECT.windowSize, sampleRate);
  const raw = segmentNotes(frames).map((r) => ({ ...r, start: r.start + bias, end: Math.max(r.start + bias + 0.01, r.end - bias) }));
  return { notes: rawToClipNotes(raw, o), curve: framesToCurve(frames, o, o.clipLength), frames, raw };
}
