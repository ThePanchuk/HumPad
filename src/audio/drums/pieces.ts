import * as Tone from 'tone';
import { strictStart } from '../instruments/voices';

// Synthetische Drum-Bausteine. Ein Kit beschreibt jede Stimme als Datenobjekt (PieceSpec);
// buildPiece() macht daraus Tone.js-Knoten. Keine Samples.

type FilterSpec = { type: BiquadFilterType; freq: number; Q?: number };
type Osc = 'sine' | 'square' | 'triangle';
type NoiseColor = 'white' | 'pink' | 'brown';

export type PieceSpec =
  // Kick, Toms, Rimshot, Woodblock: Membran mit Tonhöhen-Sweep, optional mit Klick
  | {
      type: 'membrane';
      freq: number;
      pitchDecay: number;
      octaves: number;
      decay: number;
      osc?: Osc;
      volume: number;
      click?: { decay: number; filter: FilterSpec; volume: number };
    }
  // Snare: Membranton + gefiltertes Rauschen
  | {
      type: 'snare';
      toneFreq: number;
      toneDecay: number;
      toneVolume: number;
      osc?: Osc;
      noiseDecay: number;
      noise?: NoiseColor;
      filter: FilterSpec;
      volume: number;
    }
  // Clap: mehrere kurze Rauschstöße + Nachhall
  | { type: 'clap'; filter: FilterSpec; bursts: number; spacing: number; tail: number; volume: number }
  // Hi-Hats, Becken: metallische FM-Klänge
  | {
      type: 'metal';
      freq: number;
      harmonicity: number;
      modulationIndex: number;
      resonance: number;
      octaves: number;
      decay: number;
      volume: number;
    }
  // Rauschen mit Filter: Hats, Becken, Shaker
  | { type: 'noise'; filter: FilterSpec; decay: number; attack?: number; noise?: NoiseColor; volume: number }
  // Cowbell, Blips: feste Töne durch ein Bandpass
  | { type: 'bell'; freqs: number[]; decay: number; osc: Osc; filter: FilterSpec; volume: number };

export interface Piece {
  readonly output: Tone.ToneAudioNode;
  trigger(time: number, velocity: number): void;
  /** Abwürgen (offene Hi-Hat wird von der geschlossenen gestoppt). */
  choke(time: number): void;
  dispose(): void;
}

function filter(f: FilterSpec): Tone.Filter {
  return new Tone.Filter({ type: f.type, frequency: f.freq, Q: f.Q ?? 1 });
}

const env = (decay: number, attack = 0.001) => ({ attack, decay, sustain: 0, release: 0.02 });

export function buildPiece(spec: PieceSpec): Piece {
  const output = new Tone.Gain(Tone.dbToGain(spec.volume));
  const nodes: { dispose(): unknown }[] = [];
  const keep = <T extends { dispose(): unknown }>(n: T) => (nodes.push(n), n);
  let trigger: Piece['trigger'];
  let choke: Piece['choke'] = () => {};

  switch (spec.type) {
    case 'membrane': {
      const m = keep(
        new Tone.MembraneSynth({
          pitchDecay: spec.pitchDecay,
          octaves: spec.octaves,
          oscillator: { type: spec.osc ?? 'sine' },
          envelope: env(spec.decay),
        }).connect(output),
      );
      let click: Tone.NoiseSynth | null = null;
      if (spec.click) {
        const f = keep(filter(spec.click.filter)).connect(output);
        click = keep(
          new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: env(spec.click.decay), volume: spec.click.volume }),
        ).connect(f);
      }
      trigger = (t, v) => {
        m.triggerAttackRelease(spec.freq, spec.decay, t, v);
        click?.triggerAttackRelease(spec.click!.decay, t, v);
      };
      break;
    }
    case 'snare': {
      const tone = keep(
        new Tone.MembraneSynth({
          pitchDecay: 0.02,
          octaves: 1.5,
          oscillator: { type: spec.osc ?? 'triangle' },
          envelope: env(spec.toneDecay),
          volume: spec.toneVolume,
        }).connect(output),
      );
      const f = keep(filter(spec.filter)).connect(output);
      const noise = keep(new Tone.NoiseSynth({ noise: { type: spec.noise ?? 'white' }, envelope: env(spec.noiseDecay) })).connect(f);
      trigger = (t, v) => {
        tone.triggerAttackRelease(spec.toneFreq, spec.toneDecay, t, v);
        noise.triggerAttackRelease(spec.noiseDecay, t, v);
      };
      break;
    }
    case 'clap': {
      const f = keep(filter(spec.filter)).connect(output);
      const burst = keep(new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: env(0.012) })).connect(f);
      const tail = keep(new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: env(spec.tail) })).connect(f);
      trigger = (t, v) => {
        for (let i = 0; i < spec.bursts - 1; i++) burst.triggerAttackRelease(0.012, t + i * spec.spacing, v * 0.9);
        tail.triggerAttackRelease(spec.tail, t + (spec.bursts - 1) * spec.spacing, v);
      };
      break;
    }
    case 'metal': {
      const m = keep(
        new Tone.MetalSynth({
          harmonicity: spec.harmonicity,
          modulationIndex: spec.modulationIndex,
          resonance: spec.resonance,
          octaves: spec.octaves,
          envelope: { attack: 0.001, decay: spec.decay, release: 0.02 },
        }).connect(output),
      );
      trigger = (t, v) => m.triggerAttackRelease(spec.freq, spec.decay, t, v);
      choke = (t) => m.triggerRelease(t);
      break;
    }
    case 'noise': {
      const f = keep(filter(spec.filter)).connect(output);
      const n = keep(
        new Tone.NoiseSynth({ noise: { type: spec.noise ?? 'white' }, envelope: env(spec.decay, spec.attack) }),
      ).connect(f);
      trigger = (t, v) => n.triggerAttackRelease(spec.decay, t, v);
      choke = (t) => n.triggerRelease(t);
      break;
    }
    case 'bell': {
      const f = keep(filter(spec.filter)).connect(output);
      const synths = spec.freqs.map(() =>
        keep(new Tone.Synth({ oscillator: { type: spec.osc }, envelope: env(spec.decay) }).connect(f)),
      );
      trigger = (t, v) => synths.forEach((s, i) => s.triggerAttackRelease(spec.freqs[i], spec.decay, t, v));
      break;
    }
  }

  const next = strictStart(); // Tone-Synths brauchen streng steigende Startzeiten (doppelte Treffer)
  const raw = trigger;
  return {
    output,
    trigger: (t, v) => raw(next(t), v),
    choke,
    dispose() {
      nodes.forEach((n) => n.dispose());
      output.dispose();
    },
  };
}
