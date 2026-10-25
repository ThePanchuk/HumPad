import { useStore } from 'zustand';
import { closeSnapshots, restoreSnapshot, snapshotStore, snapshotTime } from '../../app/autosave';
import { projectStore } from '../../app/singletons';
import { askConfirm } from '../common/dialog';

/** Automatisch gesicherte Stände (letzte 10) zum Laden. */
export function SnapshotsDialog() {
  const { open, list } = useStore(snapshotStore);
  if (!open) return null;
  const restore = async (id: number) => {
    const s = projectStore.getState();
    if (s.project !== s.savedProject && !(await askConfirm('Ungespeicherte Änderungen verwerfen und diesen Stand laden?', 'Laden', { danger: true }))) return;
    await restoreSnapshot(id);
  };
  return (
    <div className="dialog-backdrop" onClick={closeSnapshots}>
      <div className="dialog record" role="dialog" aria-modal="true" aria-labelledby="snap-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="snap-title">Automatische Sicherungen</h2>
        <p className="rec-hint">
          HumPad sichert ungespeicherte Änderungen alle paar Sekunden hier im Browser (die letzten 10 Stände). Das ersetzt
          nicht das Speichern als Datei.
        </p>
        {list.length === 0 ? (
          <p className="fx-empty">Noch keine Sicherungen.</p>
        ) : (
          <ul className="snap-list">
            {list.map((s) => (
              <li key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <span className="snap-meta">
                    {snapshotTime(s.savedAt)} · {s.tracks} Spuren · {s.placements} Clips in der Zeitleiste
                  </span>
                </div>
                <button className="btn small" onClick={() => void restore(s.id)}>
                  Laden
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="dialog-btns rec-btns">
          <button className="btn" onClick={closeSnapshots}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
