// Zentrales Datenmodell. Reines TypeScript – kein React, kein Tone.js.
// Alle Zeitangaben in Ticks (siehe time.ts, PPQ = 480).

export type Tick = number;
export type TrackId = string;
export type ClipId = string;
export type NoteId = string;
export type PlacementId = string;

export type ScaleId =
  | 'major'
  | 'minor'
  | 'harmonicMinor'
  | 'dorian'
  | 'mixolydian'
  | 'pentatonicMajor'
  | 'pentatonicMinor'
  | 'blues'
  | 'chromatic';

export interface Key {
  root: number; // 0 = C … 11 = H
  scale: ScaleId;
}

export interface Note {
  id: NoteId;
  pitch: number; // MIDI 0–127
  start: Tick; // relativ zum Clip-Anfang
  duration: Tick;
  velocity: number; // 0–1
}

export interface PitchPoint {
  tick: number;
  midi: number | null;
  clarity: number;
}

export interface Clip {
  id: ClipId;
  name: string;
  color: string;
  trackId: TrackId; // Heimat-Spur, bestimmt den Klang
  kind: 'notes' | 'drums';
  length: Tick; // immer ganze Takte
  notes: Note[];
  swing?: number; // 0–1, nur Drums
  pitchCurve?: PitchPoint[]; // aus der Summ-Erkennung
}

export interface InstrumentRef {
  presetId: string;
  params?: Record<string, number>;
}

export interface EffectInstance {
  id: string;
  type: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface AutomationPoint {
  tick: Tick;
  gain: number; // 0–1
}

export interface Track {
  id: TrackId;
  name: string;
  color: string;
  kind: 'instrument' | 'drums';
  instrument: InstrumentRef;
  effects: EffectInstance[];
  volumeDb: number;
  pan: number; // -1 … 1
  mute: boolean;
  solo: boolean;
  automation: { volume: AutomationPoint[] };
}

export interface Placement {
  id: PlacementId;
  clipId: ClipId;
  start: Tick; // absolute Position auf der Zeitleiste
  offset: Tick; // Einstiegspunkt im Clip
  length: Tick; // darf länger als der Clip sein → Wiederholung
}

export type TimeSignature = [number, number];

/** Startmodus eines Pads: „Von vorn“ oder „Synchron“ (als liefe der Clip seit Takt 1). */
export type PadMode = 'start' | 'sync';

export interface PadSlot {
  clipId: ClipId;
  mode: PadMode;
}

export interface Project {
  version: 1;
  name: string;
  bpm: number;
  timeSig: TimeSignature;
  key: Key;
  tracks: Track[];
  clips: Record<ClipId, Clip>;
  arrangement: Placement[];
  /** Gespeicherte Reihenfolge und Startmodi der Pads; fehlende Clips werden angehängt (siehe ops/pads.ts). */
  pads: PadSlot[];
  loop: { enabled: boolean; start: Tick; end: Tick };
  master: { volumeDb: number };
}
