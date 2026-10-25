import { parseProject } from '../model/schema';
import type { Project } from '../model/types';

// Projekt als JSON-Datei. Chrome/Edge: File System Access API (mit „Speichern“
// in dieselbe Datei); sonst Download bzw. Datei-Dialog als Rückfallebene.

interface FileHandleLike {
  name: string;
  createWritable(): Promise<{ write(data: string | Blob): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
}

type PickerWindow = Window & {
  showSaveFilePicker?: (opts: unknown) => Promise<FileHandleLike>;
  showOpenFilePicker?: (opts: unknown) => Promise<FileHandleLike[]>;
};

const FILE_TYPES = [{ description: 'HumPad-Projekt', accept: { 'application/json': ['.humpad.json', '.json'] } }];

let currentHandle: FileHandleLike | null = null;

// Als claude.ai-Artefakt: Speichern nur über die Fähigkeit „downloads“ (der Rahmen sperrt
// Datei-Dialoge und Download-Links).
type ArtifactDownloads = { save(req: { filename: string; data: string | Blob }): Promise<unknown> };
type ClaudeWindow = Window & { claude?: { use(name: string): Promise<unknown> } };

export function inArtifact(): boolean {
  return typeof (window as ClaudeWindow).claude?.use === 'function';
}

async function artifactDownloads(): Promise<ArtifactDownloads | null> {
  const c = (window as ClaudeWindow).claude;
  return c ? ((await c.use('downloads')) as ArtifactDownloads | null) : null;
}

export function serializeProject(project: Project): string {
  return JSON.stringify(project, null, 2);
}

export function fileNameFor(project: Project): string {
  const base = project.name.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'projekt';
  return `${base}.humpad.json`;
}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError';
}

/** Gibt den Dateinamen zurück oder null bei Abbruch. */
export async function saveProjectFile(project: Project, saveAs = false): Promise<string | null> {
  const w = window as PickerWindow;
  const data = serializeProject(project);
  if (inArtifact()) {
    const downloads = await artifactDownloads();
    if (!downloads) throw new Error('Speichern ist in dieser Ansicht nicht verfügbar.');
    try {
      await downloads.save({ filename: fileNameFor(project), data });
      return fileNameFor(project);
    } catch (e) {
      if ((e as { code?: string }).code === 'declined') return null;
      throw new Error((e as { message?: string }).message ?? String(e));
    }
  }
  if (w.showSaveFilePicker) {
    try {
      if (!currentHandle || saveAs) {
        currentHandle = await w.showSaveFilePicker({ suggestedName: fileNameFor(project), types: FILE_TYPES });
      }
      const writable = await currentHandle.createWritable();
      await writable.write(data);
      await writable.close();
      return currentHandle.name;
    } catch (e) {
      if (isAbort(e)) return null;
      currentHandle = null; // z. B. SecurityError in eingebetteten Seiten → Download
    }
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileNameFor(project);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return a.download;
}

export async function openProjectFile(): Promise<{ project: Project; name: string } | null> {
  const w = window as PickerWindow;
  let file: File | null = null;
  if (w.showOpenFilePicker && !inArtifact()) {
    try {
      const [handle] = await w.showOpenFilePicker({ types: FILE_TYPES, multiple: false });
      file = await handle.getFile();
      currentHandle = handle;
    } catch (e) {
      if (isAbort(e)) return null;
    }
  }
  if (!file) {
    file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });
    if (!file) return null;
  }
  const project = parseProject(JSON.parse(await file.text()));
  return { project, name: file.name };
}

export function forgetFileHandle(): void {
  currentHandle = null;
}

/** Dateiname ohne verbotene Zeichen. */
export function safeName(name: string, fallback = 'humpad'): string {
  return name.trim().replace(/[\\/:*?"<>|]+/g, '_') || fallback;
}

/**
 * Speichert eine erzeugte Datei (Export). Im claude.ai-Artefakt sind nur bestimmte
 * Endungen erlaubt – dort wird die Datei in ein ZIP gepackt. Gibt den Dateinamen
 * zurück oder null bei Abbruch.
 */
export async function saveBinaryFile(filename: string, data: Uint8Array | ArrayBuffer, mime: string, description: string): Promise<string | null> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const w = window as PickerWindow;
  if (inArtifact()) {
    const downloads = await artifactDownloads();
    if (!downloads) throw new Error('Speichern ist in dieser Ansicht nicht verfügbar.');
    const { zipFiles } = await import('../export/zip');
    const zipName = `${filename.replace(/\.[^.]+$/, '')}.zip`;
    const zip = zipFiles([{ name: filename, data: bytes }]);
    try {
      await downloads.save({ filename: zipName, data: new Blob([zip as BlobPart], { type: 'application/zip' }) });
      return zipName;
    } catch (e) {
      if ((e as { code?: string }).code === 'declined') return null;
      throw new Error((e as { message?: string }).message ?? String(e));
    }
  }
  if (w.showSaveFilePicker) {
    const ext = filename.slice(filename.lastIndexOf('.'));
    try {
      const handle = await w.showSaveFilePicker({ suggestedName: filename, types: [{ description, accept: { [mime]: [ext] } }] });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return handle.name;
    } catch (e) {
      if (isAbort(e)) return null;
      // sonst weiter mit Download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}
