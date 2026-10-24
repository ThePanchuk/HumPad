import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GridId } from '../model/time';
import type { ClipId, NoteId, TrackId } from '../model/types';

// Ansichtszustand – nicht Teil des Projekts, nicht im Undo.

export type PianoTool = 'draw' | 'select';

export interface UiState {
  activeTrackId: TrackId | null;
  activeClipId: ClipId | null;
  selection: Set<NoteId>;
  tool: PianoTool;
  grid: GridId;
  snap: boolean;
  quantizeStrength: number; // 0–1
  quantizeEnds: boolean;
  showScale: boolean;
  metronome: boolean;
  /** Beim Abspielen alle Spuren hören statt nur der aktiven. */
  playAll: boolean;
  /** Pixel pro Viertelnote. */
  zoomX: number;
  /** Zeilenhöhe in Pixeln. */
  zoomY: number;
  /** Zuletzt gezeichnete Notenlänge (Ticks) – neue Noten übernehmen sie. */
  lastNoteLength: number;
  status: string;

  set(partial: Partial<Omit<UiState, 'set'>>): void;
}

export type UiStore = StoreApi<UiState>;

export function createUiStore(): UiStore {
  return createStore<UiState>()((set) => ({
    activeTrackId: null,
    activeClipId: null,
    selection: new Set(),
    tool: 'draw',
    grid: '1/16',
    snap: true,
    quantizeStrength: 1,
    quantizeEnds: false,
    showScale: true,
    metronome: false,
    playAll: true,
    zoomX: 96,
    zoomY: 16,
    lastNoteLength: 240,
    status: '',
    set: (partial) => set(partial),
  }));
}
