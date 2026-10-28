import { describe, expect, it } from 'vitest';
import { catchUp, LATE_TOLERANCE } from '../../src/audio/scheduler';

describe('Verspätete Ereignisse (catchUp)', () => {
  it('lässt rechtzeitige und knapp verspätete Ereignisse unverändert', () => {
    expect(catchUp(10.2, 0.5, 10, true)).toEqual({ time: 10.2, duration: 0.5 });
    expect(catchUp(10 - LATE_TOLERANCE / 2, 0.5, 10, false)).toEqual({ time: 10 - LATE_TOLERANCE / 2, duration: 0.5 });
  });

  it('holt eine gehaltene Note ab jetzt mit der Restdauer nach', () => {
    const slot = catchUp(9.5, 2, 10, true)!;
    expect(slot.time).toBe(10);
    expect(slot.duration).toBeCloseTo(1.5);
  });

  it('verwirft Noten, die schon (fast) vorbei sind', () => {
    expect(catchUp(9, 0.5, 10, true)).toBeNull();
    expect(catchUp(9.5, 0.52, 10, true)).toBeNull(); // Rest 20 ms
  });

  it('verwirft verspätete Schläge (Drums, Metronom) ganz', () => {
    expect(catchUp(9.9, 0.5, 10, false)).toBeNull();
  });

  it('stapelt nach einem Hänger keine Noten mehr: nur was jetzt klingen müsste, bleibt', () => {
    // Achtel-Melodie (0,27 s, Dauer 0,25 s), Planer 1,5 s zu spät
    const now = 11.5;
    const kept = [0, 1, 2, 3, 4, 5].map((i) => catchUp(10 + i * 0.27, 0.25, now, true)).filter(Boolean);
    expect(kept).toHaveLength(1);
    expect(kept[0]!.time).toBe(now);
  });
});
