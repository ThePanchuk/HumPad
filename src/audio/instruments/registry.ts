import { CHIP, CLASSIC, ELECTRO } from './presets';
import type { Voice } from './voices';

// Instrument-Presets. Jedes Preset baut seine Klangerzeugung rein synthetisch
// aus Tone.js-Bausteinen (siehe presets.ts).

export type { Voice } from './voices';

export type InstrumentCategory = 'chip' | 'electro' | 'classic';

export const CATEGORIES: { id: InstrumentCategory; label: string }[] = [
  { id: 'chip', label: '8-Bit' },
  { id: 'electro', label: 'Elektro' },
  { id: 'classic', label: 'Klassik' },
];

export interface InstrumentPreset {
  id: string;
  name: string;
  category: InstrumentCategory;
  description: string;
  /** Kurze Phrase zum Vorhören: Folge von Akkorden (MIDI-Tonhöhen). */
  previewNotes: number[][];
  create(): Voice;
}

export const PRESETS: InstrumentPreset[] = [...CHIP, ...ELECTRO, ...CLASSIC];

export const DEFAULT_PRESET_ID = 'basic-synth';

export function getPreset(id: string): InstrumentPreset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS.find((p) => p.id === DEFAULT_PRESET_ID)!;
}
