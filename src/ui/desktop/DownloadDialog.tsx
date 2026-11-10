import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import {
  closeDownloads,
  downloadBase,
  downloadStore,
  formatSize,
  preferredPlatform,
  type DownloadFile,
} from '../../app/desktopDownload';
import { Icon } from '../common/Icon';

/** Angebot der Desktop-App (Windows/Mac) mit Hinweisen zu den Warnmeldungen unsignierter Apps. */
export function DownloadDialog() {
  const { open, info } = useStore(downloadStore);
  if (!open || !info) return null;
  const first = preferredPlatform(navigator.userAgent);
  const blocks: { key: string; node: ReactNode }[] = [];
  if (info.windows) blocks.push({ key: 'windows', node: <WindowsBlock file={info.windows} /> });
  if (info.mac) blocks.push({ key: 'mac', node: <MacBlock file={info.mac} /> });
  blocks.sort((a, b) => (a.key === first ? -1 : b.key === first ? 1 : 0));

  return (
    <div className="dialog-backdrop" onClick={closeDownloads}>
      <div className="dialog record" role="dialog" aria-modal="true" aria-labelledby="dl-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="dl-title">HumPad desktop app</h2>
        <p className="dl-intro">
          The same HumPad as its own program: playback stays smooth when the window is in the background or other
          programs are busy. Free, version {info.version}
          {info.date ? ` (${info.date})` : ''}.
        </p>
        {blocks.map((b) => (
          <section className="dl-block" key={b.key}>
            {b.node}
          </section>
        ))}
        <p className="rec-hint">
          Projects are not shared between the website and the app. Save your project as a file here and open it in the
          app.
        </p>
        <div className="dialog-btns rec-btns">
          <button className="btn" onClick={closeDownloads}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function DownloadButton({ file, label }: { file: DownloadFile; label: string }) {
  return (
    <a className="btn primary dl-btn" href={`${downloadBase}${file.file}`} download>
      <Icon name="download" /> {label} <span className="dl-size">{formatSize(file.size)}</span>
    </a>
  );
}

function WindowsBlock({ file }: { file: DownloadFile }) {
  return (
    <>
      <h3>Windows 10 / 11</h3>
      <DownloadButton file={file} label="Download for Windows" />
      <ol className="dl-steps">
        <li>Run the downloaded file.</li>
        <li>
          Windows may show “Windows protected your PC” because the app is not signed yet: click <b>More info</b>, then{' '}
          <b>Run anyway</b>.
        </li>
        <li>Follow the installer. HumPad appears on the desktop and in the Start menu.</li>
      </ol>
    </>
  );
}

function MacBlock({ file }: { file: DownloadFile }) {
  return (
    <>
      <h3>macOS (Apple Silicon and Intel)</h3>
      <DownloadButton file={file} label="Download for Mac" />
      <ol className="dl-steps">
        <li>Open the downloaded file and drag HumPad into the Applications folder.</li>
        <li>
          Start HumPad. macOS blocks it on first launch because the app is not notarized yet: open <b>System Settings</b>{' '}
          → <b>Privacy &amp; Security</b>, scroll down and click <b>Open Anyway</b>, then confirm.
        </li>
        <li>Allow microphone access when you hum for the first time.</li>
      </ol>
    </>
  );
}
