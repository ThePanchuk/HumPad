// Latenz-Kalibrierung über Lautsprecher und Mikrofon: Klicks zu bekannten Zeiten
// abspielen, in der Aufnahme die Einsätze suchen, Median der Verzögerung bilden.

export interface OnsetInput {
  samples: Float32Array;
  sampleRate: number;
  /** Kontextzeit des ersten Samples (Sekunden). */
  startTime: number;
  /** Kontextzeiten, zu denen Klicks ausgegeben wurden. */
  clickTimes: number[];
  /** Suchfenster nach jedem Klick (Sekunden). */
  window?: number;
}

/** Verzögerungen (Sekunden) je Klick, null wenn im Fenster kein Einsatz gefunden wurde. */
export function clickDelays({ samples, sampleRate, startTime, clickTimes, window = 0.4 }: OnsetInput): (number | null)[] {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const threshold = Math.max(0.02, peak * 0.3);
  return clickTimes.map((t) => {
    const from = Math.max(0, Math.round((t - startTime) * sampleRate));
    const to = Math.min(samples.length, from + Math.round(window * sampleRate));
    for (let i = from; i < to; i++) {
      if (Math.abs(samples[i]) >= threshold) return startTime + i / sampleRate - t;
    }
    return null;
  });
}

/** Median der gefundenen Verzögerungen; null, wenn weniger als die Hälfte gefunden wurde. */
export function medianDelay(delays: (number | null)[]): number | null {
  const found = delays.filter((d): d is number => d !== null).sort((a, b) => a - b);
  if (found.length < Math.ceil(delays.length / 2)) return null;
  const m = found.length >> 1;
  return found.length % 2 ? found[m] : (found[m - 1] + found[m]) / 2;
}
