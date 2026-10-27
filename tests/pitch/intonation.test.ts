import { describe, expect, it } from 'vitest';
import { classifyFrames, DEFAULT_CLASSIFY, estimateNoise, levelGate, type MeasuredFrame } from '../../src/pitch/analyze';
import {
  analyzeHum,
  classifyParams,
  DEFAULT_HUM_SETTINGS,
  measureHum,
  segmentParams,
} from '../../src/pitch/convert';
import { guessKey, tuningOffset } from '../../src/pitch/intonation';
import { DEFAULT_SEGMENT } from '../../src/pitch/segment';

const SR = 48000;
const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Künstliches Summen mit beliebig verstimmten Tönen (Tonhöhe als Kommazahl). */
function hum(parts: { midi: number | null; dur: number; amp?: number }[], noise = 0): Float32Array {
  const total = parts.reduce((s, p) => s + p.dur, 0);
  const out = new Float32Array(Math.round(total * SR));
  let pos = 0;
  let phase = 0;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const p of parts) {
    const n = Math.round(p.dur * SR);
    for (let i = 0; i < n; i++) {
      let v = noise * rnd() * Math.sqrt(3);
      if (p.midi !== null) {
        phase += (2 * Math.PI * midiToFreq(p.midi)) / SR;
        const env = Math.min(1, i / (0.02 * SR), (n - i) / (0.02 * SR));
        v += (p.amp ?? 0.4) * env * (Math.sin(phase) + 0.4 * Math.sin(2 * phase));
      }
      out[pos + i] = v;
    }
    pos += n;
  }
  return out;
}

const pitched = (meanMidi: number, start = 0, end = 0.4) => ({ meanMidi, start, end });

describe('Eigene Stimmung', () => {
  it('findet die gemeinsame Abweichung', () => {
    expect(tuningOffset([pitched(56.6), pitched(58.65), pitched(59.55)])).toBeCloseTo(-0.4, 1);
    expect(tuningOffset([pitched(60.2), pitched(62.25), pitched(64.15)])).toBeCloseTo(0.2, 1);
  });
  it('mittelt über die Halbton-Grenze hinweg richtig (Kreismittel)', () => {
    // −0,45 und +0,45 (= −0,55) liegen beide fast einen halben Ton daneben
    expect(Math.abs(tuningOffset([pitched(59.55), pitched(62.45)]))).toBeGreaterThan(0.4);
  });
  it('korrigiert nichts bei wild streuenden Tönen oder nur einer Note', () => {
    expect(tuningOffset([pitched(60), pitched(62.25), pitched(63.5), pitched(65.75)])).toBe(0);
    expect(tuningOffset([pitched(60.3)])).toBe(0);
  });
  it('gewichtet lange Töne stärker', () => {
    const off = tuningOffset([pitched(60.3, 0, 2), pitched(62, 2, 2.1)]);
    expect(off).toBeGreaterThan(0.25);
  });
});

describe('Tonart-Schätzung', () => {
  it('erkennt Dur und Moll', () => {
    // C-Dur-Tonleiter auf und ab, Grundton lang
    const cMajor = [60, 62, 64, 65, 67, 69, 71, 72, 67, 64, 60].map((pitch, i) => ({ pitch, duration: i === 10 || i === 0 ? 2 : 1 }));
    expect(guessKey(cMajor)?.key).toEqual({ root: 0, scale: 'major' });
    // a-Moll-Melodie mit Betonung auf A und E
    const aMinor = [57, 60, 64, 62, 60, 59, 57, 64, 57].map((pitch) => ({ pitch, duration: pitch === 57 ? 2 : pitch === 64 ? 1.5 : 1 }));
    expect(guessKey(aMinor)?.key).toEqual({ root: 9, scale: 'minor' });
  });
  it('erkennt transponierte Melodien', () => {
    const dMajor = [62, 64, 66, 67, 69, 71, 73, 74, 69, 66, 62].map((pitch, i) => ({ pitch, duration: i === 10 || i === 0 ? 2 : 1 }));
    expect(guessKey(dMajor)?.key).toEqual({ root: 2, scale: 'major' });
  });
  it('gibt null bei weniger als drei verschiedenen Tönen', () => {
    expect(guessKey([{ pitch: 60, duration: 1 }, { pitch: 72, duration: 1 }, { pitch: 67, duration: 0 }])).toBeNull();
  });
});

describe('Rauschpegel und Gate', () => {
  const frame = (time: number, rms: number): MeasuredFrame => ({ time, rms, freq: 220, clarity: 0.95 });
  it('misst das Grundrauschen im Vorlauf und übergeht Klicks', () => {
    const raw = Array.from({ length: 100 }, (_, i) => frame(i * 0.01, i % 25 === 0 ? 0.3 : 0.004));
    expect(estimateNoise(raw, 0.8, 0.04)).toBeCloseTo(0.004, 4);
  });
  it('liefert null bei zu kurzem Vorlauf', () => {
    const raw = Array.from({ length: 100 }, (_, i) => frame(i * 0.01, 0.004));
    expect(estimateNoise(raw, 0.1, 0.04)).toBeNull();
  });
  it('hebt das Gate über lautes Raumrauschen und senkt es in stillen Räumen', () => {
    const raw = [...Array.from({ length: 50 }, (_, i) => frame(i * 0.01, 0.02)), ...Array.from({ length: 50 }, (_, i) => frame(0.5 + i * 0.01, 0.1))];
    expect(levelGate(raw, { ...DEFAULT_CLASSIFY, noise: null })).toBeCloseTo(0.012, 3);
    expect(levelGate(raw, { ...DEFAULT_CLASSIFY, noise: 0.02 })).toBeCloseTo(0.05, 3);
    // leises Summen (0,02) in sehr stillem Raum: feste Untergrenze 0,006 entfällt
    const quiet = Array.from({ length: 50 }, (_, i) => frame(i * 0.01, i < 25 ? 0.0004 : 0.004));
    expect(classifyFrames(quiet, { noise: null }).filter((f) => f.midi !== null)).toHaveLength(0);
    expect(classifyFrames(quiet, { noise: 0.0004 }).filter((f) => f.midi !== null)).toHaveLength(25);
  });
  it('misst das Rauschen aus dem Vorzähler einer Aufnahme', () => {
    // 1 s Vorzähler (Rauschen), dann Summen; Clip-Tick 0 bei 1 s (120 BPM: 1 s = 960 Ticks)
    const samples = hum([{ midi: null, dur: 1 }, { midi: 60, dur: 1 }], 0.003);
    const m = measureHum(samples, SR, { bpm: 120, startTick: -960, latency: 0 });
    expect(m.noise).not.toBeNull();
    expect(m.noise!).toBeGreaterThan(0.002);
    expect(m.noise!).toBeLessThan(0.004);
    expect(measureHum(samples, SR, { bpm: 120, startTick: 0, latency: 0 }).noise).toBeNull();
  });
});

describe('Regler', () => {
  it('Mittelstellung entspricht den bisherigen Standardwerten', () => {
    const c = classifyParams(DEFAULT_HUM_SETTINGS);
    expect(c.minClarity).toBeCloseTo(DEFAULT_CLASSIFY.minClarity);
    expect(c.gateRatio).toBeCloseTo(DEFAULT_CLASSIFY.gateRatio);
    expect(c.noiseFactor).toBeCloseTo(DEFAULT_CLASSIFY.noiseFactor);
    const s = segmentParams(DEFAULT_HUM_SETTINGS);
    for (const k of Object.keys(s) as (keyof typeof s)[]) expect(s[k]).toBeCloseTo(DEFAULT_SEGMENT[k] as number);
  });
  it('mehr Empfindlichkeit = niedrigere Schwellen, mehr Teilen = kleinere Tonwechsel', () => {
    expect(classifyParams({ ...DEFAULT_HUM_SETTINGS, sensitivity: 100 }).minClarity!).toBeLessThan(0.8);
    expect(classifyParams({ ...DEFAULT_HUM_SETTINGS, sensitivity: 0 }).gateRatio!).toBeGreaterThan(0.12);
    expect(segmentParams({ ...DEFAULT_HUM_SETTINGS, splitting: 100 }).splitSemitones!).toBeLessThan(0.8);
  });
});

describe('Ganze Kette mit eigener Stimmung', () => {
  // Melodie A3 B3 C4 D4 E4, insgesamt ~0,45 Halbtöne zu tief gesummt, je Ton etwas schwankend
  const target = [57, 59, 60, 62, 64];
  const dev = [-0.3, -0.58, -0.4, -0.6, -0.35];
  const parts = target.flatMap((m, i) => [{ midi: m + dev[i], dur: 0.45 }, { midi: null, dur: 0.08 }]);
  const base = { bpm: 120, startTick: 0, latency: 0, clipLength: 4 * 1920, grid: 120, strength: 0, snapKey: null };

  it('trifft mit Stimmungsausgleich alle Töne', () => {
    const r = analyzeHum(hum(parts), SR, base);
    expect(r.notes.map((n) => n.pitch)).toEqual(target);
    expect(r.tuning).toBeLessThan(-0.35);
    expect(r.tuning).toBeGreaterThan(-0.55);
  });
  it('ohne Ausgleich rutschen einzelne Töne auf den Nachbarton', () => {
    const r = analyzeHum(hum(parts), SR, { ...base, settings: { ...DEFAULT_HUM_SETTINGS, correctTuning: false } });
    expect(r.notes.map((n) => n.pitch)).not.toEqual(target);
  });
  it('rastet auf Wunsch in die erkannte Tonart', () => {
    // C♯ (61) wäre in a-Moll/C-Dur fremd und wird eingerastet
    const melody = [57, 60, 64, 61, 57, 64, 60, 57].flatMap((m) => [{ midi: m, dur: 0.3 }, { midi: null, dur: 0.06 }]);
    const r = analyzeHum(hum(melody), SR, { ...base, snapKey: 'detected' });
    expect(r.key).not.toBeNull();
    expect(r.notes.map((n) => n.pitch)).not.toContain(61);
  });
});
