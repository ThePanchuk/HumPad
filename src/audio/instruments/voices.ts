import * as Tone from 'tone';
import { RELEASE_MARGIN, voicesNeeded, type PlannedNote } from './polyphony';

// Bausteine für Presets: gemeinsame Hülle (Voice) um Tone-Synths und eigene Stimmen.

export interface Voice {
  readonly output: Tone.ToneAudioNode;
  play(pitch: number, durationSec: number, time: number, velocity: number): void;
  releaseAll(time?: number): void;
  /** Vor der Wiedergabe: so viele Stimmen anlegen, wie diese Noten brauchen (polyfone Klänge). */
  prepare?(notes: PlannedNote[]): void;
  /** Stille Stimmen entsorgen (nach dem Stopp). */
  trim?(): void;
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

type PooledSynth = Tone.Synth | Tone.MonoSynth | Tone.FMSynth;

interface Slot<V> {
  v: V;
  /** Beginn der zuletzt zugeteilten Note (Kontextzeit). */
  start: number;
  /** Bis hierhin klingt die Stimme (Ende + Release). */
  until: number;
  /** Frequenz der zuletzt zugeteilten Note. */
  freq: number;
}

/**
 * Polyfoner Stimmen-Pool als Ersatz für Tone.PolySynth. PolySynth verteilt Stimmen erst
 * kurz vor dem Einsatz und verwirft neue Noten, sobald alle Stimmen belegt sind
 * („Max polyphony exceeded. Note dropped.“) – bei vollen Akkorden oder langen Noten
 * fehlten dann ganze Anschläge. Der Pool teilt sofort beim Planen zu und übernimmt
 * notfalls die älteste klingende Stimme (Voice Stealing), statt die neue Note zu verwerfen.
 *
 * Rechenlast (in Echtzeit gemessen): Jede Tone-Stimme kostet, solange sie existiert – auch still
 * (FM-Synth ≈ 0,75 % des Audio-Threads; Abkoppeln spart nichts, nur Entsorgen). Und das Anlegen kostet
 * 2–7 ms auf dem Hauptthread – mitten in der Wiedergabe lässt das Noten zu spät kommen. Darum:
 * - dieselbe Tonhöhe schlägt die Stimme neu an, die sie gerade spielt (wie eine Klaviersaite),
 * - `prepare()` legt vor dem Start so viele Stimmen an, wie die Noten brauchen,
 * - `trim()` entsorgt stille Stimmen nach dem Stopp.
 */
export class VoicePool {
  readonly output = new Tone.Gain(1);
  private slots: Slot<PooledSynth>[] = [];

  constructor(Ctor: typeof Tone.Synth, options: ConstructorParameters<typeof Tone.Synth>[0], max?: number);
  constructor(Ctor: typeof Tone.MonoSynth, options: ConstructorParameters<typeof Tone.MonoSynth>[0], max?: number);
  constructor(Ctor: typeof Tone.FMSynth, options: ConstructorParameters<typeof Tone.FMSynth>[0], max?: number);
  constructor(
    private Ctor: new (options: never) => PooledSynth,
    private options: unknown,
    private max = 32,
  ) {}

  connect(node: Tone.InputNode): this {
    this.output.connect(node);
    return this;
  }

  triggerAttackRelease(freq: number, duration: number, time: number, velocity = 1): void {
    const slot = this.allocate(freq, time);
    if (!slot) return;
    slot.v.triggerAttackRelease(freq, duration, time, velocity);
    slot.start = time;
    slot.freq = freq;
    slot.until = time + duration + this.release() + RELEASE_MARGIN;
  }

  prepare(notes: PlannedNote[]): void {
    const need = voicesNeeded(notes, this.release(), this.max);
    while (this.slots.length < need) this.addSlot(-Infinity, 0);
  }

  /**
   * Stille Stimmen entsorgen (Maßstab `currentTime`). Nicht im Offline-Kontext: Dort sind alle Noten
   * vorab geplant und Tone simuliert die Zeit vor dem eigentlichen Rendern.
   */
  trim(): void {
    if (this.output.context.isOffline) return;
    const now = this.output.context.currentTime;
    this.slots = this.slots.filter((s) => {
      if (s.until > now) return true;
      s.v.dispose();
      return false;
    });
  }

  private release(): number {
    const v = this.slots[0]?.v ?? this.addSlot(-Infinity, 0).v;
    return Tone.Time(v.envelope.release).toSeconds();
  }

  private addSlot(time: number, freq: number): Slot<PooledSynth> {
    const v = new this.Ctor(this.options as never);
    v.connect(this.output);
    const slot = { v, start: time, until: time, freq };
    this.slots.push(slot);
    return slot;
  }

  private allocate(freq: number, time: number): Slot<PooledSynth> | null {
    // Gleiche Tonhöhe, die noch klingt: dieselbe Stimme neu anschlagen
    const same = this.slots.find((s) => s.freq === freq && s.start <= time && s.until > time);
    if (same) return same;
    const free = this.slots.find((s) => s.until <= time);
    if (free) return free;
    if (this.slots.length < this.max) return this.addSlot(time, freq);
    // Älteste Note übernehmen (nur Stimmen, deren letzte Note nicht nach `time` beginnt)
    let oldest: Slot<PooledSynth> | null = null;
    for (const s of this.slots) if (s.start <= time && (!oldest || s.start < oldest.start)) oldest = s;
    return oldest;
  }

  releaseAll(time = Tone.now()): void {
    for (const s of this.slots) {
      if (s.until <= time) continue;
      if (s.start > time) {
        // Schon geplanten Einsatz zurücknehmen, sonst erklingt er nach dem Stopp noch
        for (const key of ['envelope', 'modulationEnvelope', 'filterEnvelope'] as const) {
          const env = (s.v as unknown as Record<string, Tone.Envelope | undefined>)[key];
          env?.cancel(time);
        }
      }
      s.v.triggerRelease(time);
      s.start = Math.min(s.start, time);
      s.until = time + this.release() + RELEASE_MARGIN;
    }
  }

  dispose(): void {
    for (const s of this.slots) s.v.dispose();
    this.slots = [];
    this.output.dispose();
  }
}

/** Polyfon (VoicePool) oder monofon (MonoSynth, z. B. Bass mit Glide). */
export function synthVoice(
  synth: VoicePool | Triggerable,
  chain: Tone.ToneAudioNode[] = [],
  extra: { onPlay?: (durationSec: number, time: number, velocity: number) => void; dispose?: () => void } = {},
): Voice {
  const output = new Tone.Gain(1);
  chainTo(synth, chain, output);
  return {
    output,
    play(pitch, durationSec, time, velocity) {
      synth.triggerAttackRelease(midiToFreq(pitch), durationSec, time, velocity);
      extra.onPlay?.(durationSec, time, velocity);
    },
    releaseAll(time) {
      if (synth instanceof VoicePool) synth.releaseAll(time);
      else if ('triggerRelease' in synth) (synth as unknown as Tone.MonoSynth).triggerRelease(time);
    },
    prepare: synth instanceof VoicePool ? (notes) => synth.prepare(notes) : undefined,
    trim: synth instanceof VoicePool ? () => synth.trim() : undefined,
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
 */
export function lfsrNoiseVoice(opts: { attack: number; decay: number; sustain: number; release: number }): Voice {
  const output = new Tone.Gain(1);
  const HOLD = 2; // Samples pro Registerschritt
  const STEPS = 32767;
  const data = new Float32Array(STEPS * HOLD);
  let reg = 1;
  for (let i = 0; i < STEPS; i++) {
    const bit = (reg ^ (reg >> 1)) & 1;
    reg = (reg >> 1) | (bit << 14);
    const v = reg & 1 ? 0.6 : -0.6;
    for (let h = 0; h < HOLD; h++) data[i * HOLD + h] = v;
  }
  const buffer = Tone.ToneAudioBuffer.fromArray(data);
  const active = new Set<Tone.ToneBufferSource>();

  return {
    output,
    play(pitch, durationSec, time, velocity) {
      const rate = Math.min(4, Math.max(0.03, 2 ** ((pitch - 72) / 12)));
      const src = new Tone.ToneBufferSource({ url: buffer, loop: true, playbackRate: rate });
      const amp = new Tone.Gain(0);
      src.connect(amp);
      amp.connect(output);
      const g = amp.gain;
      const { attack, decay, sustain, release } = opts;
      const peak = velocity;
      g.setValueAtTime(0, time);
      g.linearRampToValueAtTime(peak, time + attack);
      g.linearRampToValueAtTime(peak * sustain, time + attack + decay);
      const end = time + Math.max(durationSec, attack + 0.01);
      g.setValueAtTime(peak * sustain, end);
      g.linearRampToValueAtTime(0, end + release);
      src.start(time);
      src.stop(end + release + 0.02);
      active.add(src);
      src.onended = () => {
        active.delete(src);
        src.dispose();
        amp.dispose();
      };
    },
    releaseAll(time) {
      for (const src of active) src.stop(time);
    },
    dispose() {
      for (const src of active) src.dispose();
      active.clear();
      buffer.dispose();
      output.dispose();
    },
  };
}
