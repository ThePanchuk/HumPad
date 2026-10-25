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

const trackName = (id: TrackId) => ps().project.tracks.find((t) => t.id === id)?.name ?? 'Spur';

export function setVolume(id: TrackId, db: number): void {
  ps().dispatch(`Lautstärke ${trackName(id)}`, (p) => setTrackVolume(p, id, db), { coalesceKey: `vol-${id}` });
}

export function setPan(id: TrackId, pan: number): void {
  ps().dispatch(`Panorama ${trackName(id)}`, (p) => setTrackPan(p, id, pan), { coalesceKey: `pan-${id}` });
}

export function setMaster(db: number): void {
  ps().dispatch('Master-Lautstärke', (p) => setMasterVolume(p, db), { coalesceKey: 'master' });
}

export function insertEffect(id: TrackId, type: EffectType): void {
  ps().dispatch(`${effectDef(type)?.label ?? 'Effekt'} einfügen`, (p) => void addEffect(p, id, type));
}

export function deleteEffect(id: TrackId, effectId: string): void {
  ps().dispatch('Effekt entfernen', (p) => removeEffect(p, id, effectId));
}

export function switchEffect(id: TrackId, effectId: string): void {
  ps().dispatch('Effekt an/aus', (p) => toggleEffect(p, id, effectId));
}

export function shiftEffect(id: TrackId, effectId: string, dir: -1 | 1): void {
  ps().dispatch('Effekt verschieben', (p) => moveEffect(p, id, effectId, dir));
}

export function setParam(id: TrackId, effectId: string, key: string, value: number): void {
  ps().dispatch('Effekt einstellen', (p) => setEffectParam(p, id, effectId, key, value), {
    coalesceKey: `fx-${effectId}-${key}`,
  });
}

export function fadeIn(id: TrackId, bars: number): void {
  ps().dispatch('Fade-In', (p) => addFadeIn(p, id, bars));
  uiStore.getState().set({ status: `Fade-In über ${bars} Takt${bars === 1 ? '' : 'e'} – in der Zeitleiste unter „Lautstärke“ sichtbar` });
}

export function fadeOut(id: TrackId, bars: number): void {
  ps().dispatch('Fade-Out', (p) => addFadeOut(p, id, bars));
  uiStore.getState().set({ status: `Fade-Out über ${bars} Takt${bars === 1 ? '' : 'e'} – in der Zeitleiste unter „Lautstärke“ sichtbar` });
}

export function clearFades(id: TrackId): void {
  ps().dispatch('Lautstärke-Automation löschen', (p) => clearAutomation(p, id));
}
