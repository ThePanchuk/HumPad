import * as Tone from 'tone';
import { ticksToSeconds } from '../model/time';
import type { Tick } from '../model/types';
import type { ScheduledEvent } from './events';

/** Fensterbreite des Look-ahead-Schedulers: eine Sechzehntel. */
export const WINDOW_TICKS: Tick = 120;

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

  constructor(
    private source: SchedulerSource,
    private sink: (ev: ScheduledEvent, time: number) => void,
    private onEnd: (time: number) => void,
  ) {}

  start(): void {
    const transport = Tone.getTransport();
    this.stop();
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
