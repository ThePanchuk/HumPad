import { describe, expect, it } from 'vitest';
import { createNote, createProject } from '../../src/model/factory';
import {
  addClip,
  arrangementEnd,
  arrangementEvents,
  deleteClip,
  duplicateClip,
  duplicatePlacements,
  movePlacement,
  placeClip,
  placementNotes,
  removeRange,
  splitPlacement,
  stretchPlacement,
  trimPlacement,
} from '../../src/model/ops/arrangement';
import { addDrumTrack, addInstrumentTrack } from '../../src/model/ops/tracks';
import type { Project } from '../../src/model/types';

const BAR = 1920;

function setup() {
  const p: Project = structuredClone(createProject());
  const clip = Object.values(p.clips)[0];
  clip.length = BAR; // 1 Takt: Viertel C D E F
  clip.notes = [createNote(60, 0, 480), createNote(62, 480, 480), createNote(64, 960, 480), createNote(65, 1440, 480)];
  const id = placeClip(p, clip.id, 0);
  const pl = () => p.arrangement.find((x) => x.id === id)!;
  return { p, clip, id, pl };
}

describe('Platzierungen', () => {
  it('spielt den Clip-Inhalt im Fenster, mit Wiederholung', () => {
    const { p, clip, pl } = setup();
    pl().length = 2 * BAR;
    const notes = placementNotes(clip, pl());
    expect(notes.map((n) => [n.pitch, n.start])).toEqual([
      [60, 0], [62, 480], [64, 960], [65, 1440],
      [60, 1920], [62, 2400], [64, 2880], [65, 3360],
    ]);
    expect(arrangementEnd(p)).toBe(2 * BAR);
  });

  it('berücksichtigt den Versatz', () => {
    const { clip, pl } = setup();
    pl().offset = 960;
    pl().length = BAR;
    expect(placementNotes(clip, pl()).map((n) => [n.pitch, n.start])).toEqual([
      [64, 0], [65, 480], [60, 960], [62, 1440],
    ]);
  });

  it('liefert Ereignisse in Song-Ticks, nur innerhalb der Platzierung', () => {
    const { p, pl } = setup();
    pl().start = BAR;
    pl().length = 1200; // endet mitten in der dritten Note
    const ev = arrangementEvents(p, 0, 4 * BAR);
    expect(ev.map((e) => [e.pitch, e.tick, e.duration])).toEqual([
      [60, 1920, 480], [62, 2400, 480], [64, 2880, 240],
    ]);
    expect(arrangementEvents(p, 2400, 2880).map((e) => e.pitch)).toEqual([62]);
  });

  it('wendet Swing bei Drum-Clips an', () => {
    const p: Project = structuredClone(createProject());
    const { clipId } = addDrumTrack(p, 'kit-808', 1);
    p.clips[clipId].notes = [createNote(42, 0, 120), createNote(42, 120, 120)];
    p.clips[clipId].swing = 1;
    placeClip(p, clipId, BAR);
    expect(arrangementEvents(p, 0, 2 * BAR).map((e) => e.tick)).toEqual([1920, 2100]);
  });
});

describe('Schneiden', () => {
  it('teilt eine Platzierung in zwei, ohne den Clip zu ändern', () => {
    const { p, clip, id, pl } = setup();
    const before = structuredClone(clip.notes);
    const parts = splitPlacement(p, id, 720)!;
    expect(parts).toHaveLength(2);
    const right = p.arrangement.find((x) => x.id === parts[1])!;
    expect(pl()).toMatchObject({ start: 0, offset: 0, length: 720 });
    expect(right).toMatchObject({ start: 720, offset: 720, length: 1200 });
    expect(clip.notes).toEqual(before);
    // Zusammen klingen beide Teile wie vorher (zweite Note wird am Schnitt geteilt)
    expect(arrangementEvents(p, 0, BAR).map((e) => e.pitch)).toEqual([60, 62, 64, 65]);
  });

  it('entfernt einen Bereich aus der Mitte', () => {
    const { p, id } = setup();
    removeRange(p, id, 480, 960);
    const parts = p.arrangement.map((x) => [x.start, x.length, x.offset]).sort((a, b) => a[0] - b[0]);
    expect(parts).toEqual([[0, 480, 0], [960, 960, 960]]);
    expect(arrangementEvents(p, 0, BAR).map((e) => e.pitch)).toEqual([60, 64, 65]);
  });

  it('entfernt Bereiche am Rand und ganze Platzierungen', () => {
    const { p, id, pl } = setup();
    removeRange(p, id, 0, 480);
    expect(pl()).toMatchObject({ start: 480, length: 1440, offset: 480 });
    removeRange(p, id, 0, 5000);
    expect(p.arrangement).toHaveLength(0);
  });
});

describe('Trimmen', () => {
  it('kürzt Anfang und Ende ohne Tempoänderung', () => {
    const { p, clip, id, pl } = setup();
    trimPlacement(p, id, 'start', 480);
    expect(pl()).toMatchObject({ start: 480, offset: 480, length: 1440 });
    trimPlacement(p, id, 'end', 1440);
    expect(pl()).toMatchObject({ start: 480, length: 960 });
    expect(placementNotes(clip, pl()).map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [62, 0, 480], [64, 480, 480],
    ]);
  });

  it('verlängert über das Clip-Ende hinaus (Wiederholung)', () => {
    const { p, id, pl } = setup();
    trimPlacement(p, id, 'end', 3 * BAR);
    expect(pl().length).toBe(3 * BAR);
    expect(arrangementEvents(p, 0, 3 * BAR)).toHaveLength(12);
  });
});

describe('Strecken und Stauchen', () => {
  it('streckt: Positionen und Längen werden skaliert, Tonhöhen bleiben', () => {
    const { p, clip, id, pl } = setup();
    stretchPlacement(p, id, 2 * BAR);
    expect(pl()).toMatchObject({ length: 2 * BAR, offset: 0, clipId: clip.id });
    expect(clip.length).toBe(2 * BAR);
    expect(clip.notes.map((n) => [n.pitch, n.start, n.duration])).toEqual([
      [60, 0, 960], [62, 960, 960], [64, 1920, 960], [65, 2880, 960],
    ]);
  });

  it('staucht: Noten werden schneller, Clip-Länge bleibt ganze Takte', () => {
    const { p, clip, id, pl } = setup();
    stretchPlacement(p, id, 960);
    expect(pl().length).toBe(960);
    expect(clip.length).toBe(BAR);
    expect(clip.notes.map((n) => [n.start, n.duration])).toEqual([[0, 240], [240, 240], [480, 240], [720, 240]]);
  });

  it('streckt nur den sichtbaren Ausschnitt', () => {
    const { p, clip, id } = setup();
    trimPlacement(p, id, 'start', 960); // nur E und F sichtbar
    stretchPlacement(p, id, BAR);
    expect(clip.notes.map((n) => [n.pitch, n.start, n.duration])).toEqual([[64, 0, 960], [65, 960, 960]]);
  });

  it('macht einen mehrfach benutzten Clip vorher unabhängig', () => {
    const { p, clip, id, pl } = setup();
    placeClip(p, clip.id, 4 * BAR);
    stretchPlacement(p, id, 2 * BAR);
    expect(pl().clipId).not.toBe(clip.id);
    expect(clip.notes[1].start).toBe(480); // Original unverändert
    expect(p.clips[pl().clipId].notes[1].start).toBe(960);
  });

  it('skaliert die Tonhöhenkurve mit', () => {
    const { p, clip, id, pl } = setup();
    clip.pitchCurve = [{ tick: 0, midi: 60, clarity: 0.9 }, { tick: 960, midi: 64, clarity: 0.9 }];
    stretchPlacement(p, id, 2 * BAR);
    const curve = p.clips[pl().clipId].pitchCurve!.filter((pt) => pt.midi !== null);
    expect(curve.map((pt) => pt.tick)).toEqual([0, 1920]);
  });
});

describe('Verschieben und Kopieren', () => {
  it('verschiebt und kopiert den Clip beim Spurwechsel', () => {
    const { p, clip, id, pl } = setup();
    const { trackId } = addInstrumentTrack(p, 'chip-square', 1);
    movePlacement(p, id, 960, trackId);
    expect(pl().start).toBe(960);
    const moved = p.clips[pl().clipId];
    expect(moved.trackId).toBe(trackId);
    expect(moved.id).not.toBe(clip.id);
    expect(moved.notes).toHaveLength(4);
  });

  it('lässt Platzierungen nicht auf eine Drum-Spur wechseln', () => {
    const { p, clip, id, pl } = setup();
    const { trackId } = addDrumTrack(p, 'kit-808', 1);
    movePlacement(p, id, 0, trackId);
    expect(pl().clipId).toBe(clip.id);
  });

  it('dupliziert die Auswahl direkt dahinter', () => {
    const { p, id } = setup();
    const copies = duplicatePlacements(p, new Set([id]), BAR);
    expect(p.arrangement.find((x) => x.id === copies[0])!.start).toBe(BAR);
  });
});

describe('Clips verwalten', () => {
  it('legt neue Clips an, dupliziert und löscht sie samt Platzierungen', () => {
    const { p, clip } = setup();
    const trackId = clip.trackId;
    const a = addClip(p, trackId, 2);
    expect(p.clips[a]).toMatchObject({ kind: 'notes', length: 2 * BAR, notes: [] });
    const b = duplicateClip(p, clip.id);
    expect(p.clips[b].notes).toHaveLength(4);
    expect(p.clips[b].notes[0].id).not.toBe(clip.notes[0].id);
    expect(deleteClip(p, clip.id)).toBe(true);
    expect(p.arrangement).toHaveLength(0);
  });

  it('lässt den letzten Clip einer Spur stehen', () => {
    const { p, clip } = setup();
    expect(deleteClip(p, clip.id)).toBe(false);
  });
});

describe('Im Store (Immer-Entwürfe) mit Undo', () => {
  it('streckt, verschiebt über Spuren und dupliziert Clips – alles rückgängig machbar', async () => {
    const { createProjectStore } = await import('../../src/state/projectStore');
    const { duplicateClip } = await import('../../src/model/ops/arrangement');
    const { p, clip, id } = setup();
    placeClip(p, clip.id, 4 * BAR); // Clip zweimal benutzt → Strecken legt Kopie an
    const { trackId } = addInstrumentTrack(p, 'chip-square', 1);
    const store = createProjectStore(p);
    const s = () => store.getState();
    s().dispatch('strecken', (d) => stretchPlacement(d, id, 2 * BAR));
    s().dispatch('Spur wechseln', (d) => movePlacement(d, id, 0, trackId));
    s().dispatch('Clip kopieren', (d) => void duplicateClip(d, clip.id));
    const pl = s().project.arrangement.find((x) => x.id === id)!;
    expect(s().project.clips[pl.clipId].trackId).toBe(trackId);
    expect(Object.keys(s().project.clips)).toHaveLength(5);
    s().undo();
    s().undo();
    s().undo();
    expect(Object.keys(s().project.clips)).toHaveLength(2);
    expect(s().project.arrangement.find((x) => x.id === id)!.clipId).toBe(clip.id);
  });
});
