import { drumKitVoice, KITS } from '../drums/kits';
import { CHIP, CLASSIC, ELECTRO } from './presets';
import type { Voice } from './voices';

// Instrument-Presets. Jedes Preset baut seine Klangerzeugung rein synthetisch
// aus Tone.js-Bausteinen (siehe presets.ts).

export type { Voice } from './voices';

export type InstrumentCategory = 'chip' | 'electro' | 'classic' | 'drums';

export const CATEGORIES: { id: InstrumentCategory; label: string }[] = [
  { id: 'chip', label: '8-Bit' },
  { id: 'electro', label: 'Electronic' },
  { id: 'classic', label: 'Classical' },
];

/** Drum-Kits stehen als eigene Kategorie nur bei Drum-Spuren zur Wahl. */
export const DRUM_CATEGORY: { id: InstrumentCategory; label: string } = { id: 'drums', label: 'Drum kits' };

export interface InstrumentPreset {
  id: string;
  name: string;
  category: InstrumentCategory;
  description: string;
  /** Kurze Phrase zum Vorhören: Folge von Akkorden (MIDI-Tonhöhen). */
  previewNotes: number[][];
  /** Abstand der Vorhör-Akkorde in Sekunden (Standard: Einzeltöne 0,22 s, Akkorde 1 s). */
  previewStep?: number;
  create(): Voice;
}

// Vorhören eines Kits: ein Takt Grundbeat.
const KIT_PREVIEW = [[36, 42], [42], [38, 42], [42], [36, 42], [36, 42], [38, 42], [46]];

export const DRUM_PRESETS: InstrumentPreset[] = KITS.map((kit) => ({
  id: kit.id,
  name: kit.name,
  category: 'drums',
  description: kit.description,
  previewNotes: KIT_PREVIEW,
  previewStep: 0.2,
  create: () => drumKitVoice(kit),
}));

export const PRESETS: InstrumentPreset[] = [...CHIP, ...ELECTRO, ...CLASSIC, ...DRUM_PRESETS];

export const DEFAULT_PRESET_ID = 'basic-synth';
export const DEFAULT_KIT_ID = 'kit-808';

export function getPreset(id: string): InstrumentPreset {
  const fallback = id.startsWith('kit-') ? DEFAULT_KIT_ID : DEFAULT_PRESET_ID;
  return PRESETS.find((p) => p.id === id) ?? PRESETS.find((p) => p.id === fallback)!;
}
