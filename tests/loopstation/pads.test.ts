import { describe, expect, it } from 'vitest';
import {
  applyBoundary,
  createPadRuntime,
  nextBoundary,
  padClipPosition,
  padEvents,
  performanceToPlacements,
  requestStopAll,
  requestToggle,
} from '../../src/loopstation/padLogic';
import { createNote, createProject } from '../../src/model/factory';
import { addClip } from '../../src/model/ops/arrangement';
import { padList, setPadMode } from '../../src/model/ops/pads';
import { addDrumTrack } from '../../src/model/ops/tracks';
import { parseProject } from '../../src/model/schema';
import type { Project } from '../../src/model/types';

const BAR = 1920;

/** Projekt mit 1-Takt-Melodie (Ton bei 0 und 960) und 2-Takt-Beat (Kick bei 0). */
function setup() {
  const p: Project = structuredClone(createProject());
  const melody = Object.values(p.clips)[0];
  melody.length = BAR;
  melody.notes = [createNote(60, 0, 240), createNote(64, 960, 240)];
  const { clipId: beatId } = addDrumTrack(p, 'kit-808', 2);
  p.clips[beatId].notes = [createNote(36, 0, 120)];
  return { p, melody, beatId };
}

describe('Pad-Liste', () => {
  it('legt jeden Clip auf ein eigenes Pad, zunächst nach Spuren geordnet', () => {
    const { p, melody, beatId } = setup();
    expect(padList(p).map((s) => s.clipId)).toEqual([melody.id, beatId]);
    const extra = addClip(p, melody.trackId, 1);
    expect(padList(p).map((s) => s.clipId)).toEqual([melody.id, extra, beatId]);
  });
  it('hängt neue Clips hinten an, sobald die Belegung gespeichert ist (freies Pad)', () => {
    const { p, melody, beatId } = setup();
    setPadMode(p, melody.id, 'start'); // schreibt die Belegung fest
    const extra = addClip(p, melody.trackId, 1);
    expect(padList(p).map((s) => s.clipId)).toEqual([melody.id, beatId, extra]);
  });
  it('merkt sich Startmodi und übersteht Speichern/Laden', () => {
    const { p, beatId } = setup();
    setPadMode(p, beatId, 'sync');
    expect(padList(p).find((s) => s.clipId === beatId)?.mode).toBe('sync');
    expect(parseProject(JSON.parse(JSON.stringify(p))).pads).toEqual(p.pads);
  });
  it('liest das alte Pad-Format (Clip-IDs)', () => {
    const { p, melody } = setup();
    const json = JSON.parse(JSON.stringify(p));
    json.pads = [melody.id, null];
    expect(parseProject(json).pads).toEqual([{ clipId: melody.id, mode: 'start' }]);
  });
});

describe('Quantisierter Start und Stopp', () => {
  it('führt Wünsche erst an der Taktgrenze aus', () => {
    const { melody } = setup();
    const rt = createPadRuntime();
    expect(requestToggle(rt, melody.id, 'start')).toBe('start');
    expect(rt.active.size).toBe(0);
    expect(nextBoundary(2500, BAR)).toBe(3840);
    expect(nextBoundary(3840, BAR)).toBe(3840);
    const { started } = applyBoundary(rt, 3840);
    expect(started.map((s) => s.startTick)).toEqual([3840]);
    expect(requestToggle(rt, melody.id, 'start')).toBe('stop');
    expect(rt.active.size).toBe(1); // läuft bis zur nächsten Grenze weiter
    applyBoundary(rt, 5760);
    expect(rt.active.size).toBe(0);
  });
  it('nimmt einen wartenden Wunsch durch erneutes Drücken zurück', () => {
    const { melody } = setup();
    const rt = createPadRuntime();
    requestToggle(rt, melody.id, 'start');
    expect(requestToggle(rt, melody.id, 'start')).toBe('cancel');
    applyBoundary(rt, BAR);
    expect(rt.active.size).toBe(0);
  });
  it('stoppt alle zum nächsten Takt', () => {
    const { melody, beatId } = setup();
    const rt = createPadRuntime();
    requestToggle(rt, melody.id, 'start');
    requestToggle(rt, beatId, 'sync');
    applyBoundary(rt, 0);
    requestStopAll(rt);
    expect(rt.active.size).toBe(2);
    applyBoundary(rt, BAR);
    expect(rt.active.size).toBe(0);
  });
});

describe('Startmodi und Schleifenlängen', () => {
  it('„Von vorn“ beginnt beim Start am Clip-Anfang', () => {
    const { p, beatId } = setup();
    const rt = createPadRuntime();
    requestToggle(rt, beatId, 'start');
    applyBoundary(rt, 3 * BAR); // Start in Takt 4
    expect(padClipPosition(rt.active.get(beatId)!, 2 * BAR, 3 * BAR)).toBe(0);
    // 2-Takt-Beat: Kick bei Takt 4, 6, 8 …
    expect(padEvents(p, rt, 0, 8 * BAR).map((e) => e.tick / BAR)).toEqual([3, 5, 7]);
  });
  it('„Synchron“ setzt dort ein, wo der Clip seit Takt 1 wäre', () => {
    const { p, beatId } = setup();
    const rt = createPadRuntime();
    requestToggle(rt, beatId, 'sync');
    applyBoundary(rt, 3 * BAR); // Start in Takt 4 = zweite Hälfte des 2-Takt-Clips
    expect(padClipPosition(rt.active.get(beatId)!, 2 * BAR, 3 * BAR)).toBe(BAR);
    expect(padEvents(p, rt, 0, 8 * BAR).map((e) => e.tick / BAR)).toEqual([4, 6]);
  });
  it('jeder Clip wiederholt sich nach seiner eigenen Länge', () => {
    const { p, melody, beatId } = setup();
    const rt = createPadRuntime();
    requestToggle(rt, melody.id, 'start');
    requestToggle(rt, beatId, 'start');
    applyBoundary(rt, 0);
    const ev = padEvents(p, rt, 0, 4 * BAR);
    expect(ev.filter((e) => e.pitch === 60).map((e) => e.tick / BAR)).toEqual([0, 1, 2, 3]);
    expect(ev.filter((e) => e.pitch === 36).map((e) => e.tick / BAR)).toEqual([0, 2]);
  });
  it('liefert vor dem Start nichts und nur Fenster-Ereignisse', () => {
    const { p, melody } = setup();
    const rt = createPadRuntime();
    requestToggle(rt, melody.id, 'start');
    applyBoundary(rt, BAR);
    expect(padEvents(p, rt, 0, BAR)).toHaveLength(0);
    expect(padEvents(p, rt, BAR + 900, BAR + 1000).map((e) => e.pitch)).toEqual([64]);
  });
});

describe('Performance → Arrangement', () => {
  it('macht aus Pad-Laufzeiten Platzierungen mit passendem Versatz', () => {
    const { melody, beatId } = setup();
    const len = (id: string) => (id === beatId ? 2 * BAR : BAR);
    const beatSync = { clipId: beatId, mode: 'sync' as const, startTick: 0 };
    const mel = { clipId: melody.id, mode: 'start' as const, startTick: 5 * BAR };
    // Aufnahme von Takt 4 bis 10; Beat lief schon (synchron), Melodie startet in Takt 6, stoppt in Takt 8
    const placements = performanceToPlacements(
      [beatSync],
      [
        { tick: 5 * BAR, type: 'start', pad: mel },
        { tick: 7 * BAR, type: 'stop', pad: mel },
      ],
      3 * BAR,
      9 * BAR,
      len,
      16 * BAR,
    );
    expect(placements).toEqual([
      // Beat ab Song-Takt 17: lief synchron, bei Takt 4 war er in der zweiten Hälfte
      { clipId: beatId, start: 16 * BAR, offset: BAR, length: 6 * BAR },
      { clipId: melody.id, start: 18 * BAR, offset: 0, length: 2 * BAR },
    ]);
  });
});
