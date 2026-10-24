// Drum-Stimmen. Drum-Clips sind normale Clips; die Tonhöhe einer Note wählt die
// Stimme (General-MIDI-Nummern, damit der MIDI-Export auf Kanal 10 direkt passt).

export type DrumVoiceId = 'kick' | 'snare' | 'clap' | 'chh' | 'ohh' | 'tomH' | 'tomM' | 'tomL' | 'crash' | 'ride' | 'perc';

export interface DrumVoice {
  id: DrumVoiceId;
  pitch: number;
  label: string;
}

/** Reihenfolge = Zeilen im Step-Sequencer (oben nach unten). */
export const DRUM_VOICES: DrumVoice[] = [
  { id: 'kick', pitch: 36, label: 'Kick' },
  { id: 'snare', pitch: 38, label: 'Snare' },
  { id: 'clap', pitch: 39, label: 'Clap' },
  { id: 'chh', pitch: 42, label: 'Hi-Hat zu' },
  { id: 'ohh', pitch: 46, label: 'Hi-Hat offen' },
  { id: 'tomH', pitch: 50, label: 'Tom hoch' },
  { id: 'tomM', pitch: 47, label: 'Tom mittel' },
  { id: 'tomL', pitch: 45, label: 'Tom tief' },
  { id: 'crash', pitch: 49, label: 'Crash' },
  { id: 'ride', pitch: 51, label: 'Ride' },
  { id: 'perc', pitch: 56, label: 'Percussion' },
];

const BY_PITCH = new Map(DRUM_VOICES.map((v) => [v.pitch, v]));
const BY_ID = new Map(DRUM_VOICES.map((v) => [v.id, v]));

export function drumVoiceForPitch(pitch: number): DrumVoice | undefined {
  return BY_PITCH.get(pitch);
}

export function drumPitch(id: DrumVoiceId): number {
  return BY_ID.get(id)!.pitch;
}
