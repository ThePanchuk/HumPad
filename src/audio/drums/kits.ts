import * as Tone from 'tone';
import { DRUM_VOICES, drumVoiceForPitch, type DrumVoiceId } from '../../model/drums';
import type { Voice } from '../instruments/voices';
import { buildPiece, type Piece, type PieceSpec } from './pieces';

// Fünf synthetische Drum-Kits. Jedes Kit beschreibt alle Stimmen als Daten;
// drumKitVoice() baut daraus eine Voice, die die Engine wie ein Instrument behandelt.

export interface KitSpec {
  id: string;
  name: string;
  description: string;
  pieces: Record<DrumVoiceId, PieceSpec>;
  /** Klangfärbung des ganzen Kits. */
  color?: { crushBits?: number; lowpass?: number; drive?: number };
  gainDb: number;
}

const hp = (freq: number, Q = 0.7) => ({ type: 'highpass' as const, freq, Q });
const bp = (freq: number, Q = 1) => ({ type: 'bandpass' as const, freq, Q });
const lp = (freq: number, Q = 0.7) => ({ type: 'lowpass' as const, freq, Q });

export const KITS: KitSpec[] = [
  {
    id: 'kit-808',
    name: '808',
    description: 'Dröhnender Bass-Kick, zischelnde Hats – Hip-Hop und Trap',
    gainDb: -5,
    pieces: {
      kick: { type: 'membrane', freq: 45, pitchDecay: 0.08, octaves: 5, decay: 0.9, volume: -2 },
      snare: { type: 'snare', toneFreq: 190, toneDecay: 0.12, toneVolume: -4, noiseDecay: 0.18, filter: hp(1800), volume: -6 },
      clap: { type: 'clap', filter: bp(1100, 1.2), bursts: 3, spacing: 0.011, tail: 0.22, volume: 4 },
      chh: { type: 'metal', freq: 320, harmonicity: 5.1, modulationIndex: 32, resonance: 7000, octaves: 1.2, decay: 0.045, volume: -16 },
      ohh: { type: 'metal', freq: 320, harmonicity: 5.1, modulationIndex: 32, resonance: 7000, octaves: 1.2, decay: 0.35, volume: -16 },
      tomH: { type: 'membrane', freq: 140, pitchDecay: 0.05, octaves: 2, decay: 0.5, volume: -6 },
      tomM: { type: 'membrane', freq: 100, pitchDecay: 0.05, octaves: 2, decay: 0.55, volume: -5 },
      tomL: { type: 'membrane', freq: 70, pitchDecay: 0.05, octaves: 2, decay: 0.6, volume: -4 },
      crash: { type: 'metal', freq: 300, harmonicity: 5.1, modulationIndex: 40, resonance: 5000, octaves: 2, decay: 1.4, volume: -18 },
      ride: { type: 'metal', freq: 420, harmonicity: 3.1, modulationIndex: 16, resonance: 6500, octaves: 1, decay: 0.9, volume: -20 },
      perc: { type: 'bell', freqs: [540, 800], decay: 0.25, osc: 'square', filter: bp(900, 2), volume: -12 },
    },
  },
  {
    id: 'kit-909',
    name: '909',
    description: 'Knackiger Kick mit Klick, helle Becken – House und Techno',
    gainDb: -4,
    pieces: {
      kick: {
        type: 'membrane',
        freq: 55,
        pitchDecay: 0.035,
        octaves: 4.5,
        decay: 0.42,
        volume: -2,
        click: { decay: 0.012, filter: hp(2500), volume: -14 },
      },
      snare: { type: 'snare', toneFreq: 210, toneDecay: 0.08, toneVolume: -6, noiseDecay: 0.2, filter: hp(1200), volume: -5 },
      clap: { type: 'clap', filter: bp(1300, 1.1), bursts: 4, spacing: 0.009, tail: 0.18, volume: 4 },
      chh: { type: 'metal', freq: 380, harmonicity: 5.5, modulationIndex: 30, resonance: 9000, octaves: 1.3, decay: 0.05, volume: -13 },
      ohh: { type: 'metal', freq: 380, harmonicity: 5.5, modulationIndex: 30, resonance: 9000, octaves: 1.3, decay: 0.4, volume: -15 },
      tomH: { type: 'membrane', freq: 170, pitchDecay: 0.03, octaves: 1.6, decay: 0.32, volume: -6 },
      tomM: { type: 'membrane', freq: 125, pitchDecay: 0.03, octaves: 1.6, decay: 0.35, volume: -5 },
      tomL: { type: 'membrane', freq: 90, pitchDecay: 0.03, octaves: 1.6, decay: 0.4, volume: -4 },
      crash: { type: 'noise', filter: hp(5000), decay: 1.6, volume: -12 },
      ride: { type: 'metal', freq: 480, harmonicity: 2.8, modulationIndex: 14, resonance: 7500, octaves: 0.9, decay: 1.0, volume: -20 },
      perc: { type: 'membrane', freq: 600, pitchDecay: 0.005, octaves: 0.5, decay: 0.06, osc: 'triangle', volume: -8 },
    },
  },
  {
    id: 'kit-acoustic',
    name: 'Akustisch',
    description: 'Natürlicher, trockener Schlagzeugklang – Pop, Rock, Jazz',
    gainDb: -2,
    pieces: {
      kick: {
        type: 'membrane',
        freq: 60,
        pitchDecay: 0.02,
        octaves: 3,
        decay: 0.3,
        volume: -2,
        click: { decay: 0.02, filter: lp(3000), volume: -12 },
      },
      snare: {
        type: 'snare',
        toneFreq: 180,
        toneDecay: 0.1,
        toneVolume: -5,
        noiseDecay: 0.25,
        filter: bp(3500, 0.7),
        volume: -4,
      },
      clap: { type: 'clap', filter: bp(1500, 0.9), bursts: 3, spacing: 0.013, tail: 0.15, volume: -1 },
      chh: { type: 'noise', filter: hp(7000), decay: 0.06, volume: -10 },
      ohh: { type: 'noise', filter: hp(6000), decay: 0.5, volume: -13 },
      tomH: { type: 'membrane', freq: 175, pitchDecay: 0.05, octaves: 1.2, decay: 0.5, volume: -6 },
      tomM: { type: 'membrane', freq: 130, pitchDecay: 0.05, octaves: 1.2, decay: 0.55, volume: -5 },
      tomL: { type: 'membrane', freq: 95, pitchDecay: 0.05, octaves: 1.2, decay: 0.6, volume: -4 },
      crash: { type: 'noise', filter: bp(6000, 0.4), decay: 2.0, attack: 0.002, volume: -10 },
      ride: { type: 'metal', freq: 520, harmonicity: 2.4, modulationIndex: 10, resonance: 5000, octaves: 0.8, decay: 1.2, volume: -24 },
      perc: { type: 'membrane', freq: 800, pitchDecay: 0.01, octaves: 0.3, decay: 0.08, osc: 'triangle', volume: -8 },
    },
  },
  {
    id: 'kit-8bit',
    name: '8-Bit',
    description: 'Rauschen und Rechteck wie auf alten Konsolen',
    gainDb: 4,
    color: { crushBits: 4 },
    pieces: {
      kick: { type: 'membrane', freq: 50, pitchDecay: 0.06, octaves: 4, decay: 0.2, osc: 'square', volume: -10 },
      snare: {
        type: 'snare',
        toneFreq: 220,
        toneDecay: 0.05,
        toneVolume: -10,
        osc: 'square',
        noiseDecay: 0.15,
        filter: hp(1000),
        volume: -12,
      },
      clap: { type: 'noise', filter: bp(1500), decay: 0.12, volume: -8 },
      chh: { type: 'noise', filter: hp(9000), decay: 0.03, volume: -10 },
      ohh: { type: 'noise', filter: hp(7000), decay: 0.25, volume: -12 },
      tomH: { type: 'membrane', freq: 200, pitchDecay: 0.08, octaves: 2, decay: 0.2, osc: 'square', volume: -11 },
      tomM: { type: 'membrane', freq: 150, pitchDecay: 0.08, octaves: 2, decay: 0.2, osc: 'square', volume: -10 },
      tomL: { type: 'membrane', freq: 110, pitchDecay: 0.08, octaves: 2, decay: 0.22, osc: 'square', volume: -10 },
      crash: { type: 'noise', filter: hp(3000), decay: 0.9, volume: -17 },
      ride: { type: 'bell', freqs: [880, 1320], decay: 0.3, osc: 'square', filter: bp(2000, 1), volume: -18 },
      perc: { type: 'bell', freqs: [660], decay: 0.08, osc: 'square', filter: bp(1500, 1), volume: -14 },
    },
  },
  {
    id: 'kit-lofi',
    name: 'Lo-Fi',
    description: 'Warm, dumpf und leicht verzerrt – entspannte Beats',
    gainDb: -2,
    color: { crushBits: 8, lowpass: 6500, drive: 0.25 },
    pieces: {
      kick: { type: 'membrane', freq: 52, pitchDecay: 0.05, octaves: 3.5, decay: 0.5, volume: -2 },
      snare: {
        type: 'snare',
        toneFreq: 200,
        toneDecay: 0.09,
        toneVolume: -6,
        noiseDecay: 0.22,
        noise: 'pink',
        filter: bp(2500, 0.6),
        volume: -2,
      },
      clap: { type: 'clap', filter: bp(1000, 1), bursts: 3, spacing: 0.012, tail: 0.25, volume: -4 },
      chh: { type: 'noise', filter: hp(6000), decay: 0.05, noise: 'pink', volume: 6 },
      ohh: { type: 'noise', filter: hp(5000), decay: 0.3, noise: 'pink', volume: 2 },
      tomH: { type: 'membrane', freq: 150, pitchDecay: 0.04, octaves: 1.4, decay: 0.4, volume: -6 },
      tomM: { type: 'membrane', freq: 110, pitchDecay: 0.04, octaves: 1.4, decay: 0.42, volume: -5 },
      tomL: { type: 'membrane', freq: 80, pitchDecay: 0.04, octaves: 1.4, decay: 0.45, volume: -4 },
      crash: { type: 'noise', filter: hp(4000), decay: 1.2, noise: 'pink', volume: 0 },
      ride: { type: 'metal', freq: 400, harmonicity: 3, modulationIndex: 12, resonance: 4000, octaves: 1, decay: 0.8, volume: -20 },
      perc: { type: 'noise', filter: bp(6000, 1.5), decay: 0.06, attack: 0.015, volume: -2 },
    },
  },
];

export function drumKitVoice(kit: KitSpec): Voice {
  const output = new Tone.Gain(Tone.dbToGain(kit.gainDb));
  const color: Tone.ToneAudioNode[] = [];
  if (kit.color?.drive) color.push(new Tone.Distortion(kit.color.drive));
  if (kit.color?.crushBits) color.push(new Tone.BitCrusher(kit.color.crushBits));
  if (kit.color?.lowpass) color.push(new Tone.Filter({ type: 'lowpass', frequency: kit.color.lowpass }));
  const bus = new Tone.Gain(1);
  bus.chain(...color, output);

  const pieces = new Map<DrumVoiceId, Piece>();
  for (const v of DRUM_VOICES) {
    const piece = buildPiece(kit.pieces[v.id]);
    piece.output.connect(bus);
    pieces.set(v.id, piece);
  }

  return {
    output,
    play(pitch, _durationSec, time, velocity) {
      const voice = drumVoiceForPitch(pitch);
      if (!voice) return;
      if (voice.id === 'chh') pieces.get('ohh')!.choke(time);
      pieces.get(voice.id)!.trigger(time, velocity);
    },
    releaseAll(time) {
      const t = time ?? Tone.now();
      pieces.forEach((p) => p.choke(t));
    },
    dispose() {
      pieces.forEach((p) => p.dispose());
      color.forEach((n) => n.dispose());
      bus.dispose();
      output.dispose();
    },
  };
}
