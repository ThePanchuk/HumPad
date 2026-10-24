import { describe, expect, it } from 'vitest';
import { createNote } from '../../src/model/factory';
import { cloneNotes, deleteNotes, moveNotes, notesInRect, resizeNotes, selectionSpan } from '../../src/model/ops/notes';

describe('Notenoperationen', () => {
  const a = createNote(60, 0, 240);
  const b = createNote(64, 480, 240);
  const both = new Set([a.id, b.id]);

  it('verschiebt Noten in Zeit und Tonhöhe', () => {
    const out = moveNotes([a, b], new Set([b.id]), 120, 2);
    expect(out[1]).toMatchObject({ start: 600, pitch: 66 });
    expect(out[0]).toBe(a);
  });
  it('begrenzt die Gruppe am Clip-Anfang', () => {
    const out = moveNotes([a, b], both, -300, 0);
    expect(out.map((n) => n.start)).toEqual([0, 480]);
    const out2 = moveNotes([b], new Set([b.id]), -600, 0);
    expect(out2[0].start).toBe(0);
  });
  it('begrenzt die Tonhöhe auf 0–127 für die ganze Gruppe', () => {
    const out = moveNotes([a, b], both, 0, 100);
    expect(out.map((n) => n.pitch)).toEqual([123, 127]);
  });
  it('ändert Längen mit Mindestlänge', () => {
    const out = resizeNotes([a], new Set([a.id]), -1000, 30);
    expect(out[0].duration).toBe(30);
  });
  it('löscht und klont', () => {
    expect(deleteNotes([a, b], new Set([a.id]))).toEqual([b]);
    const c = cloneNotes([a, b], 960);
    expect(c.map((n) => n.start)).toEqual([960, 1440]);
    expect(c[0].id).not.toBe(a.id);
  });
  it('berechnet Spannweite und Rechteckauswahl', () => {
    expect(selectionSpan([a, b])).toEqual({ start: 0, end: 720 });
    expect(notesInRect([a, b], 200, 500, 59, 61)).toEqual([a.id]);
    expect(notesInRect([a, b], 500, 0, 70, 50)).toEqual([a.id, b.id]);
  });
});
