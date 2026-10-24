import { describe, expect, it } from 'vitest';
import { createNote } from '../../src/model/factory';
import { quantizeNote, quantizeNotes, quantizeValue } from '../../src/model/ops/quantize';

const G = 120; // 1/16

describe('quantizeValue', () => {
  it('rastet bei 100 % exakt ein', () => {
    expect(quantizeValue(130, G, 1)).toBe(120);
    expect(quantizeValue(185, G, 1)).toBe(240);
  });
  it('lässt bei 0 % alles unverändert', () => {
    expect(quantizeValue(130, G, 0)).toBe(130);
  });
  it('verschiebt bei 50 % die halbe Strecke', () => {
    expect(quantizeValue(140, G, 0.5)).toBe(130);
    expect(quantizeValue(220, G, 0.5)).toBe(230);
  });
  it('begrenzt die Stärke auf 0–1', () => {
    expect(quantizeValue(140, G, 2)).toBe(120);
    expect(quantizeValue(140, G, -1)).toBe(140);
  });
});

describe('quantizeNote', () => {
  it('ändert ohne quantizeEnd nur den Start', () => {
    const n = quantizeNote(createNote(60, 130, 100), { grid: G, strength: 1, quantizeEnd: false });
    expect(n.start).toBe(120);
    expect(n.duration).toBe(100);
  });
  it('richtet mit quantizeEnd auch das Ende aus', () => {
    const n = quantizeNote(createNote(60, 130, 100), { grid: G, strength: 1, quantizeEnd: true });
    expect(n.start).toBe(120);
    expect(n.start + n.duration).toBe(240);
  });
  it('quantisiert das Ende anteilig', () => {
    const n = quantizeNote(createNote(60, 140, 120), { grid: G, strength: 0.5, quantizeEnd: true });
    expect(n.start).toBe(130);
    expect(n.start + n.duration).toBe(250); // 260 → halbe Strecke zu 240
  });
  it('lässt keine Note verschwinden', () => {
    const n = quantizeNote(createNote(60, 125, 20), { grid: G, strength: 1, quantizeEnd: true });
    expect(n.duration).toBe(G);
  });
  it('schiebt keine Note hinter das Clip-Ende', () => {
    const n = quantizeNote(createNote(60, 1915, 50), { grid: G, strength: 1, quantizeEnd: false, clipLength: 1920 });
    expect(n.start).toBe(1800);
  });
  it('wirkt nur auf ausgewählte Noten', () => {
    const a = createNote(60, 130, 100);
    const b = createNote(62, 250, 100);
    const out = quantizeNotes([a, b], new Set([b.id]), { grid: G, strength: 1, quantizeEnd: false });
    expect(out[0].start).toBe(130);
    expect(out[1].start).toBe(240);
  });
  it('funktioniert mit Triolenraster', () => {
    expect(quantizeValue(170, 160, 1)).toBe(160);
  });
});
