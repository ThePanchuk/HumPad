import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GridId } from '../model/time';
import type { ClipId, NoteId, PlacementId, Tick, TrackId } from '../model/types';

// Ansichtszustand – nicht Teil des Projekts, nicht im Undo.

export type PianoTool = 'draw' | 'select';
export type ArrTool = 'pointer' | 'stretch' | 'cut' | 'trim' | 'erase';
export type ArrGrid = 'bar' | '1/4' | '1/8' | '1/16';
export type View = 'timeline' | 'clip' | 'mixer' | 'pads';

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
  /** Tonhöhenkurve gesummter Clips hinter den Noten zeigen. */
  showPitchCurve: boolean;
  metronome: boolean;
  /** Ansicht scrollt beim Abspielen automatisch mit dem Abspielkopf mit. */
  followPlayhead: boolean;
  /** Vorhören beim Setzen/Verschieben von Noten, auf der Klaviatur und bei der Klangwahl. Aus: nur die Wiedergabe klingt. */
  previewSounds: boolean;
  /** Beim Abspielen alle Spuren hören statt nur der aktiven. */
  playAll: boolean;
  /** Pixel pro Viertelnote. */
  zoomX: number;
  /** Zeilenhöhe in Pixeln. */
  zoomY: number;
  /** Zuletzt gezeichnete Notenlänge (Ticks) – neue Noten übernehmen sie. */
  lastNoteLength: number;
  status: string;
  /** Hauptansicht: Zeitleiste (Arrangement) oder Clip-Editor (Piano-Roll/Step-Sequencer). */
  view: View;
  arrTool: ArrTool;
  arrGrid: ArrGrid;
  /** Strecken/Stauchen rastet auf ganze Takte ein. */
  stretchBars: boolean;
  /** Zeitleiste: Pixel pro Viertelnote. */
  arrZoom: number;
  arrSelection: Set<PlacementId>;
  /** Startmarke der Zeitleiste (Song-Tick). */
  arrStart: Tick;
  /** Zuletzt gewählter Clip je Spur – wird beim Klicken in die Spur gesetzt. */
  trackClip: Record<TrackId, ClipId>;
  /** Zeitleiste zeigt und bearbeitet die Lautstärke-Kurven statt der Clips. */
  showAutomation: boolean;
  /** Loopstation: angezeigte Pad-Bank (je 10 Pads). */
  padBank: number;
  /** Schmale Bildschirme: Seitenleiste als ausklappbares Menü. */
  sidebarOpen: boolean;

  set(partial: Partial<Omit<UiState, 'set'>>): void;
}

export type UiStore = StoreApi<UiState>;

/** Finger statt Maus: größere Zeilen und Noten zum besseren Treffen. */
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const FOLLOW_KEY = 'humpad.followPlayhead';
export const PREVIEW_KEY = 'humpad.previewSounds';

/** Schalter wie „Mitlaufen“ und „Vorhören“ werden pro Browser gemerkt (Standard: an). */
function loadFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

export function saveFlag(key: string, on: boolean): void {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // ohne Speicher gilt die Einstellung nur bis zum Neuladen
  }
}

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
    showPitchCurve: true,
    metronome: false,
    followPlayhead: loadFlag(FOLLOW_KEY),
    previewSounds: loadFlag(PREVIEW_KEY),
    playAll: true,
    zoomX: coarse ? 140 : 96,
    zoomY: coarse ? 24 : 16,
    lastNoteLength: 240,
    status: '',
    sidebarOpen: false,
    view: 'clip',
    arrTool: 'pointer',
    arrGrid: 'bar',
    stretchBars: true,
    arrZoom: coarse ? 20 : 24,
    arrSelection: new Set(),
    arrStart: 0,
    trackClip: {},
    showAutomation: false,
    padBank: 0,
    set: (partial) => set(partial),
  }));
}
