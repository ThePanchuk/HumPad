import * as Tone from 'tone';
import { lfsrNoiseVoice, synthVoice } from './voices';
import type { InstrumentPreset } from './registry';

// Alle Klangfarben – rein synthetisch aus Tone.js-Bausteinen, keine Samples.

const ARP = [[60], [64], [67], [72]];
const BASS = [[36], [43], [48], [43]];
const CHORD = [[60, 64, 67], [65, 69, 72]];

function pulse(width: number) {
  return () =>
    synthVoice(
      new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'pulse', width },
        envelope: { attack: 0.001, decay: 0.08, sustain: 0.65, release: 0.04 },
        volume: -15,
      }),
    );
}

export const CHIP: InstrumentPreset[] = [
  {
    id: 'chip-pulse-12',
    name: 'Puls 12,5 %',
    category: 'chip',
    description: 'Dünn und näselnd – klassische Konsolen-Melodie',
    previewNotes: ARP,
    create: pulse(0.75),
  },
  {
    id: 'chip-pulse-25',
    name: 'Puls 25 %',
    category: 'chip',
    description: 'Der typische Gameboy-Lead, hell und rund',
    previewNotes: ARP,
    create: pulse(0.5),
  },
  {
    id: 'chip-square',
    name: 'Rechteck 50 %',
    category: 'chip',
    description: 'Hohl und kräftig – Bässe und Begleitung',
    previewNotes: ARP,
    create: pulse(0),
  },
  {
    id: 'chip-triangle',
    name: 'Dreieck',
    category: 'chip',
    description: 'Weich und stufig – der NES-Bass',
    previewNotes: BASS.map(([p]) => [p + 12]),
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.002, decay: 0.05, sustain: 0.9, release: 0.03 },
          volume: -13,
        }),
        [new Tone.BitCrusher(5)],
      ),
  },
  {
    id: 'chip-noise',
    name: 'Rauschen',
    category: 'chip',
    description: 'Zischen und Rumpeln – Effekte, Wind, einfache Drums',
    previewNotes: [[48], [60], [72], [84]],
    create: () => {
      const v = lfsrNoiseVoice({ attack: 0.001, decay: 0.12, sustain: 0.35, release: 0.08 });
      (v.output as Tone.Gain).gain.value = 0.35;
      return v;
    },
  },
];

export const ELECTRO: InstrumentPreset[] = [
  {
    id: 'basic-synth',
    name: 'Einfacher Synth',
    category: 'electro',
    description: 'Neutral und freundlich – gut zum Ausprobieren',
    previewNotes: ARP,
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'fattriangle', count: 2, spread: 12 },
          envelope: { attack: 0.005, decay: 0.25, sustain: 0.45, release: 0.35 },
          volume: -5,
        }),
        [new Tone.Filter({ frequency: 4200, type: 'lowpass', rolloff: -12 })],
      ),
  },
  {
    id: 'electro-saw-lead',
    name: 'Saw-Lead',
    category: 'electro',
    description: 'Breit und durchsetzungsstark – für Hauptmelodien',
    previewNotes: ARP,
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.MonoSynth, {
          oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
          filter: { type: 'lowpass', Q: 2, rolloff: -24 },
          envelope: { attack: 0.004, decay: 0.2, sustain: 0.75, release: 0.25 },
          filterEnvelope: { attack: 0.002, decay: 0.35, sustain: 0.45, release: 0.3, baseFrequency: 600, octaves: 3.2 },
          volume: -9,
        }),
      ),
  },
  {
    id: 'electro-fm',
    name: 'FM-Keys',
    category: 'electro',
    description: 'Glasig wie ein E-Piano der 80er',
    previewNotes: ARP,
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 3.01,
          modulationIndex: 12,
          oscillator: { type: 'sine' },
          modulation: { type: 'sine' },
          envelope: { attack: 0.002, decay: 1.4, sustain: 0.15, release: 0.9 },
          modulationEnvelope: { attack: 0.002, decay: 0.45, sustain: 0.08, release: 0.5 },
          volume: -4,
        }),
      ),
  },
  {
    id: 'electro-sub-bass',
    name: 'Sub-Bass',
    category: 'electro',
    description: 'Tief und rund, gleitet zwischen den Tönen (einstimmig)',
    previewNotes: BASS,
    create: () =>
      synthVoice(
        new Tone.MonoSynth({
          oscillator: { type: 'custom', partials: [1, 0.4, 0.12] },
          portamento: 0.03,
          filter: { type: 'lowpass', Q: 0.5, rolloff: -24 },
          envelope: { attack: 0.004, decay: 0.2, sustain: 0.9, release: 0.12 },
          filterEnvelope: { attack: 0.001, decay: 0.2, sustain: 1, release: 0.2, baseFrequency: 260, octaves: 1.2 },
          volume: -12,
        }),
      ),
  },
  {
    id: 'electro-pad',
    name: 'Pad',
    category: 'electro',
    description: 'Weiche Klangfläche, schwillt langsam an – für Akkorde',
    previewNotes: CHORD,
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'fatsawtooth', count: 3, spread: 38 },
          envelope: { attack: 0.55, decay: 0.5, sustain: 0.8, release: 1.6 },
          volume: -14,
        }),
        [
          new Tone.Filter({ frequency: 1500, type: 'lowpass', rolloff: -24 }),
          new Tone.Chorus({ frequency: 0.6, delayTime: 4, depth: 0.6, wet: 0.6 }).start(),
        ],
      ),
  },
];

export const CLASSIC: InstrumentPreset[] = [
  {
    id: 'classic-piano',
    name: 'Klavier (synth.)',
    category: 'classic',
    description: 'Heller Anschlag, klingt von selbst aus',
    previewNotes: ARP,
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 1,
          modulationIndex: 2.2,
          oscillator: { type: 'custom', partials: [1, 0.35, 0.15, 0.06] },
          modulation: { type: 'triangle' },
          envelope: { attack: 0.002, decay: 2.4, sustain: 0.04, release: 0.5 },
          modulationEnvelope: { attack: 0.002, decay: 0.7, sustain: 0, release: 0.3 },
          volume: -3,
        }),
        [new Tone.Filter({ frequency: 5200, type: 'lowpass', rolloff: -12 })],
      ),
  },
  {
    id: 'classic-strings',
    name: 'Streicher',
    category: 'classic',
    description: 'Ensemble mit sanftem Einsatz und Vibrato',
    previewNotes: CHORD,
    create: () =>
      synthVoice(
        new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'fatsawtooth', count: 4, spread: 16 },
          envelope: { attack: 0.32, decay: 0.3, sustain: 0.85, release: 0.8 },
          volume: -16,
        }),
        [
          new Tone.Filter({ frequency: 160, type: 'highpass' }),
          new Tone.Filter({ frequency: 2400, type: 'lowpass', rolloff: -24 }),
          new Tone.Vibrato({ frequency: 5.2, depth: 0.06 }),
          new Tone.Chorus({ frequency: 1.2, delayTime: 3, depth: 0.4, wet: 0.4 }).start(),
        ],
      ),
  },
  {
    id: 'classic-flute',
    name: 'Flöte',
    category: 'classic',
    description: 'Luftig und rein, mit Atemgeräusch',
    previewNotes: [[72], [74], [76], [79]],
    create: () => {
      const breathFilter = new Tone.Filter({ frequency: 2200, type: 'bandpass', Q: 0.8 });
      const breath = new Tone.NoiseSynth({
        noise: { type: 'pink' },
        envelope: { attack: 0.04, decay: 0.12, sustain: 0.18, release: 0.15 },
        volume: -34,
      });
      const tone = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'custom', partials: [1, 0.18, 0.06, 0.02] },
        envelope: { attack: 0.07, decay: 0.1, sustain: 0.9, release: 0.18 },
        volume: -14,
      });
      const vibrato = new Tone.Vibrato({ frequency: 4.8, depth: 0.05 });
      const voice = synthVoice(tone, [vibrato], {
        onPlay: (dur, time, vel) => breath.triggerAttackRelease(dur, time, vel),
        dispose: () => {
          breath.dispose();
          breathFilter.dispose();
        },
      });
      breath.chain(breathFilter, voice.output);
      return voice;
    },
  },
];
