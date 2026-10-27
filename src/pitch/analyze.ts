import { PitchDetector } from 'pitchy';

// Tonhöhenerkennung (einstimmig) als reine Funktionen: Audio → Tonhöhen-Frames.
// pitchy nutzt die McLeod-Methode und liefert Frequenz + Klarheit (0–1).

export interface PitchFrame {
  time: number; // Sekunden ab Aufnahmebeginn (Fenstermitte)
  midi: number | null; // null = stimmlos/zu leise/unklar
  clarity: number;
  rms: number;
}

export interface DetectOptions {
  windowSize: number;
  hopSeconds: number;
  minClarity: number;
  minFreq: number;
  maxFreq: number;
}

export const DEFAULT_DETECT: DetectOptions = {
  windowSize: 2048,
  hopSeconds: 0.01,
  minClarity: 0.8,
  minFreq: 65, // ca. C2
  maxFreq: 1100, // ca. C♯6
};

export const freqToMidi = (f: number) => 69 + 12 * Math.log2(f / 440);

function rmsOf(a: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s / a.length);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/** Rohmessung je Frame (teuer, einmal je Aufnahme): Frequenz, Klarheit, Pegel. */
export interface MeasuredFrame {
  time: number;
  freq: number;
  clarity: number;
  rms: number;
}

/** Schwellen, mit denen Messwerte als stimmhaft gelten (billig, beliebig oft neu anwendbar). */
export interface ClassifyOptions {
  minClarity: number;
  minFreq: number;
  maxFreq: number;
  /** Pegel-Gate als Anteil des lauten Pegels (95. Perzentil): Atem fällt weg. */
  gateRatio: number;
  /** Gemessenes Grundrauschen (RMS) oder null, wenn es keine stille Vorlaufzeit gab. */
  noise: number | null;
  /** Gate mindestens so viel über dem Grundrauschen. */
  noiseFactor: number;
}

export const DEFAULT_CLASSIFY: ClassifyOptions = {
  minClarity: DEFAULT_DETECT.minClarity,
  minFreq: DEFAULT_DETECT.minFreq,
  maxFreq: DEFAULT_DETECT.maxFreq,
  gateRatio: 0.12,
  noise: null,
  noiseFactor: 2.5,
};

export function measureFrames(
  samples: Float32Array,
  sampleRate: number,
  opts: Partial<Pick<DetectOptions, 'windowSize' | 'hopSeconds'>> = {},
): MeasuredFrame[] {
  const o = { ...DEFAULT_DETECT, ...opts };
  const hop = Math.max(1, Math.round(sampleRate * o.hopSeconds));
  if (samples.length < o.windowSize) return [];
  const detector = PitchDetector.forFloat32Array(o.windowSize);
  const raw: MeasuredFrame[] = [];
  for (let i = 0; i + o.windowSize <= samples.length; i += hop) {
    const frame = samples.subarray(i, i + o.windowSize);
    const [freq, clarity] = detector.findPitch(frame, sampleRate);
    raw.push({ time: (i + o.windowSize / 2) / sampleRate, freq, clarity, rms: rmsOf(frame) });
  }
  return raw;
}

/** Pegel, ab dem ein Frame als Ton zählt. Ohne Rauschmessung gilt eine feste Untergrenze. */
export function levelGate(raw: MeasuredFrame[], o: ClassifyOptions): number {
  const loud = percentile(raw.map((r) => r.rms), 0.95);
  const floor = o.noise !== null ? Math.max(0.0008, o.noise * o.noiseFactor) : 0.006;
  return Math.max(floor, o.gateRatio * loud);
}

export function classifyFrames(raw: MeasuredFrame[], opts: Partial<ClassifyOptions> = {}): PitchFrame[] {
  const o = { ...DEFAULT_CLASSIFY, ...opts };
  const gate = levelGate(raw, o);
  return raw.map((r) => ({
    time: r.time,
    clarity: r.clarity,
    rms: r.rms,
    midi:
      r.rms >= gate && r.clarity >= o.minClarity && r.freq >= o.minFreq && r.freq <= o.maxFreq
        ? freqToMidi(r.freq)
        : null,
  }));
}

/**
 * Grundrauschen aus der Vorlaufzeit (Vorzähler): Median des Pegels aller Frames, deren Fenster
 * vor `untilSec` endet. Der Median übergeht die kurzen Metronom-Klicks. null bei zu kurzem Vorlauf.
 */
export function estimateNoise(raw: MeasuredFrame[], untilSec: number, windowSec: number): number | null {
  const quiet = raw.filter((r) => r.time + windowSec / 2 <= untilSec).map((r) => r.rms);
  if (quiet.length < 20) return null;
  return percentile(quiet, 0.5);
}

export function detectPitchFrames(
  samples: Float32Array,
  sampleRate: number,
  opts: Partial<DetectOptions> = {},
): PitchFrame[] {
  const o = { ...DEFAULT_DETECT, ...opts };
  return classifyFrames(measureFrames(samples, sampleRate, o), {
    minClarity: o.minClarity,
    minFreq: o.minFreq,
    maxFreq: o.maxFreq,
  });
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Glättung: Median-Filter über stimmhafte Nachbarn und Unterdrückung von
 * Oktavsprüngen (ein Wert, der ≈12 Halbtöne vom jüngsten Verlauf abweicht,
 * wird um eine Oktave zurückgeholt).
 */
export function smoothFrames(frames: PitchFrame[], medianWidth = 5): PitchFrame[] {
  const half = Math.floor(medianWidth / 2);
  // 1) Oktavkorrektur gegen den laufenden Median der letzten stimmhaften Werte
  const history: number[] = [];
  const corrected = frames.map((f) => {
    if (f.midi === null) {
      return f;
    }
    let m = f.midi;
    if (history.length >= 3) {
      const ref = median(history.slice(-7));
      for (const shift of [-12, 12, -24, 24]) {
        if (Math.abs(m + shift - ref) < Math.abs(m - ref) && Math.abs(m + shift - ref) < 2.5) m += shift;
      }
    }
    history.push(m);
    return { ...f, midi: m };
  });
  // 2) Median-Filter nur über stimmhafte Frames im Fenster
  return corrected.map((f, i) => {
    if (f.midi === null) return f;
    const win: number[] = [];
    for (let j = Math.max(0, i - half); j <= Math.min(corrected.length - 1, i + half); j++) {
      const m = corrected[j].midi;
      if (m !== null) win.push(m);
    }
    return { ...f, midi: median(win) };
  });
}
