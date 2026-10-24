import * as cmd from '../app/commands';
import { useHistory, useProject } from '../app/singletons';
import { Icon } from './common/Icon';

export function TopBar() {
  const name = useProject((p) => p.name);
  const { undoLabel, redoLabel, dirty } = useHistory();

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          ∿
        </span>
        <span className="brand-name">Summwerk</span>
      </div>
      <input
        className="project-name"
        aria-label="Projektname"
        value={name}
        onChange={(e) => cmd.renameProject(e.target.value)}
      />
      {dirty && (
        <span className="dirty" title="Ungespeicherte Änderungen">
          ●
        </span>
      )}
      <div className="group">
        <button className="btn" onClick={() => void cmd.newProject()} title="Neues Projekt">
          <Icon name="file" /> <span className="lbl">Neu</span>
        </button>
        <button className="btn" onClick={() => void cmd.openProject()} title="Projekt öffnen (Strg+O)">
          <Icon name="open" /> <span className="lbl">Öffnen</span>
        </button>
        <button className="btn" onClick={() => void cmd.saveProject()} title="Speichern (Strg+S)">
          <Icon name="save" /> <span className="lbl">Speichern</span>
        </button>
        <button className="btn ghost desktop-only" onClick={() => void cmd.saveProject(true)} title="Speichern unter (Strg+Umschalt+S)">
          Speichern unter…
        </button>
      </div>
      <div className="group">
        <button
          className="btn icon"
          onClick={cmd.undo}
          disabled={!undoLabel}
          title={undoLabel ? `Rückgängig: ${undoLabel} (Strg+Z)` : 'Nichts rückgängig zu machen'}
          aria-label="Rückgängig"
        >
          <Icon name="undo" />
        </button>
        <button
          className="btn icon"
          onClick={cmd.redo}
          disabled={!redoLabel}
          title={redoLabel ? `Wiederholen: ${redoLabel} (Strg+Y)` : 'Nichts zu wiederholen'}
          aria-label="Wiederholen"
        >
          <Icon name="redo" />
        </button>
      </div>
    </header>
  );
}
