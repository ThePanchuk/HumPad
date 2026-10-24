import type { PitchFrame } from './analyze';

// Aus geglätteten Tonhöhen-Frames werden Noten: neue Note bei anhaltendem
// Tonhöhenwechsel (Hysterese), bei Pausen und bei erneutem Ansetzen (Lautstärke-Delle).

export interface RawNote {
  start: number; // Sekunden
  end: number;
  midi: number; // gerundet
  meanMidi: number; // ungerundet, für Diagnose
  rms: number; // mittlere Lautstärke
}

export interface SegmentOptions {
  /** Abweichung vom Notenmedian (Halbtöne), ab der ein Wechsel beginnt. */
  splitSemitones: number;
  /** So viele Frames in Folge muss die Abweichung anhalten. */
  changeFrames: number;
  /** So viele stimmlose Frames beenden eine Note. */
  gapFrames: number;
  /** Kürzere Noten werden verworfen (Sekunden). */
  minDuration: number;
  /** Lautstärke-Delle unter diesen Anteil des Notenmaximums … */
  dipRatio: number;
  /** … gefolgt von einem Anstieg über diesen Anteil = neuer Anschlag. */
  reattackRatio: number;
}

export const DEFAULT_SEGMENT: SegmentOptions = {
  splitSemitones: 0.8,
  changeFrames: 4,
  gapFrames: 3,
  minDuration: 0.09,
  dipRatio: 0.35,
  reattackRatio: 0.7,
};

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

interface Building {
  frames: PitchFrame[];
  peak: number;
  dipAt: number; // Index des leisesten Frames einer Delle (-1 = keine)
}

export function segmentNotes(frames: PitchFrame[], opts: Partial<SegmentOptions> = {}): RawNote[] {
  const o = { ...DEFAULT_SEGMENT, ...opts };
  const frameDur = frames.length > 1 ? frames[1].time - frames[0].time : 0.01;
  const out: RawNote[] = [];
  let cur: Building | null = null;
  let pending: PitchFrame[] = [];
  let gap = 0;

  const close = (b: Building | null) => {
    if (!b || b.frames.length === 0) return;
    const midis = b.frames.map((f) => f.midi!);
    const start = b.frames[0].time - frameDur / 2;
    const end = b.frames[b.frames.length - 1].time + frameDur / 2;
    if (end - start < o.minDuration) return;
    const meanMidi = median(midis);
    out.push({
      start,
      end,
      midi: Math.round(meanMidi),
      meanMidi,
      rms: b.frames.reduce((s, f) => s + f.rms, 0) / b.frames.length,
    });
  };
  const open = (fs: PitchFrame[]): Building => ({ frames: [...fs], peak: Math.max(...fs.map((f) => f.rms)), dipAt: -1 });

  for (const f of frames) {
    if (f.midi === null) {
      gap++;
      if (gap >= o.gapFrames && cur) {
        cur.frames.push(...pending);
        close(cur);
        cur = null;
        pending = [];
      }
      continue;
    }
    gap = 0;
    if (!cur) {
      cur = open([f]);
      continue;
    }
    // Erneuter Anschlag auf gleicher Tonhöhe: Delle, dann wieder laut. Geteilt wird
    // hinter dem leisesten Frame der Delle – dort beginnt der neue Ton.
    if (f.rms < cur.peak * o.dipRatio) {
      if (cur.dipAt < 0 || f.rms <= cur.frames[cur.dipAt]?.rms) cur.dipAt = cur.frames.length;
    }
    if (cur.dipAt >= 0 && f.rms > cur.peak * o.reattackRatio && pending.length === 0) {
      const head = cur.frames.slice(0, cur.dipAt + 1);
      const tail = cur.frames.slice(cur.dipAt + 1);
      close({ ...cur, frames: head });
      cur = open([...tail, f]);
      cur.peak = f.rms;
      continue;
    }
    const ref = median(cur.frames.slice(-10).map((x) => x.midi!));
    if (Math.abs(f.midi - ref) > o.splitSemitones) {
      pending.push(f);
      if (pending.length >= o.changeFrames) {
        close(cur);
        cur = open(pending);
        pending = [];
      }
    } else {
      cur.frames.push(...pending, f);
      pending = [];
      cur.peak = Math.max(cur.peak, f.rms);
    }
  }
  if (cur) {
    cur.frames.push(...pending);
    close(cur);
  }
  return out;
}
