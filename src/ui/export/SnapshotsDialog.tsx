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
    if (s.project !== s.savedProject && !(await askConfirm('Discard unsaved changes and load this state?', 'Load', { danger: true }))) return;
    await restoreSnapshot(id);
  };
  return (
    <div className="dialog-backdrop" onClick={closeSnapshots}>
      <div className="dialog record" role="dialog" aria-modal="true" aria-labelledby="snap-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="snap-title">Automatic backups</h2>
        <p className="rec-hint">
          HumPad backs up unsaved changes every few seconds here in the browser (the last 10 states). This does not
          replace saving as a file.
        </p>
        {list.length === 0 ? (
          <p className="fx-empty">No backups yet.</p>
        ) : (
          <ul className="snap-list">
            {list.map((s) => (
              <li key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <span className="snap-meta">
                    {snapshotTime(s.savedAt)} · {s.tracks} tracks · {s.placements} clips in the timeline
                  </span>
                </div>
                <button className="btn small" onClick={() => void restore(s.id)}>
                  Load
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="dialog-btns rec-btns">
          <button className="btn" onClick={closeSnapshots}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
