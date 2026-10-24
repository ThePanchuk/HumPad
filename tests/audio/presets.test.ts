import { describe, expect, it } from 'vitest';
import { CATEGORIES, getPreset, PRESETS } from '../../src/audio/instruments/registry';

describe('Instrument-Presets', () => {
  it('haben eindeutige IDs, Namen und Beschreibungen', () => {
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PRESETS) {
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
      expect(p.previewNotes.length).toBeGreaterThan(0);
    }
  });

  it('decken alle geforderten Klangfarben ab', () => {
    const byCat = (c: string) => PRESETS.filter((p) => p.category === c).map((p) => p.id);
    expect(byCat('chip')).toEqual(
      expect.arrayContaining(['chip-pulse-12', 'chip-pulse-25', 'chip-square', 'chip-triangle', 'chip-noise']),
    );
    expect(byCat('electro')).toEqual(
      expect.arrayContaining(['electro-saw-lead', 'electro-fm', 'electro-sub-bass', 'electro-pad']),
    );
    expect(byCat('classic')).toEqual(expect.arrayContaining(['classic-piano', 'classic-strings', 'classic-flute']));
    expect(CATEGORIES.map((c) => c.id).sort()).toEqual(['chip', 'classic', 'electro']);
  });

  it('fällt bei unbekannter ID auf den einfachen Synth zurück', () => {
    expect(getPreset('gibtsnicht').id).toBe('basic-synth');
  });
});

describe('Drum-Kits', () => {
  it('gibt es in allen fünf geforderten Varianten', async () => {
    const { KITS } = await import('../../src/audio/drums/kits');
    expect(KITS.map((k) => k.id)).toEqual(['kit-808', 'kit-909', 'kit-acoustic', 'kit-8bit', 'kit-lofi']);
  });
  it('belegen jede Drum-Stimme', async () => {
    const { KITS } = await import('../../src/audio/drums/kits');
    const { DRUM_VOICES } = await import('../../src/model/drums');
    for (const kit of KITS) {
      for (const v of DRUM_VOICES) expect(kit.pieces[v.id], `${kit.id}/${v.id}`).toBeDefined();
    }
  });
  it('stehen als Kategorie „drums“ in der Preset-Liste', () => {
    expect(PRESETS.filter((p) => p.category === 'drums')).toHaveLength(5);
    expect(getPreset('kit-gibtsnicht').id).toBe('kit-808');
  });
});
