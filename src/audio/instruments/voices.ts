import * as Tone from 'tone';

// Bausteine für Presets: gemeinsame Hülle (Voice) um Tone-Synths und eigene Stimmen.

export interface Voice {
  readonly output: Tone.ToneAudioNode;
  play(pitch: number, durationSec: number, time: number, velocity: number): void;
  releaseAll(time?: number): void;
  dispose(): void;
}

export const midiToFreq = (pitch: number) => Tone.Frequency(pitch, 'midi').toFrequency();

type Triggerable = {
  triggerAttackRelease(note: number, duration: number, time?: number, velocity?: number): unknown;
  connect(node: Tone.InputNode): unknown;
  dispose(): unknown;
};

/** Hängt eine Effektkette hinter die Klangquelle und liefert einen gemeinsamen Ausgang. */
function chainTo(source: { connect(node: Tone.InputNode): unknown }, chain: Tone.ToneAudioNode[], output: Tone.Gain) {
  let prev: { connect(node: Tone.InputNode): unknown } = source;
  for (const node of chain) {
    prev.connect(node);
    prev = node;
  }
  prev.connect(output);
}

/**
 * Tone-Synths verlangen streng steigende Startzeiten; ein Akkord auf einer einstimmigen Spur oder zwei
 * Vorhör-Töne im selben Moment würfen sonst einen Fehler (und brächen die Wiedergabe ab).
 * Liefert die nächste zulässige Startzeit.
 */
export function strictStart(): (time: number) => number {
  let last = -Infinity;
  return (time) => (last = Math.max(time, last + 0.001));
}

/** Hülle um einen einstimmigen Tone-Synth (z. B. MonoSynth-Bass mit Glide); polyfone Klänge: native.ts. */
export function synthVoice(
  synth: Triggerable,
  chain: Tone.ToneAudioNode[] = [],
  extra: { onPlay?: (durationSec: number, time: number, velocity: number) => void; dispose?: () => void } = {},
): Voice {
  const output = new Tone.Gain(1);
  chainTo(synth, chain, output);
  const next = strictStart();
  return {
    output,
    play(pitch, durationSec, time, velocity) {
      const t = next(time);
      synth.triggerAttackRelease(midiToFreq(pitch), durationSec, t, velocity);
      extra.onPlay?.(durationSec, t, velocity);
    },
    releaseAll(time) {
      if ('triggerRelease' in synth) (synth as unknown as Tone.MonoSynth).triggerRelease(time);
    },
    dispose() {
      synth.dispose();
      chain.forEach((n) => n.dispose());
      extra.dispose?.();
      output.dispose();
    },
  };
}

/**
 * 8-Bit-Rauschen wie beim NES: 15-Bit-Schieberegister (LFSR), als Puffer erzeugt und
 * über die Abspielgeschwindigkeit „gestimmt“. Jede Note ist eine eigene Pufferquelle.
 * Direkte Web-Audio-Knoten statt Tone.ToneBufferSource: Tones `onended` läuft über die Kontext-Uhr,
 * und die läuft beim Offline-Export komplett durch, bevor gerendert wird – die Noten wären schon
 * entsorgt (Export stumm). Das native `onended` kommt erst, wenn die Quelle wirklich endet.
 */
export function lfsrNoiseVoice(opts: { attack: number; decay: number; sustain: number; release: number }): Voice {
  const output = new Tone.Gain(1);
  const ctx = output.context;
  const HOLD = 2; // Samples pro Registerschritt
  const STEPS = 32767;
  const buffer = ctx.createBuffer(1, STEPS * HOLD, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let reg = 1;
  for (let i = 0; i < STEPS; i++) {
    const bit = (reg ^ (reg >> 1)) & 1;
    reg = (reg >> 1) | (bit << 14);
    const v = reg & 1 ? 0.6 : -0.6;
    for (let h = 0; h < HOLD; h++) data[i * HOLD + h] = v;
  }
  type Src = ReturnType<typeof ctx.createBufferSource>;
  const active = new Set<Src>();
  const stop = (src: Src, time?: number) => {
    try {
      src.stop(time);
    } catch {
      // schon beendet
    }
  };

  return {
    output,
    play(pitch, durationSec, time, velocity) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.playbackRate.value = Math.min(4, Math.max(0.03, 2 ** ((pitch - 72) / 12)));
      const amp = ctx.createGain();
      const g = amp.gain;
      const { attack, decay, sustain, release } = opts;
      const peak = velocity;
      g.setValueAtTime(0, time);
      g.linearRampToValueAtTime(peak, time + attack);
      g.linearRampToValueAtTime(peak * sustain, time + attack + decay);
      const end = time + Math.max(durationSec, attack + 0.01);
      g.setValueAtTime(peak * sustain, end);
      g.linearRampToValueAtTime(0, end + release);
      src.connect(amp);
      Tone.connect(amp as unknown as AudioNode, output);
      src.start(time);
      src.stop(end + release + 0.02);
      active.add(src);
      src.onended = () => {
        active.delete(src);
        amp.disconnect();
      };
    },
    releaseAll(time) {
      for (const src of active) stop(src, time);
    },
    dispose() {
      for (const src of active) stop(src);
      active.clear();
      output.dispose();
    },
  };
}
