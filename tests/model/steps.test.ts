import { describe, expect, it } from 'vitest';
import { DRUM_PATTERNS, PATTERN_STEPS, STEP_VELOCITY } from '../../src/model/drumPatterns';
import { DRUM_VOICES, drumPitch, drumVoiceForPitch } from '../../src/model/drums';
import { createNote, createProject } from '../../src/model/factory';
import { patternNotes, setStep, setVelocity, stepMap, stepsPerBar, swingOffset, STEP_TICKS } from '../../src/model/ops/steps';
import { addDrumTrack } from '../../src/model/ops/tracks';
import { ticksPerBar } from '../../src/model/time';

const KICK = drumPitch('kick');
const SNARE = drumPitch('snare');

describe('Drum-Stimmen', () => {
  it('haben eindeutige GM-Tonhöhen', () => {
    const pitches = DRUM_VOICES.map((v) => v.pitch);
    expect(new Set(pitches).size).toBe(pitches.length);
    expect(drumVoiceForPitch(42)?.id).toBe('chh');
    expect(drumVoiceForPitch(60)).toBeUndefined();
  });
});

describe('Schritte', () => {
  it('schaltet Zellen an, aus und ersetzt doppelte', () => {
    let notes = setStep([], KICK, 4, 0.8);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ pitch: KICK, start: 4 * STEP_TICKS, duration: STEP_TICKS, velocity: 0.8 });
    notes = setStep(notes, KICK, 4, 1);
    expect(notes).toHaveLength(1);
    expect(notes[0].velocity).toBe(1);
    notes = setStep(notes, SNARE, 4, 0.5);
    expect(stepMap(notes).size).toBe(2);
    notes = setStep(notes, KICK, 4, null);
    expect(notes.map((n) => n.pitch)).toEqual([SNARE]);
  });
  it('ordnet Noten außerhalb des Rasters dem Schritt zu, in dem sie beginnen', () => {
    const off = createNote(KICK, STEP_TICKS * 2 + 30, 50);
    expect(stepMap([off]).has(`${KICK}:2`)).toBe(true);
    expect(setStep([off], KICK, 2, null)).toEqual([]);
  });
  it('begrenzt die Anschlagstärke', () => {
    const [n] = setStep([], KICK, 0, 0.8);
    expect(setVelocity([n], n.id, 3)[0].velocity).toBe(1);
    expect(setVelocity([n], n.id, -1)[0].velocity).toBe(0.05);
  });
  it('kennt die Schritte je Takt', () => {
    expect(stepsPerBar([4, 4])).toBe(16);
    expect(stepsPerBar([3, 4])).toBe(12);
    expect(stepsPerBar([6, 8])).toBe(12);
  });
});

describe('Swing', () => {
  it('verschiebt nur die zweite Sechzehntel jedes Achtels', () => {
    expect(swingOffset(0, 1)).toBe(0);
    expect(swingOffset(STEP_TICKS, 1)).toBe(60);
    expect(swingOffset(STEP_TICKS, 0.5)).toBe(30);
    expect(swingOffset(2 * STEP_TICKS, 1)).toBe(0);
    expect(swingOffset(3 * STEP_TICKS, 0)).toBe(0);
  });
});

describe('Beat-Vorlagen', () => {
  it('haben 16 gültige Zeichen je Stimme', () => {
    for (const p of DRUM_PATTERNS) {
      for (const row of Object.values(p.rows)) {
        expect(row).toHaveLength(PATTERN_STEPS);
        expect([...row!].every((c) => c === '.' || c in STEP_VELOCITY)).toBe(true);
      }
    }
  });
  it('haben eindeutige IDs, eine Gruppe und mindestens eine Stimme', () => {
    const ids = DRUM_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of DRUM_PATTERNS) {
      expect(p.group).toBeTruthy();
      expect(Object.keys(p.rows).length).toBeGreaterThan(0);
      expect(p.swing).toBeGreaterThanOrEqual(0);
      expect(p.swing).toBeLessThanOrEqual(1);
    }
  });
  it('füllt jeden Takt des Clips', () => {
    const pattern = DRUM_PATTERNS.find((p) => p.id === 'four-floor')!;
    const notes = patternNotes(pattern, 2 * ticksPerBar([4, 4]), [4, 4]);
    const kicks = notes.filter((n) => n.pitch === KICK).map((n) => n.start / STEP_TICKS);
    expect(kicks).toEqual([0, 4, 8, 12, 16, 20, 24, 28]);
    expect(notes.find((n) => n.pitch === drumPitch('chh'))?.velocity).toBe(0.45);
  });
  it('schneidet in 3/4 am Taktende ab', () => {
    const pattern = DRUM_PATTERNS.find((p) => p.id === 'four-floor')!;
    const notes = patternNotes(pattern, 2 * ticksPerBar([3, 4]), [3, 4]);
    const kicks = notes.filter((n) => n.pitch === KICK).map((n) => n.start / STEP_TICKS);
    expect(kicks).toEqual([0, 4, 8, 12, 16, 20]);
  });
});

describe('Drum-Spur', () => {
  it('legt Spur und Drum-Clip an', () => {
    const p = structuredClone(createProject());
    const { trackId, clipId } = addDrumTrack(p, 'kit-909', 2);
    const track = p.tracks.find((t) => t.id === trackId)!;
    expect(track).toMatchObject({ kind: 'drums', name: 'Drums 1', instrument: { presetId: 'kit-909' } });
    expect(p.clips[clipId]).toMatchObject({ kind: 'drums', name: 'Beat 1', length: 2 * ticksPerBar(p.timeSig) });
  });
});
