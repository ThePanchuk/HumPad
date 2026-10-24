import { describe, expect, it } from 'vitest';
import { clickDelays, medianDelay } from '../../src/pitch/calibrate';
import { detectPitchFrames, freqToMidi, smoothFrames, type PitchFrame } from '../../src/pitch/analyze';
import { analyzeHum, framesToCurve, rawToClipNotes, secondsToClipTick } from '../../src/pitch/convert';
import { segmentNotes } from '../../src/pitch/segment';

const SR = 48000;
const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Künstliches „Summen“: Grundton + Obertöne, weicher Ein-/Ausklang, optional Vibrato. */
function hum(parts: { midi: number | null; dur: number; vibrato?: number; amp?: number }[]): Float32Array {
  const total = parts.reduce((s, p) => s + p.dur, 0);
  const out = new Float32Array(Math.round(total * SR));
  let pos = 0;
  let phase = 0;
  for (const p of parts) {
    const n = Math.round(p.dur * SR);
    for (let i = 0; i < n; i++) {
      if (p.midi === null) continue;
      const t = i / SR;
      const vib = p.vibrato ? p.vibrato * Math.sin(2 * Math.PI * 5.5 * t) : 0;
      phase += (2 * Math.PI * midiToFreq(p.midi + vib)) / SR;
      const env = Math.min(1, i / (0.02 * SR), (n - i) / (0.02 * SR));
      const a = (p.amp ?? 0.4) * env;
      out[pos + i] = a * (Math.sin(phase) + 0.4 * Math.sin(2 * phase) + 0.15 * Math.sin(3 * phase));
    }
    pos += n;
  }
  return out;
}

function frames(spec: [number | null, number, number?][]): PitchFrame[] {
  // [midi, Anzahl Frames, rms]
  const out: PitchFrame[] = [];
  for (const [midi, count, rms = 0.3] of spec) {
    for (let i = 0; i < count; i++) out.push({ time: out.length * 0.01, midi, clarity: midi === null ? 0 : 0.95, rms });
  }
  return out;
}

describe('Tonhöhenerkennung', () => {
  it('erkennt zwei gesummte Töne', () => {
    const f = detectPitchFrames(hum([{ midi: 57, dur: 0.5 }, { midi: null, dur: 0.1 }, { midi: 60, dur: 0.5 }]), SR);
    const voiced = f.filter((x) => x.midi !== null);
    expect(voiced.length).toBeGreaterThan(70);
    const early = voiced.filter((x) => x.time < 0.45).map((x) => Math.round(x.midi!));
    const late = voiced.filter((x) => x.time > 0.7).map((x) => Math.round(x.midi!));
    expect(early.every((m) => m === 57)).toBe(true);
    expect(late.every((m) => m === 60)).toBe(true);
  });
  it('lässt Stille stimmlos', () => {
    const f = detectPitchFrames(new Float32Array(SR / 2), SR);
    expect(f.every((x) => x.midi === null)).toBe(true);
  });
  it('rechnet Frequenz in MIDI um', () => {
    expect(freqToMidi(440)).toBeCloseTo(69);
    expect(freqToMidi(261.63)).toBeCloseTo(60, 1);
  });
});

describe('Glättung', () => {
  it('korrigiert einzelne Oktavsprünge', () => {
    const f = frames([[60, 10], [72, 1], [60, 10], [48, 2], [60, 5]]);
    const s = smoothFrames(f);
    expect(s.every((x) => Math.abs(x.midi! - 60) < 0.01)).toBe(true);
  });
  it('filtert einzelne Ausreißer per Median', () => {
    const f = frames([[60, 6], [63, 1], [60, 6]]);
    expect(smoothFrames(f)[6].midi).toBe(60);
  });
});

describe('Notensegmentierung', () => {
  it('trennt bei anhaltendem Tonhöhenwechsel', () => {
    const n = segmentNotes(frames([[60, 30], [62, 30]]));
    expect(n.map((x) => x.midi)).toEqual([60, 62]);
    expect(n[1].start).toBeCloseTo(0.295, 2);
  });
  it('ignoriert kurze Abweichungen (Hysterese)', () => {
    expect(segmentNotes(frames([[60, 20], [64, 2], [60, 20]])).map((x) => x.midi)).toEqual([60]);
  });
  it('fasst Vibrato zu einer Note zusammen', () => {
    const vib: PitchFrame[] = Array.from({ length: 60 }, (_, i) => ({
      time: i * 0.01,
      midi: 65 + 0.45 * Math.sin(i / 3),
      clarity: 0.9,
      rms: 0.3,
    }));
    expect(segmentNotes(vib).map((x) => x.midi)).toEqual([65]);
  });
  it('trennt an Pausen und verwirft zu kurze Noten', () => {
    const n = segmentNotes(frames([[60, 20], [null, 5], [62, 20], [null, 5], [64, 5]]));
    expect(n.map((x) => x.midi)).toEqual([60, 62]);
  });
  it('erkennt erneutes Ansetzen auf gleicher Tonhöhe und trennt am Wiederanstieg', () => {
    const n = segmentNotes(frames([[60, 20, 0.4], [60, 2, 0.12], [60, 2, 0.05], [60, 20, 0.4]]));
    expect(n).toHaveLength(2);
    // neuer Ton beginnt nach dem leisesten Frame (Index 23 → 0,24 s minus halber Frame)
    expect(n[1].start).toBeCloseTo(0.235, 3);
  });
});

describe('Umrechnung in Clip-Noten', () => {
  const base = { bpm: 120, startTick: 0, latency: 0, clipLength: 1920 * 2, grid: 120, strength: 1, snapKey: null };
  it('rechnet Sekunden in Ticks mit Latenzausgleich', () => {
    // 120 BPM: 0,5 s = 1 Viertel = 480 Ticks
    expect(secondsToClipTick(0.55, { bpm: 120, startTick: 0, latency: 0.05 })).toBeCloseTo(480);
    expect(secondsToClipTick(0.5, { bpm: 120, startTick: -1920, latency: 0 })).toBeCloseTo(-1440);
  });
  it('quantisiert mit Stärke und rastet optional in die Tonart', () => {
    const raw = [{ start: 0.52, end: 0.98, midi: 61, meanMidi: 61.1, rms: 0.3 }];
    const [hard] = rawToClipNotes(raw, base);
    expect(hard).toMatchObject({ start: 480, duration: 480, pitch: 61 });
    const [soft] = rawToClipNotes(raw, { ...base, strength: 0 });
    expect(soft.start).toBe(499);
    const [snapped] = rawToClipNotes(raw, { ...base, snapKey: { root: 0, scale: 'major' } });
    expect(snapped.pitch).toBe(60);
  });
  it('verwirft Noten vor dem Clip-Anfang und kürzt am Ende', () => {
    const raw = [
      { start: -0.4, end: -0.1, midi: 60, meanMidi: 60, rms: 0.3 },
      { start: 1.8, end: 2.6, midi: 62, meanMidi: 62, rms: 0.3 },
    ];
    const notes = rawToClipNotes(raw, base);
    expect(notes).toHaveLength(1);
    expect(notes[0].start + notes[0].duration).toBeLessThanOrEqual(3840);
  });
  it('löst Überlappungen nach dem Quantisieren auf', () => {
    const raw = [
      { start: 0, end: 0.27, midi: 60, meanMidi: 60, rms: 0.3 },
      { start: 0.27, end: 0.5, midi: 62, meanMidi: 62, rms: 0.3 },
    ];
    const notes = rawToClipNotes(raw, { ...base, grid: 480 });
    for (let i = 1; i < notes.length; i++) {
      expect(notes[i - 1].start + notes[i - 1].duration).toBeLessThanOrEqual(notes[i].start);
    }
  });
  it('erstellt eine Tonhöhenkurve in Clip-Ticks', () => {
    const curve = framesToCurve(frames([[60, 10], [null, 4]]), { bpm: 120, startTick: 0, latency: 0 }, 1920);
    expect(curve[0]).toMatchObject({ tick: 0, midi: 60 });
    expect(curve.some((p) => p.midi === null)).toBe(true);
  });
});

describe('Ganze Kette', () => {
  it('macht aus einer gesummten Tonfolge die richtigen Noten', () => {
    // 120 BPM, Achtel = 0,25 s: C4 D4 E4 (je eine Viertel) mit Vibrato, dann G4 halbe Note
    const audio = hum([
      { midi: 60, dur: 0.45, vibrato: 0.2 },
      { midi: null, dur: 0.05 },
      { midi: 62, dur: 0.45, vibrato: 0.2 },
      { midi: null, dur: 0.05 },
      { midi: 64, dur: 0.45, vibrato: 0.2 },
      { midi: null, dur: 0.05 },
      { midi: 67, dur: 0.95, vibrato: 0.2 },
    ]);
    const res = analyzeHum(audio, SR, { bpm: 120, startTick: 0, latency: 0, clipLength: 1920, grid: 240, strength: 1, snapKey: null });
    expect(res.notes.map((n) => n.pitch)).toEqual([60, 62, 64, 67]);
    expect(res.notes.map((n) => n.start)).toEqual([0, 480, 960, 1440]);
    expect(res.curve.length).toBeGreaterThan(50);
  });
  it('setzt Einsätze und Enden ohne Quantisierung auf wenige Millisekunden genau', () => {
    // 120 BPM: 1 Tick ≈ 1,04 ms. Töne bei 0,5 s und 1,0 s, je 0,44 s lang.
    const audio = hum([
      { midi: null, dur: 0.5 },
      { midi: 60, dur: 0.44 },
      { midi: null, dur: 0.06 },
      { midi: 64, dur: 0.44 },
      { midi: null, dur: 0.2 },
    ]);
    const res = analyzeHum(audio, SR, { bpm: 120, startTick: 0, latency: 0, clipLength: 1920, grid: 120, strength: 0, snapKey: null });
    expect(res.notes.map((n) => n.pitch)).toEqual([60, 64]);
    for (const [i, start] of [480, 960].entries()) {
      expect(Math.abs(res.notes[i].start - start)).toBeLessThanOrEqual(6);
      expect(Math.abs(res.notes[i].start + res.notes[i].duration - (start + 422))).toBeLessThanOrEqual(12);
    }
  });
  it('gleicht die Latenz aus', () => {
    const audio = hum([{ midi: null, dur: 0.1 }, { midi: 69, dur: 0.5 }]);
    const res = analyzeHum(audio, SR, { bpm: 120, startTick: 0, latency: 0.1, clipLength: 1920, grid: 120, strength: 1, snapKey: null });
    expect(res.notes[0].start).toBe(0);
  });
});

describe('Latenz-Kalibrierung', () => {
  it('findet die Verzögerung der Klicks', () => {
    const samples = new Float32Array(SR * 2);
    const clicks = [0.2, 0.7, 1.2];
    for (const c of clicks) for (let i = 0; i < 200; i++) samples[Math.round((c + 0.08) * SR) + i] = 0.5 * Math.sin(i);
    // Leichtes Grundrauschen
    for (let i = 0; i < samples.length; i += 7) samples[i] += 0.003;
    const delays = clickDelays({ samples, sampleRate: SR, startTime: 10, clickTimes: clicks.map((c) => 10 + c) });
    expect(medianDelay(delays)!).toBeCloseTo(0.08, 2);
  });
  it('gibt null zurück, wenn kaum Klicks gehört wurden', () => {
    expect(medianDelay([null, null, 0.1])).toBeNull();
  });
});
