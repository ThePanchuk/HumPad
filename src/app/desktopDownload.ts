import { createStore } from 'zustand/vanilla';

// Download-Angebot für die Desktop-App (Windows/Mac) auf der Webseite. Die Installer legt der Workflow
// .github/workflows/desktop.yml samt `download/latest.json` neben die Web-App (thepanchuk.com/humpad/download/).
// Fehlt die Datei (Dev-Server, noch kein Installer-Lauf), bleibt der Knopf verborgen.

export interface DownloadFile {
  file: string;
  size: number;
}

export interface DownloadInfo {
  version: string;
  date: string;
  windows: DownloadFile | null;
  mac: DownloadFile | null;
}

function parseFile(raw: unknown): DownloadFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const { file, size } = raw as Record<string, unknown>;
  // Nur einfache Dateinamen im download-Ordner – nie fremde Adressen oder Pfade.
  if (typeof file !== 'string' || !/^[\w.-]+$/.test(file)) return null;
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return null;
  return { file, size };
}

/** Prüft `latest.json`; null, wenn unbrauchbar oder keine Datei angeboten wird. */
export function parseDownloadInfo(raw: unknown): DownloadInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.version !== 'string' || !r.version) return null;
  const info: DownloadInfo = {
    version: r.version,
    date: typeof r.date === 'string' ? r.date : '',
    windows: parseFile(r.windows),
    mac: parseFile(r.mac),
  };
  return info.windows || info.mac ? info : null;
}

/** Dateigröße für Knöpfe: „121 MB“. */
export function formatSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

/** Welches System zuerst angeboten wird. */
export function preferredPlatform(userAgent: string): 'windows' | 'mac' {
  return /Mac/i.test(userAgent) && !/iPhone|iPad/i.test(userAgent) ? 'mac' : 'windows';
}

export const downloadStore = createStore<{ info: DownloadInfo | null; open: boolean }>()(() => ({
  info: null,
  open: false,
}));

export const downloadBase = `${import.meta.env.BASE_URL}download/`;

/** Lädt das Angebot einmal beim Start – nicht in der Desktop-App selbst und nicht im Artefakt. */
export async function loadDownloadInfo(): Promise<void> {
  const mode = import.meta.env.MODE;
  if (mode === 'desktop' || mode === 'artifact') return;
  try {
    const res = await fetch(`${downloadBase}latest.json`, { cache: 'no-cache' });
    if (!res.ok) return;
    downloadStore.setState({ info: parseDownloadInfo(await res.json()) });
  } catch {
    // offline oder nicht vorhanden: Knopf bleibt verborgen
  }
}

export function openDownloads(): void {
  downloadStore.setState({ open: true });
}

export function closeDownloads(): void {
  downloadStore.setState({ open: false });
}
