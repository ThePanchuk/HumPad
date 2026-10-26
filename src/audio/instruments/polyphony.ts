// Stimmenbedarf eines polyfonen Pools – rein, damit testbar. Dieselben Regeln wie VoicePool:
// Dieselbe Tonhöhe schlägt ihre noch klingende Stimme neu an, eine Stimme ist wieder frei,
// sobald Note + Release vorbei sind, höchstens `max` Stimmen (darüber wird übernommen).

export interface PlannedNote {
  /** Beginn in Sekunden. */
  time: number;
  duration: number;
  pitch: number;
}

/** Kleiner Puffer nach dem Release, bis die Stimme sicher still ist. */
export const RELEASE_MARGIN = 0.02;

export function voicesNeeded(notes: PlannedNote[], release: number, max = 32): number {
  const sorted = [...notes].sort((a, b) => a.time - b.time);
  const slots: { pitch: number; until: number }[] = [];
  for (const n of sorted) {
    const until = n.time + n.duration + release + RELEASE_MARGIN;
    const same = slots.find((s) => s.pitch === n.pitch && s.until > n.time);
    const free = same ?? slots.find((s) => s.until <= n.time);
    if (free) {
      free.pitch = n.pitch;
      free.until = until;
    } else if (slots.length < max) {
      slots.push({ pitch: n.pitch, until });
    }
  }
  return slots.length;
}
