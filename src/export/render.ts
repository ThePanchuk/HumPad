import * as Tone from 'tone';
import { createEffect } from '../audio/effects/builders';
import { getPreset, type Voice } from '../audio/instruments/registry';
import { arrangementEvents } from '../model/ops/arrangement';
import { automationGain } from '../model/ops/mixer';
import { ticksToSeconds } from '../model/time';
import type { Project } from '../model/types';
import type { ExportRange } from './midi';
import { toInt16, trimTrailingSilence } from './wav';

// Offline-Rendering für den WAV/MP3-Export: derselbe Signalweg wie bei der Wiedergabe
// (Instrument → Effekte → Fade → Kanal → Master → Limiter), aber in einem
// OfflineAudioContext – schneller als Echtzeit und ohne Aussetzer.

export interface Rendered {
  channels: Float32Array[];
  sampleRate: number;
}

export const RENDER_TAIL = 3; // Sekunden Ausklang für Hall und Echo

export async function renderSong(p: Project, range: ExportRange, sampleRate = 44100): Promise<Rendered> {
  const sec = (ticks: number) => ticksToSeconds(ticks, p.bpm);
  const songSeconds = sec(range.end - range.start);
  const buffer = await offline(
    async () => {
      const limiter = new Tone.Limiter(-1).toDestination();
      const master = new Tone.Gain(Tone.dbToGain(p.master.volumeDb)).connect(limiter);
      const voices = new Map<string, Voice>();
      const waits: Promise<unknown>[] = [];

      for (const t of p.tracks) {
        const channel = new Tone.Channel({ volume: t.volumeDb, pan: t.pan, mute: t.mute, solo: t.solo }).connect(master);
        const fade = new Tone.Gain(1).connect(channel);
        const insert = new Tone.Gain(1);
        let prev: Tone.ToneAudioNode = insert;
        for (const e of t.effects.filter((x) => x.enabled)) {
          const node = createEffect(e.type, e.params, p.bpm);
          if (!node) continue;
          prev.connect(node.input);
          prev = node.output;
          if (node.ready) waits.push(node.ready);
        }
        prev.connect(fade);
        const voice = getPreset(t.instrument.presetId).create();
        voice.output.connect(insert);
        voices.set(t.id, voice);

        // Lautstärke-Automation auf die Exportzeit abbilden
        const pts = t.automation.volume;
        if (pts.length) {
          fade.gain.setValueAtTime(automationGain(pts, range.start), 0);
          for (const pt of pts) {
            if (pt.tick > range.start && pt.tick <= range.end) fade.gain.linearRampToValueAtTime(pt.gain, sec(pt.tick - range.start));
          }
          fade.gain.linearRampToValueAtTime(automationGain(pts, range.end), songSeconds);
        }
      }
      await Promise.all(waits);

      for (const ev of arrangementEvents(p, range.start, range.end)) {
        const dur = Math.max(1, Math.min(ev.duration, range.end - ev.tick));
        voices.get(ev.trackId)?.play(ev.pitch, sec(dur), sec(ev.tick - range.start), ev.velocity);
      }
    },
    songSeconds + RENDER_TAIL,
    2,
    sampleRate,
  );
  const raw = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const channels = trimTrailingSilence(raw, buffer.sampleRate, Math.round(songSeconds * buffer.sampleRate));
  return { channels, sampleRate: buffer.sampleRate };
}

/**
 * Wie Tone.Offline, aber ohne die Pause nach jeder Sekunde Audio: Tone wartet dort per
 * setTimeout, und Browser bremsen das in verdeckten Fenstern auf ~1 s – ein 20-s-Song
 * brauchte so 17 s statt weniger als einer.
 */
async function offline(build: () => Promise<void>, duration: number, channels: number, sampleRate: number): Promise<Tone.ToneAudioBuffer> {
  const original = Tone.getContext();
  const ctx = new Tone.OfflineContext(channels, duration, sampleRate);
  Tone.setContext(ctx);
  try {
    await build();
    return await ctx.render(false);
  } finally {
    Tone.setContext(original);
  }
}

/** MP3 mit LAME (LGPL, erst hier nachgeladen). Kodiert in Häppchen, damit die Seite bedienbar bleibt. */
export async function encodeMp3(r: Rendered, kbps: number, onProgress?: (share: number) => void): Promise<Uint8Array> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const left = toInt16(r.channels[0]);
  const right = toInt16(r.channels[1] ?? r.channels[0]);
  const enc = new Mp3Encoder(2, r.sampleRate, kbps);
  const parts: Uint8Array[] = [];
  const block = 1152 * 20;
  for (let i = 0; i < left.length; i += block) {
    const out = enc.encodeBuffer(left.subarray(i, i + block), right.subarray(i, i + block));
    if (out.length) parts.push(new Uint8Array(out.buffer, out.byteOffset, out.length));
    if ((i / block) % 10 === 0) {
      onProgress?.(i / left.length);
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  const tail = enc.flush();
  if (tail.length) parts.push(new Uint8Array(tail.buffer, tail.byteOffset, tail.length));
  const total = parts.reduce((s, x) => s + x.length, 0);
  const mp3 = new Uint8Array(total);
  let o = 0;
  for (const x of parts) {
    mp3.set(x, o);
    o += x.length;
  }
  onProgress?.(1);
  return mp3;
}
