import { createId } from './ids';
import { ticksPerBar } from './time';
import type { Clip, Note, Project, TimeSignature, Track, TrackId } from './types';

export const TRACK_COLORS = ['#f5a524', '#4fb3ff', '#8be36f', '#ff6b9a', '#b18cff', '#3ee0c8', '#ff8a4c', '#e8e05a'];

export function createTrack(kind: Track['kind'], index: number, name?: string): Track {
  return {
    id: createId('t'),
    name: name ?? (kind === 'drums' ? `Drums ${index + 1}` : `Spur ${index + 1}`),
    color: TRACK_COLORS[index % TRACK_COLORS.length],
    kind,
    instrument: { presetId: kind === 'drums' ? 'kit-808' : 'basic-synth' },
    effects: [],
    volumeDb: 0,
    pan: 0,
    mute: false,
    solo: false,
    automation: { volume: [] },
  };
}

export function createClip(track: Track, bars: number, timeSig: TimeSignature, name?: string): Clip {
  return {
    id: createId('c'),
    name: name ?? 'Clip 1',
    color: track.color,
    trackId: track.id,
    kind: track.kind === 'drums' ? 'drums' : 'notes',
    length: bars * ticksPerBar(timeSig),
    notes: [],
  };
}

export function createNote(pitch: number, start: number, duration: number, velocity = 0.8): Note {
  return { id: createId('n'), pitch, start, duration, velocity };
}

/** Leeres Projekt mit einer Synth-Spur und einem 4-Takt-Clip. */
export function createProject(): Project {
  const timeSig: TimeSignature = [4, 4];
  const track = createTrack('instrument', 0, 'Synth');
  const clip = createClip(track, 4, timeSig, 'Melodie 1');
  return {
    version: 1,
    name: 'Neues Projekt',
    bpm: 110,
    timeSig,
    key: { root: 0, scale: 'major' },
    tracks: [track],
    clips: { [clip.id]: clip },
    arrangement: [],
    pads: [],
    loop: { enabled: true, start: 0, end: clip.length },
    master: { volumeDb: 0 },
  };
}

export function firstClipOfTrack(project: Project, trackId: TrackId): Clip | undefined {
  return Object.values(project.clips).find((c) => c.trackId === trackId);
}
