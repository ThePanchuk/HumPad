import * as Tone from 'tone';
import type { EffectType } from '../../model/effects';

// Klangbausteine zu den Effekt-Beschreibungen in model/effects.ts.
// Jeder Baustein hat einen Ein- und Ausgang und übernimmt Parameter live.

export interface EffectNode {
  readonly input: Tone.ToneAudioNode;
  readonly output: Tone.ToneAudioNode;
  update(params: Record<string, number>, bpm: number): void;
  dispose(): void;
  /** Erfüllt, sobald der Effekt klingt (Hall berechnet seine Impulsantwort asynchron). */
  ready?: Promise<unknown>;
}

type Builder = (params: Record<string, number>, bpm: number) => EffectNode;

/** Ein einzelner Tone-Effekt ist zugleich Ein- und Ausgang. */
function single<T extends Tone.ToneAudioNode>(node: T, update: (n: T, p: Record<string, number>, bpm: number) => void): EffectNode {
  return {
    input: node,
    output: node,
    update: (p, bpm) => update(node, p, bpm),
    dispose: () => node.dispose(),
  };
}

const BUILDERS: Record<EffectType, Builder> = {
  reverb: (p) => {
    // Die Impulsantwort wird synthetisch erzeugt (keine Samples).
    const node = new Tone.Reverb({ decay: p.decay, preDelay: p.preDelay, wet: p.mix });
    let decay = p.decay;
    let preDelay = p.preDelay;
    const fx = single(node, (n, q) => {
      if (q.decay !== decay || q.preDelay !== preDelay) {
        decay = q.decay;
        preDelay = q.preDelay;
        n.decay = q.decay;
        n.preDelay = q.preDelay;
        void n.generate();
      }
      n.wet.value = q.mix;
    });
    return { ...fx, ready: node.ready };
  },
  delay: (p, bpm) =>
    single(new Tone.FeedbackDelay({ delayTime: (60 / bpm) * p.beats, feedback: p.feedback, wet: p.mix, maxDelay: 4 }), (n, q, b) => {
      n.delayTime.rampTo((60 / b) * q.beats, 0.05);
      n.feedback.value = q.feedback;
      n.wet.value = q.mix;
    }),
  filter: (p) =>
    single(
      new Tone.Filter({ type: p.mode === 1 ? 'highpass' : 'lowpass', frequency: p.frequency, Q: p.resonance, rolloff: -24 }),
      (n, q) => {
        n.type = q.mode === 1 ? 'highpass' : 'lowpass';
        n.frequency.rampTo(q.frequency, 0.03);
        n.Q.value = q.resonance;
      },
    ),
  drive: (p) =>
    single(new Tone.Distortion({ distortion: p.amount, oversample: '2x', wet: p.mix }), (n, q) => {
      n.distortion = q.amount;
      n.wet.value = q.mix;
    }),
};

export function createEffect(type: string, params: Record<string, number>, bpm: number): EffectNode | null {
  const build = BUILDERS[type as EffectType];
  return build ? build(params, bpm) : null;
}
