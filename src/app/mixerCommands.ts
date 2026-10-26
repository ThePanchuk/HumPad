import { effectDef, type EffectType } from '../model/effects';
import {
  addEffect,
  addFadeIn,
  addFadeOut,
  clearAutomation,
  moveEffect,
  removeEffect,
  setEffectParam,
  setMasterVolume,
  setTrackPan,
  setTrackVolume,
  toggleEffect,
} from '../model/ops/mixer';
import type { TrackId } from '../model/types';
import { projectStore, uiStore } from './singletons';

// Befehle des Mixers. Regler fassen schnelle Änderungen zu einem Undo-Schritt zusammen.

const ps = () => projectStore.getState();

const trackName = (id: TrackId) => ps().project.tracks.find((t) => t.id === id)?.name ?? 'Track';

export function setVolume(id: TrackId, db: number): void {
  ps().dispatch(`Volume ${trackName(id)}`, (p) => setTrackVolume(p, id, db), { coalesceKey: `vol-${id}` });
}

export function setPan(id: TrackId, pan: number): void {
  ps().dispatch(`Pan ${trackName(id)}`, (p) => setTrackPan(p, id, pan), { coalesceKey: `pan-${id}` });
}

export function setMaster(db: number): void {
  ps().dispatch('Master volume', (p) => setMasterVolume(p, db), { coalesceKey: 'master' });
}

export function insertEffect(id: TrackId, type: EffectType): void {
  ps().dispatch(`Insert ${effectDef(type)?.label ?? 'effect'}`, (p) => void addEffect(p, id, type));
}

export function deleteEffect(id: TrackId, effectId: string): void {
  ps().dispatch('Remove effect', (p) => removeEffect(p, id, effectId));
}

export function switchEffect(id: TrackId, effectId: string): void {
  ps().dispatch('Effect on/off', (p) => toggleEffect(p, id, effectId));
}

export function shiftEffect(id: TrackId, effectId: string, dir: -1 | 1): void {
  ps().dispatch('Move effect', (p) => moveEffect(p, id, effectId, dir));
}

export function setParam(id: TrackId, effectId: string, key: string, value: number): void {
  ps().dispatch('Adjust effect', (p) => setEffectParam(p, id, effectId, key, value), {
    coalesceKey: `fx-${effectId}-${key}`,
  });
}

export function fadeIn(id: TrackId, bars: number): void {
  ps().dispatch('Fade-In', (p) => addFadeIn(p, id, bars));
  uiStore.getState().set({ status: `Fade-in over ${bars} bar${bars === 1 ? '' : 's'} – visible in the timeline under “Volume”` });
}

export function fadeOut(id: TrackId, bars: number): void {
  ps().dispatch('Fade-Out', (p) => addFadeOut(p, id, bars));
  uiStore.getState().set({ status: `Fade-out over ${bars} bar${bars === 1 ? '' : 's'} – visible in the timeline under “Volume”` });
}

export function clearFades(id: TrackId): void {
  ps().dispatch('Clear volume automation', (p) => clearAutomation(p, id));
}
