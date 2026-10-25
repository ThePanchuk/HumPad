import { useStore } from 'zustand';
import { closeExport, exportSeconds, exportStore, FORMATS, runExport, type ExportFormat } from '../../app/exportCommands';
import { useProject } from '../../app/singletons';
import { inArtifact } from '../../persistence/fileio';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export function ExportDialog() {
  const s = useStore(exportStore);
  const loop = useProject((p) => p.loop);
  // Neu berechnen, wenn sich Bereich oder Projekt ändern
  useProject((p) => p.arrangement);
  if (!s.open) return null;
  const busy = s.phase !== 'idle';
  const seconds = exportSeconds();
  const fmt = FORMATS.find((f) => f.id === s.format)!;

  return (
    <div className="dialog-backdrop" onClick={() => !busy && closeExport()}>
      <div className="dialog record export" role="dialog" aria-modal="true" aria-labelledby="export-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="export-title">Exportieren</h2>
        <div className="rec-grid">
          <span className="rec-label">Format</span>
          <div className="export-formats" role="radiogroup" aria-label="Format">
            {FORMATS.map((f) => (
              <label key={f.id} className={`export-format ${s.format === f.id ? 'on' : ''}`}>
                <input
                  type="radio"
                  name="export-format"
                  value={f.id}
                  checked={s.format === f.id}
                  disabled={busy}
                  onChange={() => s.set({ format: f.id as ExportFormat, error: null })}
                />
                {f.label}
              </label>
            ))}
          </div>
          <span />
          <span className="export-hint">{fmt.hint}</span>

          <span className="rec-label">Bereich</span>
          <div className="seg" role="group" aria-label="Bereich">
            <button className={`btn ${s.range === 'song' ? 'on' : ''}`} disabled={busy} onClick={() => s.set({ range: 'song', error: null })}>
              Ganzer Song
            </button>
            <button
              className={`btn ${s.range === 'loop' ? 'on' : ''}`}
              disabled={busy || loop.end <= loop.start}
              onClick={() => s.set({ range: 'loop', error: null })}
            >
              Loop-Bereich
            </button>
          </div>
          <span className="rec-label">Länge</span>
          <span>{seconds !== null ? `${mmss(seconds)} min` : '–'}</span>
        </div>

        {inArtifact() && <p className="rec-hint warn">In dieser eingebetteten Version kommt die Datei als ZIP – einfach entpacken.</p>}
        {s.error && (
          <p className="rec-error" role="alert">
            {s.error}
          </p>
        )}
        {busy && (
          <div className="export-progress" aria-live="polite">
            <span>
              {s.phase === 'rendering' ? 'Berechne den Klang …' : s.phase === 'encoding' ? `Kodiere MP3 … ${Math.round(s.progress * 100)} %` : 'Speichere …'}
            </span>
            <div className="rec-meter">
              <span style={{ width: s.phase === 'encoding' ? `${Math.round(s.progress * 100)}%` : s.phase === 'saving' ? '100%' : '35%' }} />
            </div>
          </div>
        )}

        <div className="dialog-btns rec-btns">
          <span className="spacer" />
          <button className="btn" onClick={closeExport} disabled={busy}>
            Abbrechen
          </button>
          <button className="btn primary" onClick={() => void runExport()} disabled={busy}>
            Exportieren
          </button>
        </div>
      </div>
    </div>
  );
}
