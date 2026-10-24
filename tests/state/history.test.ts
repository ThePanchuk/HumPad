import { describe, expect, it } from 'vitest';
import { createNote, createProject } from '../../src/model/factory';
import { createProjectStore } from '../../src/state/projectStore';

function setup() {
  const store = createProjectStore(createProject());
  const clipId = Object.keys(store.getState().project.clips)[0];
  const notes = () => store.getState().project.clips[clipId].notes;
  return { store, clipId, notes };
}

describe('Undo/Redo', () => {
  it('macht einzelne Änderungen rückgängig und wiederholt sie', () => {
    const { store, clipId, notes } = setup();
    store.getState().dispatch('Note', (p) => {
      p.clips[clipId].notes.push(createNote(60, 0, 120));
    });
    store.getState().dispatch('Tempo', (p) => {
      p.bpm = 90;
    });
    expect(notes()).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().project.bpm).toBe(110);
    store.getState().undo();
    expect(notes()).toHaveLength(0);
    store.getState().redo();
    store.getState().redo();
    expect(notes()).toHaveLength(1);
    expect(store.getState().project.bpm).toBe(90);
  });

  it('fasst eine Transaktion zu einem Schritt zusammen', () => {
    const { store, clipId, notes } = setup();
    store.getState().dispatch('Note', (p) => {
      p.clips[clipId].notes.push(createNote(60, 0, 120));
    });
    store.getState().begin('Verschieben');
    for (let i = 1; i <= 5; i++) {
      store.getState().dispatch('drag', (p) => {
        p.clips[clipId].notes[0].start = i * 10;
      });
    }
    store.getState().commit();
    expect(notes()[0].start).toBe(50);
    expect(store.getState().past).toHaveLength(2);
    store.getState().undo();
    expect(notes()[0].start).toBe(0);
    store.getState().redo();
    expect(notes()[0].start).toBe(50);
  });

  it('verwirft eine abgebrochene Transaktion', () => {
    const { store, clipId, notes } = setup();
    store.getState().begin('Zeichnen');
    store.getState().dispatch('add', (p) => {
      p.clips[clipId].notes.push(createNote(60, 0, 120));
    });
    store.getState().dispatch('move', (p) => {
      p.clips[clipId].notes[0].pitch = 70;
    });
    store.getState().cancel();
    expect(notes()).toHaveLength(0);
    expect(store.getState().past).toHaveLength(0);
  });

  it('fasst Regler-Änderungen mit gleichem Schlüssel zusammen', () => {
    const { store } = setup();
    for (const bpm of [111, 112, 113]) {
      store.getState().dispatch(
        'Tempo',
        (p) => {
          p.bpm = bpm;
        },
        { coalesceKey: 'bpm' },
      );
    }
    expect(store.getState().past).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().project.bpm).toBe(110);
  });

  it('verwirft Redo nach neuer Änderung und ignoriert No-ops', () => {
    const { store } = setup();
    store.getState().dispatch('Tempo', (p) => {
      p.bpm = 100;
    });
    store.getState().undo();
    store.getState().dispatch('Name', (p) => {
      p.name = 'X';
    });
    expect(store.getState().future).toHaveLength(0);
    store.getState().dispatch('nichts', () => {});
    expect(store.getState().past).toHaveLength(1);
  });
});

describe('Transaktionsnamen', () => {
  it('übernimmt beim Abschluss einen genaueren Namen', () => {
    const store = createProjectStore(createProject());
    store.getState().begin('Schritte bearbeiten');
    store.getState().dispatch('x', (p) => {
      p.bpm = 99;
    });
    store.getState().commit('Anschlag ändern');
    expect(store.getState().past.at(-1)?.label).toBe('Anschlag ändern');
  });
});
