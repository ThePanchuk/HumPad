import { Midi } from '@tonejs/midi';
import { describe, expect, it } from 'vitest';
import { exportMidiBytes, exportRange } from '../../src/export/midi';
import { encodeWav, toInt16, trimTrailingSilence } from '../../src/export/wav';
import { crc32, zipFiles } from '../../src/export/zip';
import { createDemoProject } from '../../src/model/demo';
import { createNote, createProject } from '../../src/model/factory';
import { placeClip } from '../../src/model/ops/arrangement';
import { addDrumTrack } from '../../src/model/ops/tracks';
import type { Project } from '../../src/model/types';

const BAR = 1920;

describe('WAV', () => {
  const left = new Float32Array([0, 0.5, -0.5, 1, -1, 2]);
  const right = new Float32Array([0, -0.25, 0.25, 0, 0, -2]);

  it('schreibt einen gültigen 16-Bit-Stereo-Kopf', () => {
    const buf = encodeWav([left, right], 44100, 16);
    const v = new DataView(buf);
    const str = (o: number, n: number) => String.fromCharCode(...new Uint8Array(buf, o, n));
    expect(str(0, 4)).toBe('RIFF');
    expect(str(8, 4)).toBe('WAVE');
    expect(str(36, 4)).toBe('data');
    expect(v.getUint16(20, true)).toBe(1); // PCM
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint32(28, true)).toBe(44100 * 4);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(6 * 4);
    expect(buf.byteLength).toBe(44 + 24);
  });

  it('legt Samples verschachtelt ab und begrenzt Übersteuerung', () => {
    const v = new DataView(encodeWav([left, right], 48000, 16));
    const s = (frame: number, ch: number) => v.getInt16(44 + frame * 4 + ch * 2, true);
    expect(s(1, 0)).toBe(Math.round(0.5 * 32767));
    expect(s(1, 1)).toBe(Math.round(-0.25 * 32767));
    expect(s(3, 0)).toBe(32767);
    expect(s(4, 0)).toBe(-32767);
    expect(s(5, 0)).toBe(32767); // 2.0 → begrenzt
    expect(s(5, 1)).toBe(-32767);
  });

  it('kann 24 Bit', () => {
    const buf = encodeWav([new Float32Array([0.5, -1])], 44100, 24);
    const v = new DataView(buf);
    expect(v.getUint16(34, true)).toBe(24);
    expect(v.getUint16(32, true)).toBe(3);
    const read24 = (o: number) => {
      const x = v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getUint8(o + 2) << 16);
      return x & 0x800000 ? x - 0x1000000 : x;
    };
    expect(read24(44)).toBe(Math.round(0.5 * 0x7fffff));
    expect(read24(47)).toBe(-0x7fffff);
  });

  it('schneidet Stille am Ende ab, lässt aber Ausklang und Mindestlänge', () => {
    const sr = 1000;
    const ch = new Float32Array(3000);
    ch[999] = 0.5;
    const [out] = trimTrailingSilence([ch], sr, 500);
    expect(out.length).toBe(999 + 250);
    const [min] = trimTrailingSilence([new Float32Array(3000)], sr, 2000);
    expect(min.length).toBe(2000);
  });

  it('wandelt in 16-Bit-Ganzzahlen für den MP3-Encoder', () => {
    expect([...toInt16(new Float32Array([0, 1, -1, 5]))]).toEqual([0, 32767, -32767, 32767]);
  });
});

describe('ZIP', () => {
  it('berechnet CRC-32 nach Standard', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('baut ein Archiv mit lesbarem Verzeichnis', () => {
    const data = new Uint8Array([1, 2, 3, 4]);
    const zip = zipFiles([{ name: 'song.wav', data }]);
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint32(14, true)).toBe(crc32(data));
    expect(new TextDecoder().decode(zip.slice(30, 38))).toBe('song.wav');
    expect([...zip.slice(38, 42)]).toEqual([1, 2, 3, 4]);
    const end = zip.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(1);
    const cdOffset = v.getUint32(end + 16, true);
    expect(v.getUint32(cdOffset, true)).toBe(0x02014b50);
  });
});

function song(): Project {
  const p: Project = structuredClone(createProject());
  const melody = Object.values(p.clips)[0];
  melody.length = BAR;
  melody.notes = [createNote(60, 0, 480, 0.5), createNote(67, 960, 480, 1)];
  placeClip(p, melody.id, 0, 2 * BAR);
  const { clipId } = addDrumTrack(p, 'kit-808', 1);
  p.clips[clipId].notes = [createNote(36, 0, 120), createNote(38, 960, 120)];
  placeClip(p, clipId, BAR);
  p.bpm = 96;
  p.timeSig = [3, 4];
  return p;
}

describe('MIDI', () => {
  it('bestimmt den Exportbereich', () => {
    const p = song();
    // Song endet bei 3840 Ticks; im 3/4-Takt (1440 Ticks) auf ganze Takte aufgerundet
    expect(exportRange(p, 'song')).toEqual({ start: 0, end: 3 * 1440 });
    p.loop = { enabled: true, start: BAR, end: 2 * BAR };
    expect(exportRange(p, 'loop')).toEqual({ start: BAR, end: 2 * BAR });
    expect(exportRange(structuredClone(createProject()), 'song')).toBeNull();
  });

  it('übersteht die Rundreise: Spuren, Kanäle, Noten, Tempo, Taktart', () => {
    const p = song();
    const midi = new Midi(exportMidiBytes(p, exportRange(p, 'song')!));
    expect(midi.header.ppq).toBe(480);
    expect(Math.round(midi.header.tempos[0].bpm)).toBe(96);
    expect(midi.header.timeSignatures[0].timeSignature).toEqual([3, 4]);
    expect(midi.tracks.map((t) => [t.name, t.channel])).toEqual([
      ['Synth', 0],
      ['Drums 1', 9],
    ]);
    const mel = midi.tracks[0].notes.map((n) => [n.midi, n.ticks, n.durationTicks, Math.round(n.velocity * 100) / 100]);
    expect(mel).toEqual([
      [60, 0, 480, 0.5],
      [67, 960, 480, 1],
      [60, 1920, 480, 0.5],
      [67, 2880, 480, 1],
    ]);
    expect(midi.tracks[1].notes.map((n) => [n.midi, n.ticks])).toEqual([
      [36, 1920],
      [38, 2880],
    ]);
    expect(midi.tracks[0].instrument.number).toBe(81);
  });

  it('exportiert nur den Loop-Bereich und lässt stumme Spuren weg', () => {
    const p = song();
    p.tracks[1].mute = true;
    const midi = new Midi(exportMidiBytes(p, { start: BAR, end: 2 * BAR }));
    expect(midi.tracks).toHaveLength(1);
    expect(midi.tracks[0].notes.map((n) => n.ticks)).toEqual([0, 960]);
  });

  it('exportiert das Beispielprojekt mit drei Spuren', () => {
    const p = createDemoProject();
    const midi = new Midi(exportMidiBytes(p, exportRange(p, 'song')!));
    expect(midi.tracks.map((t) => t.channel)).toEqual([0, 1, 9]);
    expect(midi.tracks[0].notes.length).toBe(22); // Melodie zweimal à 11 Noten
  });
});
