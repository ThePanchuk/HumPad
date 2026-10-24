import * as Tone from 'tone';

// Instrument-Presets. Jedes Preset baut seine Klangerzeugung rein synthetisch
// aus Tone.js-Bausteinen. Etappe 2 ergänzt die Kategorien 8-Bit, Elektro, Klassik.

export interface Voice {
  readonly output: Tone.ToneAudioNode;
  play(pitch: number, durationSec: number, time: number, velocity: number): void;
  releaseAll(time?: number): void;
  dispose(): void;
}

export type InstrumentCategory = 'test' | 'chip' | 'electro' | 'classic';

export interface InstrumentPreset {
  id: string;
  name: string;
  category: InstrumentCategory;
  create(): Voice;
}

function polyVoice(synth: Tone.PolySynth, chain: Tone.ToneAudioNode[] = []): Voice {
  const output = new Tone.Gain(1);
  if (chain.length) synth.chain(...chain, output);
  else synth.connect(output);
  return {
    output,
    play(pitch, durationSec, time, velocity) {
      synth.triggerAttackRelease(Tone.Frequency(pitch, 'midi').toFrequency(), durationSec, time, velocity);
    },
    releaseAll(time) {
      synth.releaseAll(time);
    },
    dispose() {
      synth.dispose();
      chain.forEach((n) => n.dispose());
      output.dispose();
    },
  };
}

export const PRESETS: InstrumentPreset[] = [
  {
    id: 'basic-synth',
    name: 'Test-Synth',
    category: 'test',
    create: () =>
      polyVoice(
        new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'fattriangle', count: 2, spread: 12 },
          envelope: { attack: 0.005, decay: 0.25, sustain: 0.45, release: 0.35 },
          volume: -10,
        }),
        [new Tone.Filter({ frequency: 4200, type: 'lowpass', rolloff: -12 })],
      ),
  },
];

export function getPreset(id: string): InstrumentPreset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
