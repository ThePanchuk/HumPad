import { describe, expect, it } from 'vitest';
import { voicesNeeded, type PlannedNote } from '../../src/audio/instruments/polyphony';

const chord = (time: number, pitches: number[], duration = 0.1): PlannedNote[] => pitches.map((pitch) => ({ time, duration, pitch }));

describe('Stimmenbedarf', () => {
  it('braucht je Ton eines Akkords eine Stimme', () => {
    expect(voicesNeeded(chord(0, [60, 64, 67]), 0.5)).toBe(3);
  });

  it('schlägt dieselbe Tonhöhe neu an, statt eine zweite Stimme zu belegen', () => {
    // Akkord zweimal kurz hintereinander, das Release des ersten läuft noch
    expect(voicesNeeded([...chord(0, [60, 64, 67]), ...chord(0.07, [60, 64, 67])], 0.9)).toBe(3);
  });

  it('nutzt ausgeklungene Stimmen wieder', () => {
    expect(voicesNeeded([...chord(0, [60, 64, 67]), ...chord(1, [62, 65, 69])], 0.5)).toBe(3);
  });

  it('braucht neue Stimmen, solange andere Töne noch ausklingen', () => {
    expect(voicesNeeded([...chord(0, [60, 64, 67]), ...chord(0.3, [62, 65, 69])], 0.5)).toBe(6);
  });

  it('bleibt beim Höchstwert', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ time: i * 0.01, duration: 2, pitch: 40 + i }));
    expect(voicesNeeded(many, 0.5, 32)).toBe(32);
  });

  it('sortiert die Noten selbst', () => {
    expect(voicesNeeded([...chord(1, [62]), ...chord(0, [60])], 0.5)).toBe(1);
  });
});
