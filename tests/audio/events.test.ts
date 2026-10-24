import { describe, expect, it } from 'vitest';
import { clipEvents, clipPosition, collectEvents, metronomeEvents, playbackEnd } from '../../src/audio/events';
import { createNote, createProject } from '../../src/model/factory';
import { addInstrumentTrack } from '../../src/model/ops/tracks';

function setup() {
  const p = structuredClone(createProject());
  const clip = Object.values(p.clips)[0];
  clip.length = 1920; // 1 Takt 4/4
  clip.notes = [createNote(60, 0, 240), createNote(62, 960, 240), createNote(64, 1900, 400), createNote(65, 2000, 100)];
  return { p, clip };
}

describe('Ereignisse', () => {
  it('liefert Noten im Fenster', () => {
    const { clip } = setup();
    expect(clipEvents(clip, 0, 120, true).map((e) => e.pitch)).toEqual([60]);
    expect(clipEvents(clip, 120, 960, true)).toHaveLength(0);
  });
  it('wiederholt den Clip im Loop', () => {
    const { clip } = setup();
    const ev = clipEvents(clip, 1920, 1920 + 1000, true);
    expect(ev.map((e) => e.tick)).toEqual([1920, 2880]);
  });
  it('spielt ohne Loop nur einmal', () => {
    const { clip } = setup();
    expect(clipEvents(clip, 1920, 4000, false)).toHaveLength(0);
  });
  it('kürzt Noten am Clip-Ende und ignoriert Noten dahinter', () => {
    const { clip } = setup();
    const ev = clipEvents(clip, 1800, 2000, true);
    // 64 wird am Ende gekürzt, 65 (hinter dem Ende) fehlt, 60 kommt aus dem nächsten Durchlauf.
    expect(ev.map((e) => e.pitch)).toEqual([64, 60]);
    expect(ev[0].duration).toBe(20);
  });
  it('erzeugt Metronom-Klicks mit Betonung', () => {
    const clicks = metronomeEvents([4, 4], 0, 1920);
    expect(clicks.map((c) => c.accent)).toEqual([true, false, false, false]);
    expect(metronomeEvents([6, 8], 0, 1440)).toHaveLength(6);
  });
  it('stoppt ohne Loop am Clip-Ende', () => {
    const { p, clip } = setup();
    const ev = collectEvents(p, { mode: 'clips', clipIds: [clip.id], loop: false }, 1800, 2400, true);
    expect(ev.filter((e) => e.kind === 'click')).toHaveLength(0);
  });
  it('spielt mehrere Clips, jeder mit eigener Schleifenlänge', () => {
    const { p, clip } = setup(); // 1 Takt
    const { clipId } = addInstrumentTrack(p, 'chip-square', 2);
    p.clips[clipId].notes = [createNote(40, 0, 120)];
    const state = { mode: 'clips' as const, clipIds: [clip.id, clipId], loop: true };
    const bass = (from: number, to: number) =>
      collectEvents(p, state, from, to, false).filter((e) => e.kind === 'note' && e.pitch === 40).map((e) => e.tick);
    expect(bass(0, 4 * 1920)).toEqual([0, 3840]);
    const melodyStarts = collectEvents(p, state, 0, 4 * 1920, false)
      .filter((e) => e.kind === 'note' && e.pitch === 60)
      .map((e) => e.tick);
    expect(melodyStarts).toEqual([0, 1920, 3840, 5760]);
  });
  it('endet ohne Loop mit dem längsten Clip', () => {
    const { p, clip } = setup();
    const { clipId } = addInstrumentTrack(p, 'chip-square', 3);
    expect(playbackEnd(p, { mode: 'clips', clipIds: [clip.id, clipId], loop: false })).toBe(3 * 1920);
  });
  it('wendet Swing nur auf Drum-Clips an', () => {
    const { clip } = setup();
    clip.notes = [createNote(36, 0, 120), createNote(42, 120, 120), createNote(42, 240, 120)];
    clip.swing = 1;
    expect(clipEvents(clip, 0, 1920, true).map((e) => e.tick)).toEqual([0, 120, 240]);
    clip.kind = 'drums';
    expect(clipEvents(clip, 0, 1920, true).map((e) => e.tick)).toEqual([0, 180, 240]);
    // Im zweiten Durchlauf ebenso
    expect(clipEvents(clip, 1920, 3840, true).map((e) => e.tick)).toEqual([1920, 2100, 2160]);
  });
  it('berechnet die Abspielkopf-Position', () => {
    expect(clipPosition(2000, 1920, true)).toBe(80);
    expect(clipPosition(2000, 1920, false)).toBe(1920);
  });
});

describe('Vorzähler-Versatz', () => {
  it('startet Clips erst nach dem Versatz, das Metronom sofort', () => {
    const p = structuredClone(createProject());
    const clip = Object.values(p.clips)[0];
    clip.length = 1920;
    clip.notes = [createNote(60, 0, 240)];
    const state = { mode: 'clips' as const, clipIds: [clip.id], loop: true, offset: 1920, forceClick: true };
    const ev = collectEvents(p, state, 0, 3840, false);
    expect(ev.filter((e) => e.kind === 'note').map((e) => e.tick)).toEqual([1920]);
    expect(ev.filter((e) => e.kind === 'click')).toHaveLength(8);
    expect(playbackEnd(p, { ...state, loop: false })).toBe(3840);
  });
});
