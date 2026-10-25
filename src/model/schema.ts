import { SCALES } from './scales';
import type { Clip, Note, Placement, Project, Track } from './types';

// Prüft geladene Projektdateien. Bewusst ohne Schema-Bibliothek: kleine,
// lesbare Prüfungen mit deutschen Fehlermeldungen.

export class ProjectFormatError extends Error {}

type Obj = Record<string, unknown>;

function fail(path: string, msg: string): never {
  throw new ProjectFormatError(`${path}: ${msg}`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'Objekt erwartet');
  return v as Obj;
}

function num(v: unknown, path: string, min = -Infinity, max = Infinity): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'Zahl erwartet');
  if (v < min || v > max) fail(path, `Wert ${v} außerhalb ${min}…${max}`);
  return v;
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string') fail(path, 'Text erwartet');
  return v;
}

function bool(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') fail(path, 'Wahr/Falsch erwartet');
  return v;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'Liste erwartet');
  return v;
}

function parseNote(v: unknown, path: string): Note {
  const o = obj(v, path);
  return {
    id: str(o.id, `${path}.id`),
    pitch: num(o.pitch, `${path}.pitch`, 0, 127),
    start: num(o.start, `${path}.start`, 0),
    duration: num(o.duration, `${path}.duration`, 1),
    velocity: num(o.velocity, `${path}.velocity`, 0, 1),
  };
}

function parseClip(v: unknown, path: string): Clip {
  const o = obj(v, path);
  const kind = str(o.kind, `${path}.kind`);
  if (kind !== 'notes' && kind !== 'drums') fail(`${path}.kind`, `unbekannt: ${kind}`);
  const clip: Clip = {
    id: str(o.id, `${path}.id`),
    name: str(o.name, `${path}.name`),
    color: str(o.color, `${path}.color`),
    trackId: str(o.trackId, `${path}.trackId`),
    kind,
    length: num(o.length, `${path}.length`, 1),
    notes: arr(o.notes, `${path}.notes`).map((n, i) => parseNote(n, `${path}.notes[${i}]`)),
  };
  if (o.swing !== undefined) clip.swing = num(o.swing, `${path}.swing`, 0, 1);
  if (o.pitchCurve !== undefined) {
    clip.pitchCurve = arr(o.pitchCurve, `${path}.pitchCurve`).map((p, i) => {
      const po = obj(p, `${path}.pitchCurve[${i}]`);
      return {
        tick: num(po.tick, `${path}.pitchCurve[${i}].tick`),
        midi: po.midi === null ? null : num(po.midi, `${path}.pitchCurve[${i}].midi`),
        clarity: num(po.clarity, `${path}.pitchCurve[${i}].clarity`),
      };
    });
  }
  return clip;
}

function parseTrack(v: unknown, path: string): Track {
  const o = obj(v, path);
  const kind = str(o.kind, `${path}.kind`);
  if (kind !== 'instrument' && kind !== 'drums') fail(`${path}.kind`, `unbekannt: ${kind}`);
  const inst = obj(o.instrument, `${path}.instrument`);
  const automation = obj(o.automation, `${path}.automation`);
  return {
    id: str(o.id, `${path}.id`),
    name: str(o.name, `${path}.name`),
    color: str(o.color, `${path}.color`),
    kind,
    instrument: {
      presetId: str(inst.presetId, `${path}.instrument.presetId`),
      ...(inst.params !== undefined ? { params: obj(inst.params, `${path}.instrument.params`) as Record<string, number> } : {}),
    },
    effects: arr(o.effects, `${path}.effects`).map((e, i) => {
      const eo = obj(e, `${path}.effects[${i}]`);
      return {
        id: str(eo.id, `${path}.effects[${i}].id`),
        type: str(eo.type, `${path}.effects[${i}].type`),
        enabled: bool(eo.enabled, `${path}.effects[${i}].enabled`),
        params: obj(eo.params, `${path}.effects[${i}].params`) as Record<string, number>,
      };
    }),
    volumeDb: num(o.volumeDb, `${path}.volumeDb`, -100, 12),
    pan: num(o.pan, `${path}.pan`, -1, 1),
    mute: bool(o.mute, `${path}.mute`),
    solo: bool(o.solo, `${path}.solo`),
    automation: {
      volume: arr(automation.volume, `${path}.automation.volume`).map((p, i) => {
        const po = obj(p, `${path}.automation.volume[${i}]`);
        return { tick: num(po.tick, 'tick', 0), gain: num(po.gain, 'gain', 0, 1) };
      }),
    },
  };
}

function parsePlacement(v: unknown, path: string): Placement {
  const o = obj(v, path);
  return {
    id: str(o.id, `${path}.id`),
    clipId: str(o.clipId, `${path}.clipId`),
    start: num(o.start, `${path}.start`, 0),
    offset: num(o.offset, `${path}.offset`, 0),
    length: num(o.length, `${path}.length`, 1),
  };
}

/** Wandelt geladenes JSON in ein gültiges Projekt um oder wirft ProjectFormatError. */
export function parseProject(json: unknown): Project {
  const o = obj(json, 'Projekt');
  const version = num(o.version, 'version');
  if (version !== 1) fail('version', `Version ${version} wird nicht unterstützt`);
  const ts = arr(o.timeSig, 'timeSig');
  const key = obj(o.key, 'key');
  const scale = str(key.scale, 'key.scale');
  if (!(scale in SCALES)) fail('key.scale', `unbekannte Tonleiter ${scale}`);
  const loop = obj(o.loop, 'loop');
  const master = obj(o.master, 'master');

  const tracks = arr(o.tracks, 'tracks').map((t, i) => parseTrack(t, `tracks[${i}]`));
  const clipsObj = obj(o.clips, 'clips');
  const clips: Record<string, Clip> = {};
  for (const [id, c] of Object.entries(clipsObj)) {
    const clip = parseClip(c, `clips.${id}`);
    if (clip.id !== id) fail(`clips.${id}`, 'ID passt nicht zum Schlüssel');
    if (!tracks.some((t) => t.id === clip.trackId)) fail(`clips.${id}.trackId`, 'Spur existiert nicht');
    clips[id] = clip;
  }
  const arrangement = arr(o.arrangement, 'arrangement').map((p, i) => parsePlacement(p, `arrangement[${i}]`));
  for (const p of arrangement) if (!clips[p.clipId]) fail('arrangement', `Clip ${p.clipId} existiert nicht`);
  // Ältere Dateien speichern Pads als Clip-IDs (oder null) – werden umgewandelt.
  const pads: Project['pads'] = [];
  arr(o.pads, 'pads').forEach((p, i) => {
    if (p === null) return;
    const slot = typeof p === 'string' ? { clipId: p, mode: 'start' } : obj(p, `pads[${i}]`);
    const clipId = str(slot.clipId, `pads[${i}].clipId`);
    const mode = str(slot.mode, `pads[${i}].mode`);
    if (mode !== 'start' && mode !== 'sync') fail(`pads[${i}].mode`, `unbekannt: ${mode}`);
    if (!clips[clipId]) fail(`pads[${i}]`, `Clip ${clipId} existiert nicht`);
    pads.push({ clipId, mode });
  });

  return {
    version: 1,
    name: str(o.name, 'name'),
    bpm: num(o.bpm, 'bpm', 20, 300),
    timeSig: [num(ts[0], 'timeSig[0]', 1, 32), num(ts[1], 'timeSig[1]', 1, 32)],
    key: { root: num(key.root, 'key.root', 0, 11), scale: scale as Project['key']['scale'] },
    tracks,
    clips,
    arrangement,
    pads,
    loop: {
      enabled: bool(loop.enabled, 'loop.enabled'),
      start: num(loop.start, 'loop.start', 0),
      end: num(loop.end, 'loop.end', 0),
    },
    master: { volumeDb: num(master.volumeDb, 'master.volumeDb', -100, 12) },
  };
}
