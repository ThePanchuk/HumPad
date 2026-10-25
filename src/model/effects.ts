// Effekt-Beschreibungen als reine Daten (Name, Parameter, Standardwerte).
// Die Klangerzeugung dazu steht in src/audio/effects/. Neuer Effekt =
// Eintrag hier + Baustein dort.

export type EffectType = 'reverb' | 'delay' | 'filter' | 'drive';

export interface ParamDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: 'Hz' | 's' | 'ms' | '%';
  /** Regler logarithmisch (z. B. Frequenzen). */
  log?: boolean;
  /** Auswahl statt Regler. */
  choices?: { value: number; label: string }[];
}

export interface EffectDef {
  type: EffectType;
  label: string;
  description: string;
  params: ParamDef[];
}

export const EFFECTS: EffectDef[] = [
  {
    type: 'reverb',
    label: 'Hall',
    description: 'Raumklang – von kleinem Zimmer bis Kathedrale',
    params: [
      { key: 'decay', label: 'Raumgröße', min: 0.3, max: 10, step: 0.1, default: 2.5, unit: 's' },
      { key: 'preDelay', label: 'Vorverzögerung', min: 0, max: 0.2, step: 0.005, default: 0.02, unit: 's' },
      { key: 'mix', label: 'Anteil', min: 0, max: 1, step: 0.01, default: 0.3, unit: '%' },
    ],
  },
  {
    type: 'delay',
    label: 'Echo',
    description: 'Wiederholungen im Takt des Songs',
    params: [
      {
        key: 'beats',
        label: 'Abstand',
        min: 0.25,
        max: 2,
        step: 0.25,
        default: 0.75,
        choices: [
          { value: 0.25, label: '1/16' },
          { value: 0.5, label: '1/8' },
          { value: 0.75, label: '1/8 punktiert' },
          { value: 1, label: '1/4' },
          { value: 1.5, label: '1/4 punktiert' },
          { value: 2, label: '1/2' },
        ],
      },
      { key: 'feedback', label: 'Wiederholungen', min: 0, max: 0.9, step: 0.01, default: 0.35, unit: '%' },
      { key: 'mix', label: 'Anteil', min: 0, max: 1, step: 0.01, default: 0.25, unit: '%' },
    ],
  },
  {
    type: 'filter',
    label: 'Filter',
    description: 'Tiefpass macht dumpfer, Hochpass dünner',
    params: [
      {
        key: 'mode',
        label: 'Art',
        min: 0,
        max: 1,
        step: 1,
        default: 0,
        choices: [
          { value: 0, label: 'Tiefpass' },
          { value: 1, label: 'Hochpass' },
        ],
      },
      { key: 'frequency', label: 'Frequenz', min: 40, max: 18000, step: 1, default: 1200, unit: 'Hz', log: true },
      { key: 'resonance', label: 'Resonanz', min: 0.1, max: 15, step: 0.1, default: 1 },
    ],
  },
  {
    type: 'drive',
    label: 'Verzerrung',
    description: 'Wärmer bis rau – macht Klänge durchsetzungsfähiger',
    params: [
      { key: 'amount', label: 'Stärke', min: 0, max: 1, step: 0.01, default: 0.3, unit: '%' },
      { key: 'mix', label: 'Anteil', min: 0, max: 1, step: 0.01, default: 1, unit: '%' },
    ],
  },
];

export function effectDef(type: string): EffectDef | undefined {
  return EFFECTS.find((e) => e.type === type);
}

export function defaultParams(type: EffectType): Record<string, number> {
  return Object.fromEntries(effectDef(type)!.params.map((p) => [p.key, p.default]));
}

/** Wert auf den erlaubten Bereich begrenzen (Auswahl: nächster erlaubter Wert). */
export function clampParam(def: ParamDef, value: number): number {
  if (def.choices) {
    return def.choices.reduce((best, c) => (Math.abs(c.value - value) < Math.abs(best - value) ? c.value : best), def.choices[0].value);
  }
  return Math.min(def.max, Math.max(def.min, value));
}

/** Anzeige eines Parameterwerts für Menschen. */
export function formatParam(def: ParamDef, value: number): string {
  if (def.choices) return def.choices.find((c) => c.value === value)?.label ?? String(value);
  switch (def.unit) {
    case '%':
      return `${Math.round(value * 100)} %`;
    case 'Hz':
      return value >= 1000 ? `${(value / 1000).toFixed(1).replace('.', ',')} kHz` : `${Math.round(value)} Hz`;
    case 's':
      return value < 1 ? `${Math.round(value * 1000)} ms` : `${value.toFixed(1).replace('.', ',')} s`;
    default:
      return value.toFixed(1).replace('.', ',');
  }
}
