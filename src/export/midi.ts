import { Midi } from '@tonejs/midi';
import { arrangementEnd, arrangementEvents } from '../model/ops/arrangement';
import { ticksPerBar } from '../model/time';
import type { Project, Tick } from '../model/types';

// MIDI-Export: eine Spur pro Instrument, Drums auf Kanal 10 (GM-Nummern stimmen schon).
// HumPad und MIDI rechnen beide mit 480 Ticks pro Viertel.

export interface ExportRange {
  start: Tick;
  end: Tick;
}

/** Bereich für den Export: ganzer Song (bis zum Ende der letzten Platzierung) oder Loop-Bereich. */
export function exportRange(p: Project, which: 'song' | 'loop'): ExportRange | null {
  if (which === 'loop') {
    return p.loop.end > p.loop.start ? { start: p.loop.start, end: p.loop.end } : null;
  }
  const end = arrangementEnd(p);
  if (end <= 0) return null;
  const bar = ticksPerBar(p.timeSig);
  return { start: 0, end: Math.ceil(end / bar) * bar };
}

/** General-MIDI-Programm je Klangfarbe (für andere Programme beim Öffnen). */
const GM_PROGRAM: Record<string, number> = {
  'basic-synth': 81, // Lead 2 (Sägezahn)
  'electro-saw-lead': 81,
  'electro-fm': 4, // E-Piano 1
  'electro-sub-bass': 38, // Synth Bass 1
  'electro-pad': 89, // Pad 2 (warm)
  'classic-piano': 0,
  'classic-strings': 48,
  'classic-flute': 73,
  'chip-pulse-12': 80, // Lead 1 (Rechteck)
  'chip-pulse-25': 80,
  'chip-square': 80,
  'chip-triangle': 38,
  'chip-noise': 122, // Meeresrauschen – näher kommt GM nicht
};

/** Spuren, die man hört: stumme raus, bei Solo nur die Solo-Spuren. */
function audibleTrackIds(p: Project): Set<string> {
  const solo = p.tracks.some((t) => t.solo);
  return new Set(p.tracks.filter((t) => !t.mute && (!solo || t.solo)).map((t) => t.id));
}

export function buildMidi(p: Project, range: ExportRange): Midi {
  const midi = new Midi();
  midi.name = p.name;
  midi.header.setTempo(p.bpm);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [p.timeSig[0], p.timeSig[1]] });
  midi.header.update();
  const audible = audibleTrackIds(p);
  const events = arrangementEvents(p, range.start, range.end);
  let melodicChannel = 0;
  for (const t of p.tracks) {
    if (!audible.has(t.id)) continue;
    const notes = events.filter((e) => e.trackId === t.id);
    if (notes.length === 0) continue;
    const track = midi.addTrack();
    track.name = t.name;
    if (t.kind === 'drums') {
      track.channel = 9;
    } else {
      track.channel = melodicChannel;
      melodicChannel = melodicChannel === 8 ? 10 : (melodicChannel + 1) % 16; // Kanal 10 (Index 9) bleibt den Drums
      track.instrument.number = GM_PROGRAM[t.instrument.presetId] ?? 0;
    }
    for (const n of notes) {
      track.addNote({
        midi: n.pitch,
        ticks: n.tick - range.start,
        durationTicks: Math.max(1, Math.min(n.duration, range.end - n.tick)),
        velocity: n.velocity,
      });
    }
  }
  return midi;
}

export function exportMidiBytes(p: Project, range: ExportRange): Uint8Array {
  return buildMidi(p, range).toArray();
}
