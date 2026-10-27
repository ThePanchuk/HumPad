import * as arr from '../app/arrangeCommands';
import { closeSnapshots, snapshotStore } from '../app/autosave';
import { closeExport, exportStore } from '../app/exportCommands';
import * as pads from '../app/padCommands';
import * as cmd from '../app/commands';
import { uiStore } from '../app/singletons';
import { dialogStore } from './common/dialog';
import { auditionTake, closeRecordDialog, finishRecording, openRecordDialog, recordStore, startRecording } from '../app/recording';

/** Im Aufnahme-Dialog: Leertaste startet/stoppt (in der Prüfansicht: Noten + Aufnahme anhören), Escape bricht ab. */
function handleRecordKeys(e: KeyboardEvent): void {
  const phase = recordStore.getState().phase;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeRecordDialog();
  } else if (e.key === ' ' && !isTypingTarget(e.target)) {
    e.preventDefault();
    if (phase === 'setup') void startRecording();
    else if (phase === 'recording') void finishRecording();
    else if (phase === 'review') void auditionTake('both');
  }
}

// Zentrale Tastaturkürzel. Solange ein Eingabefeld den Fokus hat, wird nichts abgefangen.

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'color'].includes(target.type);
  }
  return false;
}

export function installKeyboard(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (dialogStore.getState().current) return;
    if (exportStore.getState().open || snapshotStore.getState().open) {
      if (e.key === 'Escape') {
        closeExport();
        closeSnapshots();
      }
      return;
    }
    if (recordStore.getState().open) {
      handleRecordKeys(e);
      return;
    }
    if (isTypingTarget(e.target)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    let handled = true;

    if (uiStore.getState().view === 'pads' && !ctrl && handlePadKeys(e)) {
      e.preventDefault();
      return;
    }
    if (uiStore.getState().view === 'timeline' && handleTimelineKeys(e, ctrl, k)) {
      e.preventDefault();
      return;
    }
    if (ctrl) {
      if (k === 'z' && !e.shiftKey) cmd.undo();
      else if (k === 'y' || (k === 'z' && e.shiftKey)) cmd.redo();
      else if (k === 's') void cmd.saveProject(e.shiftKey);
      else if (k === 'o') void cmd.openProject();
      else if (k === 'a') cmd.selectAll();
      else if (k === 'c') cmd.copySelection();
      else if (k === 'x') cmd.cutSelection();
      else if (k === 'v') cmd.paste();
      else if (k === 'd') cmd.duplicateSelection();
      else handled = false;
    } else {
      switch (e.key) {
        case ' ':
          void cmd.togglePlay();
          break;
        case 'Delete':
        case 'Backspace':
          cmd.deleteSelection();
          break;
        case 'Escape':
          cmd.clearSelection();
          break;
        case 'ArrowUp':
          cmd.nudgeSelection(0, e.shiftKey ? 12 : 1);
          break;
        case 'ArrowDown':
          cmd.nudgeSelection(0, e.shiftKey ? -12 : -1);
          break;
        case 'ArrowLeft':
          cmd.nudgeByGrid(-1, e.shiftKey);
          break;
        case 'ArrowRight':
          cmd.nudgeByGrid(1, e.shiftKey);
          break;
        default:
          handled = handleLetter(k);
      }
    }
    if (handled) e.preventDefault();
  };

  // Geklickte Buttons verlieren den Fokus, damit die Leertaste nicht den Button erneut auslöst.
  const onPointerUp = () => {
    const a = document.activeElement;
    if (a instanceof HTMLButtonElement) a.blur();
  };

  // Nach einer Auswahl im Dropdown den Fokus abgeben, damit Kürzel wieder greifen.
  const onChange = (e: Event) => {
    if (e.target instanceof HTMLSelectElement) e.target.blur();
  };

  window.addEventListener('keydown', onKey);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('change', onChange);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('change', onChange);
  };
}

/** Pads: Ziffernreihe und Ziffernblock 1–9, 0; Bild auf/ab = Bank; Esc = alle stoppen. */
function handlePadKeys(e: KeyboardEvent): boolean {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (m) {
    if (!e.repeat) pads.togglePadKey(Number(m[1]));
    return true;
  }
  if (e.key === 'PageDown') pads.setBank(uiStore.getState().padBank + 1);
  else if (e.key === 'PageUp') pads.setBank(uiStore.getState().padBank - 1);
  else if (e.key === 'Escape') pads.stopAllPads();
  else return false;
  return true;
}

/** Zeitleiste: Auswahl löschen, duplizieren, alles wählen. */
function handleTimelineKeys(e: KeyboardEvent, ctrl: boolean, k: string): boolean {
  if (ctrl && k === 'a') arr.selectAllPlacements();
  else if (ctrl && k === 'd') arr.duplicateSelectedPlacements();
  else if (!ctrl && (e.key === 'Delete' || e.key === 'Backspace')) arr.deleteSelectedPlacements();
  else if (!ctrl && e.key === 'Escape') uiStore.getState().set({ arrSelection: new Set() });
  else return false;
  return true;
}

function handleLetter(k: string): boolean {
  const ui = uiStore.getState();
  switch (k) {
    case 'b':
      ui.set({ tool: 'draw' });
      return true;
    case 'v':
      ui.set({ tool: 'select' });
      return true;
    case 'q':
      cmd.quantize();
      return true;
    case 'r':
      openRecordDialog();
      return true;
    case 'z':
      cmd.setView('timeline');
      return true;
    case 'e':
      cmd.setView('clip');
      return true;
    case 'x':
      cmd.setView('mixer');
      return true;
    case 'p':
      cmd.setView('pads');
      return true;
    case 'l':
      cmd.toggleLoop();
      return true;
    case 'm':
      cmd.toggleMetronome();
      return true;
    case 'f':
      cmd.toggleFollow();
      return true;
    case 'h':
      cmd.togglePreview();
      return true;
    case '+':
      ui.set({ zoomX: Math.min(960, ui.zoomX * 1.25) });
      return true;
    case '-':
      ui.set({ zoomX: Math.max(12, ui.zoomX / 1.25) });
      return true;
  }
  return false;
}
