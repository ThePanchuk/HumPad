import { createStore } from 'zustand/vanilla';
import { listSnapshots, loadSnapshot, saveSnapshot, type SnapshotInfo } from '../persistence/autosave';
import { askConfirm } from '../ui/common/dialog';
import { engine, projectStore, uiStore } from './singletons';

// Autosave: nach Änderungen gedrosselt sichern (nur ungespeicherte Stände), beim Start
// den letzten Stand anbieten, frühere Stände in einem Dialog laden.

const DELAY = 2000;
let timer = 0;
let lastSaved: unknown = null;

export const snapshotStore = createStore<{ open: boolean; list: SnapshotInfo[] }>()(() => ({ open: false, list: [] }));

function flush(): void {
  clearTimeout(timer);
  timer = 0;
  const s = projectStore.getState();
  if (s.project === s.savedProject || s.project === lastSaved) return; // unverändert oder schon gesichert
  lastSaved = s.project;
  void saveSnapshot(s.project);
}

export function installAutosave(): () => void {
  const unsub = projectStore.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    clearTimeout(timer);
    timer = window.setTimeout(flush, DELAY);
  });
  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  return () => {
    unsub();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
  };
}

const when = (t: number) =>
  new Date(t).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Beim Start: letzten automatisch gesicherten Stand anbieten. */
export async function offerRestore(): Promise<void> {
  const [latest] = await listSnapshots();
  if (!latest) return;
  const ok = await askConfirm(
    `Letzten Stand wiederherstellen? „${latest.name}“ vom ${when(latest.savedAt)} (${latest.tracks} Spuren) wurde automatisch im Browser gesichert.`,
    'Wiederherstellen',
  );
  if (ok) await restoreSnapshot(latest.id);
}

export async function restoreSnapshot(id: number): Promise<void> {
  const project = await loadSnapshot(id);
  if (!project) {
    uiStore.getState().set({ status: 'Dieser Stand konnte nicht geladen werden.' });
    return;
  }
  engine.stop();
  projectStore.getState().replaceProject(project);
  lastSaved = project;
  snapshotStore.setState({ open: false });
  uiStore.getState().set({ status: `Wiederhergestellt: „${project.name}“ – noch nicht als Datei gespeichert` });
}

export async function openSnapshots(): Promise<void> {
  flush();
  snapshotStore.setState({ open: true, list: await listSnapshots() });
}

export function closeSnapshots(): void {
  snapshotStore.setState({ open: false });
}

export { when as snapshotTime };
