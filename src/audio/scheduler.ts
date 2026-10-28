import * as Tone from 'tone';
import { ticksToSeconds } from '../model/time';
import type { Tick } from '../model/types';
import type { ScheduledEvent } from './events';

/** Fensterbreite des Look-ahead-Schedulers: eine Sechzehntel. */
export const WINDOW_TICKS: Tick = 120;

/** So weit (s) darf ein Ereignis in der Vergangenheit liegen und trotzdem unverändert erklingen. */
export const LATE_TOLERANCE = 0.03;
/** Kürzester Rest einer verspäteten Note, der noch nachgeholt wird. */
const MIN_CATCH_UP = 0.05;

/**
 * Verspätetes Ereignis (Hauptthread hing, Fenster verdeckt/gedrosselt): Web Audio spielt Startzeiten in
 * der Vergangenheit sofort ab – alle verpassten Noten kämen gleichzeitig (Tonbrei, Übersteuerung).
 * Stattdessen nur nachholen, was jetzt noch klingen müsste: ab `now` mit der Restdauer. Kurze Schläge
 * (`sustained` = false, z. B. Drums, Metronom) entfallen. Liefert null, wenn das Ereignis entfällt.
 */
export function catchUp(
  time: number,
  duration: number,
  now: number,
  sustained: boolean,
): { time: number; duration: number } | null {
  if (time >= now - LATE_TOLERANCE) return { time, duration };
  if (!sustained) return null;
  const rest = time + duration - now;
  return rest >= MIN_CATCH_UP ? { time: now, duration: rest } : null;
}

export interface SchedulerSource {
  bpm(): number;
  events(from: Tick, to: Tick): ScheduledEvent[];
  /** Globaler Tick, an dem die Wiedergabe endet (null = endlos). */
  end(): Tick | null;
  /** Wird je Fenster aufgerufen (z. B. für Lautstärke-Automation). */
  window?(from: Tick, to: Tick, time: number, endTime: number): void;
}

/**
 * Fragt alle 1/16 die Ereignisse des nächsten Fensters ab und plant sie
 * sample-genau. Änderungen am Modell wirken dadurch ohne Neuaufbau sofort.
 */
export class Scheduler {
  private repeatId: number | null = null;
  /** Zuletzt geplantes Fenster – Tones Uhr verarbeitet Ticks erneut, wenn der Vorlauf kleiner wird. */
  private lastFrom: Tick = -Infinity;

  constructor(
    private source: SchedulerSource,
    private sink: (ev: ScheduledEvent, time: number) => void,
    private onEnd: (time: number) => void,
  ) {}

  start(): void {
    const transport = Tone.getTransport();
    this.stop();
    this.lastFrom = -Infinity;
    this.repeatId = transport.scheduleRepeat((time) => this.tick(time), `${WINDOW_TICKS}i`, 0);
  }

  stop(): void {
    if (this.repeatId !== null) {
      Tone.getTransport().clear(this.repeatId);
      this.repeatId = null;
    }
  }

  private tick(time: number): void {
    const transport = Tone.getTransport();
    const from = Math.round(transport.getTicksAtTime(time) / WINDOW_TICKS) * WINDOW_TICKS;
    if (from <= this.lastFrom) return;
    this.lastFrom = from;
    const to = from + WINDOW_TICKS;
    const bpm = this.source.bpm();
    const end = this.source.end();
    if (end !== null && from >= end) {
      this.onEnd(time);
      return;
    }
    this.source.window?.(from, to, time, time + ticksToSeconds(to - from, bpm));
    for (const ev of this.source.events(from, to)) {
      this.sink(ev, time + ticksToSeconds(ev.tick - from, bpm));
    }
  }
}
