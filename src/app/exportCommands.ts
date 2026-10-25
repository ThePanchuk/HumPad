import { createStore } from 'zustand/vanilla';
import { exportMidiBytes, exportRange } from '../export/midi';
import { encodeMp3, renderSong } from '../export/render';
import { encodeWav } from '../export/wav';
import { ticksToSeconds } from '../model/time';
import { safeName, saveBinaryFile } from '../persistence/fileio';
import { engine, projectStore, uiStore } from './singletons';

// Export: WAV (Offline-Rendering), MP3 (LAME), MIDI. Zustand des Export-Dialogs.

export type ExportFormat = 'wav16' | 'wav24' | 'mp3-128' | 'mp3-192' | 'mp3-320' | 'midi';

export const FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: 'wav16', label: 'WAV 16 Bit', hint: 'Unkomprimiert, CD-Qualität – für alles geeignet' },
  { id: 'wav24', label: 'WAV 24 Bit', hint: 'Unkomprimiert, mehr Reserve zum Weiterbearbeiten' },
  { id: 'mp3-128', label: 'MP3 128 kbit/s', hint: 'Klein, gut zum Verschicken' },
  { id: 'mp3-192', label: 'MP3 192 kbit/s', hint: 'Guter Kompromiss' },
  { id: 'mp3-320', label: 'MP3 320 kbit/s', hint: 'Beste MP3-Qualität' },
  { id: 'midi', label: 'MIDI', hint: 'Nur Noten – zum Weiterbearbeiten in anderen Programmen (Drums auf Kanal 10)' },
];

export interface ExportState {
  open: boolean;
  format: ExportFormat;
  range: 'song' | 'loop';
  phase: 'idle' | 'rendering' | 'encoding' | 'saving';
  progress: number;
  error: string | null;
  set(partial: Partial<Omit<ExportState, 'set'>>): void;
}

export const exportStore = createStore<ExportState>()((set) => ({
  open: false,
  format: 'wav16',
  range: 'song',
  phase: 'idle',
  progress: 0,
  error: null,
  set: (partial) => set(partial),
}));

const es = () => exportStore.getState();

export function openExport(): void {
  const p = projectStore.getState().project;
  es().set({ open: true, error: null, phase: 'idle', range: p.loop.enabled && !p.arrangement.length ? 'loop' : es().range });
}

export function closeExport(): void {
  if (es().phase !== 'idle') return;
  es().set({ open: false });
}

/** Länge des gewählten Bereichs in Sekunden (oder null, wenn nichts zu exportieren ist). */
export function exportSeconds(): number | null {
  const p = projectStore.getState().project;
  const r = exportRange(p, es().range);
  return r ? ticksToSeconds(r.end - r.start, p.bpm) : null;
}

export async function runExport(): Promise<void> {
  const p = projectStore.getState().project;
  const { format, range: which } = es();
  const range = exportRange(p, which);
  if (!range) {
    es().set({
      error:
        which === 'song'
          ? 'Die Zeitleiste ist leer. Lege zuerst Clips in die Zeitleiste – oder exportiere den Loop-Bereich.'
          : 'Es ist kein Loop-Bereich gesetzt.',
    });
    return;
  }
  if (p.arrangement.length === 0) {
    es().set({ error: 'Die Zeitleiste ist leer – im Loop-Bereich liegt nichts zum Exportieren.' });
    return;
  }
  engine.stop();
  const base = safeName(p.name);
  try {
    let name: string | null;
    if (format === 'midi') {
      es().set({ phase: 'saving', error: null });
      name = await saveBinaryFile(`${base}.mid`, exportMidiBytes(p, range), 'audio/midi', 'MIDI-Datei');
    } else {
      es().set({ phase: 'rendering', progress: 0, error: null });
      await new Promise((r) => setTimeout(r, 30)); // Anzeige zuerst zeichnen
      const rendered = await renderSong(p, range);
      if (format.startsWith('wav')) {
        es().set({ phase: 'saving' });
        const wav = encodeWav(rendered.channels, rendered.sampleRate, format === 'wav24' ? 24 : 16);
        name = await saveBinaryFile(`${base}.wav`, wav, 'audio/wav', 'WAV-Datei');
      } else {
        es().set({ phase: 'encoding', progress: 0 });
        const kbps = Number(format.split('-')[1]);
        const mp3 = await encodeMp3(rendered, kbps, (share) => es().set({ progress: share }));
        es().set({ phase: 'saving' });
        name = await saveBinaryFile(`${base}.mp3`, mp3, 'audio/mpeg', 'MP3-Datei');
      }
    }
    es().set({ phase: 'idle' });
    if (name) {
      es().set({ open: false });
      uiStore.getState().set({ status: `Exportiert: ${name}` });
    }
  } catch (e) {
    es().set({ phase: 'idle', error: `Export fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` });
  }
}
