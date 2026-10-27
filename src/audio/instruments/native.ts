import * as Tone from 'tone';
import type { Voice } from './voices';

// Schlanke polyfone Stimmen aus direkten Web-Audio-Knoten: Jede Note bekommt ein paar Oszillatoren
// und Gain-Knoten, die nach dem Ausklingen von selbst enden. Gegenüber Tone-Synths (15–20 Knoten je
// Stimme, laufende Signale auch im Ruhezustand, 2–7 ms zum Anlegen) kostet das ein Bruchteil – still
// gar nichts. Hüllkurven, FM, Filterhüllkurve und „dicke“ Oszillatoren rechnen wie in Tone.js, damit
// die Presets gleich klingen (Tone 15: Envelope, FMSynth/ModulationSynth, MonoSynth, FatOscillator).

export interface Adsr {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export type BasicType = 'sine' | 'square' | 'sawtooth' | 'triangle';

export type OscSpec =
  | { type: BasicType }
  /** Rechteck mit Tastverhältnis über `width` wie Tone (−1…1, 0 = 50 %), bandbegrenzt. */
  | { type: 'pulse'; width: number }
  /** Obertöne (Sinus-Amplituden) wie Tone `partials`. */
  | { type: 'custom'; partials: number[] }
  /** Mehrere verstimmte Oszillatoren wie Tone `fat…` (Verstimmung in Cent über die ganze Breite). */
  | { type: 'fat'; base: BasicType; count: number; spread: number };

export interface NativeSpec {
  osc: OscSpec;
  env: Adsr;
  /** Ausgangspegel in dB (wie Tone `volume`). */
  volume: number;
  /** Frequenzmodulation wie Tone.FMSynth (Träger und Modulator je −10 dB). */
  fm?: { harmonicity: number; index: number; osc: OscSpec; env: Adsr };
  /**
   * Filter mit eigener Hüllkurve wie Tone.MonoSynth: Frequenz = base + (base·2^octaves − base) · Hüllkurve^exponent
   * (Tone-Vorgabe beim MonoSynth: exponent 2).
   */
  filter?: { type: BiquadFilterType; Q: number; rolloff: -12 | -24; base: number; octaves: number; exponent: number; env: Adsr };
  /** Bei jeder Note zusätzlich (z. B. Atemgeräusch der Flöte). */
  onPlay?: (durationSec: number, time: number, velocity: number) => void;
}

/** Höchstzahl gleichzeitiger Noten je Spur; darüber wird die älteste übernommen. */
const MAX_NOTES = 48;
/** Ausblendzeit, wenn eine Note übernommen oder neu angeschlagen wird. */
const STEAL_FADE = 0.005;
const SUB_VOLUME = Tone.dbToGain(-10);

type Ctx = Tone.BaseContext;
type Osc = ReturnType<Ctx['createOscillator']>;
type Param = Osc['frequency'];

interface ActiveNote {
  pitch: number;
  start: number;
  /** Bis hierhin klingt die Note (Ende + Release). */
  until: number;
  amp: ReturnType<Ctx['createGain']>;
  oscs: Osc[];
  release: number;
}

// ── Hüllkurven wie Tone.Envelope (Anstieg linear, Abfall und Ausklang exponentiell) ──

/** Tone `exponentialApproachValueAtTime`: setTarget, ab 90 % linear auf den Zielwert. */
function approach(p: Param, value: number, time: number, rampTime: number): void {
  if (rampTime <= 0) {
    p.setValueAtTime(value, time);
    return;
  }
  p.setTargetAtTime(value, time, Math.log(rampTime + 1) / Math.log(200));
  p.cancelAndHoldAtTime(time + rampTime * 0.9);
  p.linearRampToValueAtTime(value, time + rampTime);
}

/** Hüllkurve auf einen Parameter legen, abgebildet auf [lo, lo + span]. */
function envelope(p: Param, env: Adsr, start: number, end: number, peak: number, lo = 0, span = 1): void {
  p.setValueAtTime(lo, start);
  const top = lo + span * peak;
  if (env.attack < 1 / 44100) p.setValueAtTime(top, start);
  else p.linearRampToValueAtTime(top, start + env.attack);
  if (env.decay > 0 && env.sustain < 1) approach(p, lo + span * peak * env.sustain, start + env.attack, env.decay);
  p.cancelAndHoldAtTime(end);
  approach(p, lo, end, env.release);
}

/** Wert der Tone-Hüllkurve (0…peak) zur Zeit t nach dem Anschlag; die Note endet bei `len`. */
function envValueAt(env: Adsr, peak: number, t: number, len: number): number {
  const approachAt = (from: number, to: number, x: number, ramp: number) => {
    if (ramp <= 0 || x >= ramp) return to;
    const tc = Math.log(ramp + 1) / Math.log(200);
    const at = (y: number) => to + (from - to) * Math.exp(-y / tc);
    if (x < ramp * 0.9) return at(x);
    const v9 = at(ramp * 0.9);
    return v9 + ((to - v9) * (x - ramp * 0.9)) / (ramp * 0.1);
  };
  const held = (x: number): number => {
    if (x < env.attack) return (peak * x) / env.attack;
    if (env.decay > 0 && env.sustain < 1) return approachAt(peak, peak * env.sustain, x - env.attack, env.decay);
    return peak;
  };
  return t < len ? held(t) : approachAt(held(len), 0, t - len, env.release);
}

/**
 * Hüllkurve mit Exponent als vorberechneter Werteverlauf (setValueCurveAtTime), abgebildet auf
 * [lo, lo + span]. Für exponent 1 reicht `envelope()`.
 */
function curvedEnvelope(p: Param, env: Adsr, start: number, end: number, lo: number, span: number, exponent: number): void {
  const len = end - start;
  const total = len + env.release;
  const steps = Math.min(512, Math.max(16, Math.ceil(total / 0.004)));
  const curve = new Float32Array(steps + 1);
  for (let i = 0; i <= steps; i++) curve[i] = lo + span * envValueAt(env, 1, (total * i) / steps, len) ** exponent;
  p.setValueCurveAtTime(curve, start, total);
}

// ── Wellenformen ──

const waveCache = new WeakMap<object, Map<string, PeriodicWave>>();

function cachedWave(ctx: Ctx, key: string, make: () => PeriodicWave): PeriodicWave {
  let m = waveCache.get(ctx);
  if (!m) waveCache.set(ctx, (m = new Map()));
  let w = m.get(key);
  if (!w) m.set(key, (w = make()));
  return w;
}

/** Obertöne einer Grundwelle wie Tone `Oscillator._getRealImaginary`. */
function basicPartial(type: BasicType, n: number): number {
  const pi = 2 / (n * Math.PI);
  switch (type) {
    case 'sine':
      return n === 1 ? 1 : 0;
    case 'square':
      return n & 1 ? 2 * pi : 0;
    case 'sawtooth':
      return pi * (n & 1 ? 1 : -1);
    case 'triangle':
      return n & 1 ? 2 * pi * pi * (((n - 1) >> 1) & 1 ? -1 : 1) : 0;
  }
}

/** Wellenform mit Phasenversatz (Bogenmaß) wie Tone – normalisiert wie dort. */
function phasedWave(ctx: Ctx, type: BasicType, phase: number): PeriodicWave {
  return cachedWave(ctx, `${type}@${phase.toFixed(4)}`, () => {
    const size = 2048;
    const real = new Float32Array(size);
    const imag = new Float32Array(size);
    for (let n = 1; n < size; n++) {
      const b = basicPartial(type, n);
      real[n] = -b * Math.sin(phase * n);
      imag[n] = b * Math.cos(phase * n);
    }
    return ctx.createPeriodicWave(real, imag) as unknown as PeriodicWave;
  });
}

function customWave(ctx: Ctx, partials: number[]): PeriodicWave {
  return cachedWave(ctx, `custom:${partials.join(',')}`, () => {
    const real = new Float32Array(partials.length + 1);
    const imag = new Float32Array(partials.length + 1);
    partials.forEach((b, i) => (imag[i + 1] = b));
    return ctx.createPeriodicWave(real, imag) as unknown as PeriodicWave;
  });
}

/**
 * Rechteck wie Tone `PulseOscillator` (Dreieck + width → Vorzeichen): ±1, Tastverhältnis (1 + width) / 2.
 * Hier als bandbegrenzte Fourier-Reihe ohne Gleichanteil, nicht normalisiert (gleiche Amplitude).
 */
function pulseWave(ctx: Ctx, width: number): PeriodicWave {
  return cachedWave(ctx, `pulse:${width}`, () => {
    const d = (1 + width) / 2;
    const size = 512;
    const real = new Float32Array(size);
    const imag = new Float32Array(size);
    for (let n = 1; n < size; n++) {
      real[n] = (2 / (n * Math.PI)) * Math.sin(2 * Math.PI * n * d);
      imag[n] = (2 / (n * Math.PI)) * (1 - Math.cos(2 * Math.PI * n * d));
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: true }) as unknown as PeriodicWave;
  });
}

/** Oszillator(en) einer Wellenform anlegen; liefert sie samt Ausgangsknoten. */
function makeOscs(ctx: Ctx, spec: OscSpec, freq: number): { oscs: Osc[]; out: ReturnType<Ctx['createGain']> | Osc } {
  const one = (wave?: PeriodicWave, type?: BasicType, detune = 0) => {
    const o = ctx.createOscillator();
    if (wave) o.setPeriodicWave(wave as never);
    else if (type) o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    return o;
  };
  if (spec.type === 'fat') {
    const sum = ctx.createGain();
    const oscs: Osc[] = [];
    const level = Tone.dbToGain(-6 - spec.count * 1.1);
    for (let i = 0; i < spec.count; i++) {
      const detune = spec.count > 1 ? -spec.spread / 2 + (spec.spread / (spec.count - 1)) * i : 0;
      const phase = ((i / spec.count) * 360 * Math.PI) / 180;
      const o = i === 0 ? one(undefined, spec.base, detune) : one(phasedWave(ctx, spec.base, phase), undefined, detune);
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g);
      g.connect(sum);
      oscs.push(o);
    }
    return { oscs, out: sum };
  }
  const o =
    spec.type === 'pulse'
      ? one(pulseWave(ctx, spec.width))
      : spec.type === 'custom'
        ? one(customWave(ctx, spec.partials))
        : one(undefined, spec.type);
  return { oscs: [o], out: o };
}

/** Polyfone Stimme aus direkten Web-Audio-Knoten; `chain` sind Effekte je Spur (Tone-Knoten). */
export function nativeVoice(spec: NativeSpec, chain: Tone.ToneAudioNode[] = [], extraDispose?: () => void): Voice {
  const output = new Tone.Gain(1);
  const input = new Tone.Gain(Tone.dbToGain(spec.volume));
  let prev: Tone.ToneAudioNode = input;
  for (const node of chain) {
    prev.connect(node);
    prev = node;
  }
  prev.connect(output);
  let active: ActiveNote[] = [];

  /** Note sofort (kurz ausgeblendet) beenden – beim Übernehmen oder neu Anschlagen. */
  const cut = (n: ActiveNote, time: number) => {
    n.amp.gain.cancelAndHoldAtTime(time);
    n.amp.gain.linearRampToValueAtTime(0, time + STEAL_FADE);
    n.oscs.forEach((o) => o.stop(time + STEAL_FADE + 0.005));
    n.until = time + STEAL_FADE;
  };

  return {
    output,
    play(pitch, durationSec, time, velocity) {
      const ctx = input.context;
      active = active.filter((n) => n.until > ctx.currentTime);
      // Gleiche Tonhöhe noch klingend: neu anschlagen statt doppeln (wie eine Klaviersaite)
      for (const n of active) if (n.pitch === pitch && n.start <= time && n.until > time) cut(n, time);
      const sounding = active.filter((n) => n.until > time && n.start <= time);
      if (sounding.length >= MAX_NOTES) cut(sounding.reduce((a, b) => (a.start <= b.start ? a : b)), time);

      const freq = Tone.Frequency(pitch, 'midi').toFrequency();
      const end = time + Math.max(durationSec, 0.001);
      const release = spec.env.release;
      const stopAt = end + release + 0.05;

      const { oscs, out } = makeOscs(ctx, spec.osc, freq);
      const amp = ctx.createGain();
      const carrierLevel = spec.fm ? SUB_VOLUME : 1;
      envelope(amp.gain, spec.env, time, end, velocity * carrierLevel);

      let last: { connect(n: never): unknown } = out;
      if (spec.filter) {
        const f = spec.filter;
        const stages = f.rolloff === -24 ? 2 : 1;
        for (let i = 0; i < stages; i++) {
          const bq = ctx.createBiquadFilter();
          bq.type = f.type;
          bq.Q.value = f.Q;
          const span = f.base * (2 ** f.octaves - 1);
          if (f.exponent === 1) envelope(bq.frequency, f.env, time, end, 1, f.base, span);
          else curvedEnvelope(bq.frequency, f.env, time, end, f.base, span, f.exponent);
          last.connect(bq as never);
          last = bq;
        }
      }
      last.connect(amp as never);

      if (spec.fm) {
        // Modulator (eigene Hüllkurve, −10 dB) × Frequenz × Index → Trägerfrequenz
        const mod = makeOscs(ctx, spec.fm.osc, freq * spec.fm.harmonicity);
        const depth = ctx.createGain();
        envelope(depth.gain, spec.fm.env, time, end, velocity * SUB_VOLUME * freq * spec.fm.index);
        mod.out.connect(depth as never);
        for (const o of oscs) depth.connect(o.frequency as never);
        oscs.push(...mod.oscs);
      }

      Tone.connect(amp as unknown as AudioNode, input);
      for (const o of oscs) {
        o.start(time);
        o.stop(stopAt);
      }
      oscs[0].onended = () => amp.disconnect();
      active.push({ pitch, start: time, until: end + release, amp, oscs, release });
      spec.onPlay?.(durationSec, time, velocity);
    },
    releaseAll(time = Tone.now()) {
      for (const n of active) {
        if (n.until <= time) continue;
        if (n.start >= time) {
          // Noch nicht begonnen: gar nicht erst erklingen lassen
          n.oscs.forEach((o) => o.stop(time));
          n.amp.gain.cancelScheduledValues(time);
          n.amp.gain.setValueAtTime(0, time);
          n.until = time;
          continue;
        }
        n.amp.gain.cancelAndHoldAtTime(time);
        approach(n.amp.gain, 0, time, n.release);
        n.oscs.forEach((o) => o.stop(time + n.release + 0.05));
        n.until = time + n.release;
      }
    },
    dispose() {
      for (const n of active) n.oscs.forEach((o) => o.stop());
      active = [];
      input.dispose();
      chain.forEach((n) => n.dispose());
      extraDispose?.();
      output.dispose();
    },
  };
}
