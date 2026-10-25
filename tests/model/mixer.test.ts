import { describe, expect, it } from 'vitest';
import { clampParam, defaultParams, effectDef, EFFECTS, formatParam } from '../../src/model/effects';
import { createProject } from '../../src/model/factory';
import { placeClip } from '../../src/model/ops/arrangement';
import {
  addAutomationPoint,
  addEffect,
  addFadeIn,
  addFadeOut,
  automationGain,
  clearAutomation,
  moveAutomationPoint,
  moveEffect,
  removeAutomationPoint,
  removeEffect,
  setEffectParam,
  setMasterVolume,
  setTrackPan,
  setTrackVolume,
  toggleEffect,
} from '../../src/model/ops/mixer';
import { parseProject } from '../../src/model/schema';
import type { Project } from '../../src/model/types';
import { createProjectStore } from '../../src/state/projectStore';

const BAR = 1920;

function setup() {
  const p: Project = structuredClone(createProject());
  const track = p.tracks[0];
  return { p, track, id: track.id };
}

describe('Effekt-Beschreibungen', () => {
  it('haben Standardwerte innerhalb ihrer Bereiche', () => {
    for (const e of EFFECTS) {
      for (const d of e.params) {
        expect(d.default).toBeGreaterThanOrEqual(d.min);
        expect(d.default).toBeLessThanOrEqual(d.max);
        if (d.choices) expect(d.choices.some((c) => c.value === d.default)).toBe(true);
      }
    }
    expect(EFFECTS.map((e) => e.type)).toEqual(expect.arrayContaining(['reverb', 'delay', 'filter']));
  });
  it('begrenzen Werte und rasten Auswahlen ein', () => {
    const freq = effectDef('filter')!.params.find((d) => d.key === 'frequency')!;
    expect(clampParam(freq, 99999)).toBe(18000);
    const beats = effectDef('delay')!.params.find((d) => d.key === 'beats')!;
    expect(clampParam(beats, 0.8)).toBe(0.75);
  });
  it('formatieren Werte lesbar', () => {
    const d = effectDef('filter')!.params;
    expect(formatParam(d[1], 1200)).toBe('1,2 kHz');
    expect(formatParam(d[0], 1)).toBe('Hochpass');
    expect(formatParam(effectDef('reverb')!.params[2], 0.3)).toBe('30 %');
    expect(formatParam(effectDef('reverb')!.params[1], 0.02)).toBe('20 ms');
  });
});

describe('Mixer', () => {
  it('begrenzt Lautstärke und Panorama', () => {
    const { p, id, track } = setup();
    setTrackVolume(p, id, 20);
    expect(track.volumeDb).toBe(6);
    setTrackVolume(p, id, -200);
    expect(track.volumeDb).toBe(-60);
    setTrackPan(p, id, -3);
    expect(track.pan).toBe(-1);
    setMasterVolume(p, -3.33);
    expect(p.master.volumeDb).toBe(-3.3);
  });
});

describe('Effektkette', () => {
  it('fügt Effekte mit Standardwerten hinzu, schaltet, sortiert und entfernt sie', () => {
    const { p, id, track } = setup();
    const a = addEffect(p, id, 'reverb')!;
    const b = addEffect(p, id, 'delay')!;
    expect(track.effects.map((e) => e.type)).toEqual(['reverb', 'delay']);
    expect(track.effects[0].params).toEqual(defaultParams('reverb'));
    moveEffect(p, id, b, -1);
    expect(track.effects.map((e) => e.id)).toEqual([b, a]);
    moveEffect(p, id, b, -1); // schon oben: bleibt
    expect(track.effects[0].id).toBe(b);
    toggleEffect(p, id, a);
    expect(track.effects[1].enabled).toBe(false);
    setEffectParam(p, id, a, 'mix', 5);
    expect(track.effects[1].params.mix).toBe(1);
    setEffectParam(p, id, a, 'gibtsnicht', 1);
    expect(track.effects[1].params).not.toHaveProperty('gibtsnicht');
    removeEffect(p, id, b);
    expect(track.effects.map((e) => e.id)).toEqual([a]);
  });
  it('übersteht Speichern und Laden', () => {
    const { p, id } = setup();
    addEffect(p, id, 'filter');
    addFadeIn(p, id, 2);
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});

describe('Lautstärke-Automation', () => {
  it('interpoliert linear und hält außerhalb der Punkte', () => {
    const pts = [
      { tick: 1000, gain: 0 },
      { tick: 2000, gain: 1 },
      { tick: 3000, gain: 0.5 },
    ];
    expect(automationGain([], 500)).toBe(1);
    expect(automationGain(pts, 0)).toBe(0);
    expect(automationGain(pts, 1500)).toBeCloseTo(0.5);
    expect(automationGain(pts, 2500)).toBeCloseTo(0.75);
    expect(automationGain(pts, 9999)).toBe(0.5);
  });
  it('fügt Punkte sortiert ein, verschiebt und löscht sie', () => {
    const { p, id, track } = setup();
    addAutomationPoint(p, id, 2000, 1);
    const i = addAutomationPoint(p, id, 1000, 0.2);
    expect(i).toBe(0);
    const j = moveAutomationPoint(p, id, 0, 3000, 2);
    expect(j).toBe(1);
    expect(track.automation.volume).toEqual([
      { tick: 2000, gain: 1 },
      { tick: 3000, gain: 1 },
    ]);
    removeAutomationPoint(p, id, 0);
    expect(track.automation.volume).toHaveLength(1);
    clearAutomation(p, id);
    expect(track.automation.volume).toHaveLength(0);
  });
  it('legt Fade-In und Fade-Out um die Clips der Spur', () => {
    const { p, id, track } = setup();
    const clipId = Object.keys(p.clips)[0];
    placeClip(p, clipId, 2 * BAR, 8 * BAR); // Takt 3 bis 11
    addFadeIn(p, id, 2);
    addFadeOut(p, id, 1);
    expect(track.automation.volume).toEqual([
      { tick: 2 * BAR, gain: 0 },
      { tick: 4 * BAR, gain: 1 },
      { tick: 9 * BAR, gain: 1 },
      { tick: 10 * BAR, gain: 0 },
    ]);
    expect(automationGain(track.automation.volume, 3 * BAR)).toBeCloseTo(0.5);
    // Erneutes Fade-In ersetzt die Punkte im Bereich statt sie zu verdoppeln
    addFadeIn(p, id, 2);
    expect(track.automation.volume).toHaveLength(4);
  });
  it('lässt sich im Store rückgängig machen', () => {
    const { p, id } = setup();
    const store = createProjectStore(p);
    store.getState().dispatch('Fade-In', (d) => addFadeIn(d, id, 2));
    store.getState().dispatch('Hall', (d) => void addEffect(d, id, 'reverb'));
    store.getState().undo();
    store.getState().undo();
    expect(store.getState().project.tracks[0].automation.volume).toHaveLength(0);
    expect(store.getState().project.tracks[0].effects).toHaveLength(0);
  });
});
