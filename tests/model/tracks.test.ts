import { describe, expect, it } from 'vitest';
import { createNote, createProject } from '../../src/model/factory';
import { addInstrumentTrack, mainClipIds, removeTrack, setTrackPreset } from '../../src/model/ops/tracks';
import { ticksPerBar } from '../../src/model/time';
import { createProjectStore } from '../../src/state/projectStore';

describe('Spuren', () => {
  it('legt eine Spur mit leerem Clip und eigener Farbe an', () => {
    const p = structuredClone(createProject());
    const { trackId, clipId } = addInstrumentTrack(p, 'classic-flute', 2);
    const track = p.tracks.find((t) => t.id === trackId)!;
    expect(p.tracks).toHaveLength(2);
    expect(track.name).toBe('Track 2');
    expect(track.instrument.presetId).toBe('classic-flute');
    expect(track.color).not.toBe(p.tracks[0].color);
    expect(p.clips[clipId]).toMatchObject({ trackId, length: 2 * ticksPerBar(p.timeSig), notes: [] });
    expect(mainClipIds(p)).toEqual([Object.keys(p.clips)[0], clipId]);
  });

  it('vergibt keinen Namen doppelt', () => {
    const p = structuredClone(createProject());
    addInstrumentTrack(p, 'chip-square', 1);
    p.tracks[1].name = 'Track 3';
    addInstrumentTrack(p, 'chip-square', 1);
    expect(p.tracks.map((t) => t.name)).toEqual(['Synth', 'Track 3', 'Track 4']);
  });

  it('entfernt Spur samt Clips, Platzierungen und Pads', () => {
    const p = structuredClone(createProject());
    const { trackId, clipId } = addInstrumentTrack(p, 'chip-square', 1);
    p.arrangement.push({ id: 'pl', clipId, start: 0, offset: 0, length: 1920 });
    p.pads = [{ clipId, mode: 'start' }];
    expect(removeTrack(p, trackId)).toBe(true);
    expect(p.tracks).toHaveLength(1);
    expect(p.clips[clipId]).toBeUndefined();
    expect(p.arrangement).toHaveLength(0);
    expect(p.pads).toEqual([]);
  });

  it('lässt die letzte Spur stehen', () => {
    const p = structuredClone(createProject());
    expect(removeTrack(p, p.tracks[0].id)).toBe(false);
    expect(p.tracks).toHaveLength(1);
  });

  it('macht Löschen und Klangwechsel rückgängig', () => {
    const store = createProjectStore(createProject());
    let ids = { trackId: '', clipId: '' };
    store.getState().dispatch('add', (p) => {
      ids = addInstrumentTrack(p, 'chip-square', 1);
    });
    store.getState().dispatch('note', (p) => {
      p.clips[ids.clipId].notes.push(createNote(60, 0, 120));
    });
    store.getState().dispatch('preset', (p) => setTrackPreset(p, ids.trackId, 'electro-pad'));
    store.getState().dispatch('del', (p) => {
      removeTrack(p, ids.trackId);
    });
    expect(store.getState().project.tracks).toHaveLength(1);
    store.getState().undo();
    const restored = store.getState().project;
    expect(restored.tracks[1].instrument.presetId).toBe('electro-pad');
    expect(restored.clips[ids.clipId].notes).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().project.tracks[1].instrument.presetId).toBe('chip-square');
  });
});

describe('Beispielprojekt', () => {
  it('ist ein gültiges Projekt mit Melodie, Bass und Beat', async () => {
    const { createDemoProject } = await import('../../src/model/demo');
    const { parseProject } = await import('../../src/model/schema');
    const p = createDemoProject();
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(p.tracks.map((t) => t.name)).toEqual(['Melody', 'Bass', 'Drums 1']);
    expect(Object.values(p.clips).every((c) => c.notes.every((n) => n.start + n.duration <= c.length))).toBe(true);
  });
});
