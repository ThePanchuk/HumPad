import { openSnapshots } from '../app/autosave';
import * as cmd from '../app/commands';
import { downloadStore, openDownloads } from '../app/desktopDownload';
import { openExport } from '../app/exportCommands';
import { useHistory, useProject } from '../app/singletons';
import { useStore } from 'zustand';
import { Icon } from './common/Icon';

export function TopBar() {
  const name = useProject((p) => p.name);
  const { undoLabel, redoLabel, dirty } = useHistory();
  const hasDownloads = useStore(downloadStore, (s) => s.info !== null);

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          ∿
        </span>
        <span className="brand-name">HumPad</span>
      </div>
      <input
        className="project-name"
        aria-label="Project name"
        value={name}
        onChange={(e) => cmd.renameProject(e.target.value)}
      />
      {dirty && (
        <span className="dirty" title="Unsaved changes">
          ●
        </span>
      )}
      <div className="group">
        <button className="btn" onClick={() => void cmd.newProject()} title="New project">
          <Icon name="file" /> <span className="lbl">New</span>
        </button>
        <button className="btn" onClick={() => void cmd.openProject()} title="Open project (Ctrl+O)">
          <Icon name="open" /> <span className="lbl">Open</span>
        </button>
        <button className="btn" onClick={() => void cmd.saveProject()} title="Save (Ctrl+S)">
          <Icon name="save" /> <span className="lbl">Save</span>
        </button>
        <button className="btn" onClick={openExport} title="Export as WAV, MP3 or MIDI">
          <Icon name="download" /> <span className="lbl">Export</span>
        </button>
        <button className="btn icon" onClick={() => void openSnapshots()} title="Automatic backups in the browser" aria-label="Automatic backups">
          <Icon name="history" />
        </button>
        <button className="btn ghost desktop-only" onClick={() => void cmd.saveProject(true)} title="Save as (Ctrl+Shift+S)">
          Save as…
        </button>
      </div>
      <div className="group">
        <button
          className="btn icon"
          onClick={cmd.undo}
          disabled={!undoLabel}
          title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Nothing to undo'}
          aria-label="Undo"
        >
          <Icon name="undo" />
        </button>
        <button
          className="btn icon"
          onClick={cmd.redo}
          disabled={!redoLabel}
          title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Y)` : 'Nothing to redo'}
          aria-label="Redo"
        >
          <Icon name="redo" />
        </button>
      </div>
      {hasDownloads && (
        <button className="btn ghost desktop-only get-app" onClick={openDownloads} title="Download HumPad for Windows or Mac">
          <Icon name="monitor" /> <span className="lbl">Desktop app</span>
        </button>
      )}
    </header>
  );
}
