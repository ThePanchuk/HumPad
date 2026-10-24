import { createNote, createProject } from './factory';
import { getPattern } from './drumPatterns';
import { placeClip } from './ops/arrangement';
import { patternNotes } from './ops/steps';
import { addDrumTrack, addInstrumentTrack } from './ops/tracks';
import type { Project } from './types';

/** Beispielprojekt für die Handy-Testversion: „Alle meine Entchen“ (Volkslied) mit Bass. */
export function createDemoProject(): Project {
  const p = createProject();
  p.name = 'Beispiel: Alle meine Entchen';
  p.bpm = 100;
  const melodyTrack = p.tracks[0];
  melodyTrack.name = 'Melodie';
  melodyTrack.instrument = { presetId: 'chip-pulse-25' };
  const melody = Object.values(p.clips)[0];
  const Q = 480;
  const tune: [number, number, number][] = [
    [60, 0, Q], [62, Q, Q], [64, 2 * Q, Q], [65, 3 * Q, Q],
    [67, 4 * Q, 2 * Q], [67, 6 * Q, 2 * Q],
    [69, 8 * Q, Q], [69, 9 * Q, Q], [69, 10 * Q, Q], [69, 11 * Q, Q],
    [67, 12 * Q, 4 * Q],
  ];
  melody.notes = tune.map(([pitch, start, dur]) => createNote(pitch, start, dur - 20));

  const { trackId, clipId } = addInstrumentTrack(p, 'electro-sub-bass', 4);
  const bassTrack = p.tracks.find((t) => t.id === trackId)!;
  bassTrack.name = 'Bass';
  p.clips[clipId].name = 'Bass 1';
  p.clips[clipId].notes = [36, 43, 41, 36].map((pitch, bar) => createNote(pitch, bar * 4 * Q, 4 * Q - 40, 0.9));

  const drums = addDrumTrack(p, 'kit-acoustic', 4);
  p.clips[drums.clipId].notes = patternNotes(getPattern('pop-rock')!, p.clips[drums.clipId].length, p.timeSig);

  // Zeitleiste: Beat und Bass laufen 8 Takte, die Melodie kommt zweimal
  const bar = 4 * Q;
  placeClip(p, drums.clipId, 0, 8 * bar);
  placeClip(p, clipId, 0, 8 * bar);
  placeClip(p, melody.id, 0);
  placeClip(p, melody.id, 4 * bar);
  p.loop = { enabled: true, start: 0, end: 8 * bar };
  return p;
}
