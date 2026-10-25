import { parseProject } from '../model/schema';
import type { Project } from '../model/types';

// Automatisches Sichern im Browser (IndexedDB): die letzten 10 Stände. Gilt nur für
// diesen Browser auf diesem Gerät; ersetzt nicht das Speichern als Datei.
// Ohne IndexedDB (privates Fenster, gesperrt) passiert einfach nichts.

const DB_NAME = 'humpad';
const STORE = 'snapshots';
export const MAX_SNAPSHOTS = 10;

export interface SnapshotInfo {
  id: number;
  savedAt: number;
  name: string;
  tracks: number;
  placements: number;
}

interface SnapshotRecord extends Omit<SnapshotInfo, 'id'> {
  id?: number;
  project: Project;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSnapshot(project: Project): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const record: SnapshotRecord = {
      savedAt: Date.now(),
      name: project.name,
      tracks: project.tracks.length,
      placements: project.arrangement.length,
      project: JSON.parse(JSON.stringify(project)),
    };
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    await done(store.add(record));
    const keys = (await done(store.getAllKeys())) as number[];
    for (const k of keys.sort((a, b) => a - b).slice(0, Math.max(0, keys.length - MAX_SNAPSHOTS))) {
      await done(store.delete(k));
    }
  } catch {
    // Speicher voll oder gesperrt – Autosave ist nur eine Zugabe
  }
}

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const all = (await done(db.transaction(STORE).objectStore(STORE).getAll())) as SnapshotRecord[];
    return all
      .map(({ id, savedAt, name, tracks, placements }) => ({ id: id!, savedAt, name, tracks, placements }))
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function loadSnapshot(id: number): Promise<Project | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const rec = (await done(db.transaction(STORE).objectStore(STORE).get(id))) as SnapshotRecord | undefined;
    return rec ? parseProject(rec.project) : null;
  } catch {
    return null;
  }
}

export async function clearSnapshots(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await done(db.transaction(STORE, 'readwrite').objectStore(STORE).clear());
  } catch {
    // egal
  }
}
