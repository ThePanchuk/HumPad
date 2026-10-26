import type { Tick, TimeSignature } from './types';

/** Ticks pro Viertelnote. Teilbar durch 3 (Triolen) und 2^5. */
export const PPQ = 480;

export type GridId = '1/4' | '1/8' | '1/16' | '1/8T' | '1/16T';

export const GRIDS: { id: GridId; label: string }[] = [
  { id: '1/4', label: '1/4' },
  { id: '1/8', label: '1/8' },
  { id: '1/16', label: '1/16' },
  { id: '1/8T', label: '1/8 triplet' },
  { id: '1/16T', label: '1/16 triplet' },
];

export function gridTicks(grid: GridId): Tick {
  switch (grid) {
    case '1/4':
      return PPQ;
    case '1/8':
      return PPQ / 2;
    case '1/16':
      return PPQ / 4;
    case '1/8T':
      return PPQ / 3;
    case '1/16T':
      return PPQ / 6;
  }
}

/** Länge einer Zählzeit (Nenner der Taktart) in Ticks. */
export function ticksPerBeat([, den]: TimeSignature): Tick {
  return (PPQ * 4) / den;
}

export function ticksPerBar(timeSig: TimeSignature): Tick {
  return timeSig[0] * ticksPerBeat(timeSig);
}

/** Tempo bezieht sich immer auf Viertelnoten (wie bei Tone.js). */
export function ticksToSeconds(ticks: Tick, bpm: number): number {
  return (ticks / PPQ) * (60 / bpm);
}

export function secondsToTicks(seconds: number, bpm: number): number {
  return (seconds * bpm * PPQ) / 60;
}

/** Position als „Takt.Zählzeit.Sechzehntel“, jeweils ab 1 gezählt. */
export function formatPosition(tick: Tick, timeSig: TimeSignature): string {
  const bar = ticksPerBar(timeSig);
  const beat = ticksPerBeat(timeSig);
  const sixteenth = PPQ / 4;
  const t = Math.max(0, Math.floor(tick));
  const b = Math.floor(t / bar);
  const inBar = t - b * bar;
  const be = Math.floor(inBar / beat);
  const s = Math.floor((inBar - be * beat) / sixteenth);
  return `${b + 1}.${be + 1}.${s + 1}`;
}

export function snapTick(tick: number, grid: Tick): Tick {
  return Math.round(tick / grid) * grid;
}

export function floorTick(tick: number, grid: Tick): Tick {
  return Math.floor(tick / grid) * grid;
}
