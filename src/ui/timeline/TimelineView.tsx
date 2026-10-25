import { useState } from 'react';
import * as arr from '../../app/arrangeCommands';
import { selectClip } from '../../app/commands';
import { uiStore, useProject, useUi } from '../../app/singletons';
import type { ArrGrid, ArrTool } from '../../state/uiStore';
import { Icon, type IconName } from '../common/Icon';
import { Timeline } from './Timeline';

const TOOLS: { id: ArrTool; label: string; icon: IconName; hint: string }[] = [
  { id: 'pointer', label: 'Zeiger', icon: 'cursor', hint: 'Klick in Spur: Clip setzen · Ziehen: verschieben (Strg: kopieren) · Ränder: trimmen · Doppelklick: öffnen' },
  { id: 'stretch', label: 'Strecken', icon: 'stretch', hint: 'Clip länger ziehen = langsamer, kürzer = schneller (Tonhöhe bleibt)' },
  { id: 'cut', label: 'Schneiden', icon: 'scissors', hint: 'Klick teilt den Clip · Ziehen entfernt einen Bereich' },
  { id: 'trim', label: 'Trimmen', icon: 'trim', hint: 'Anfang oder Ende kürzen, ohne das Tempo zu ändern' },
  { id: 'erase', label: 'Radierer', icon: 'eraser', hint: 'Klick oder Ziehen entfernt Clips aus der Zeitleiste' },
];

const GRIDS: { id: ArrGrid; label: string }[] = [
  { id: 'bar', label: 'Takt' },
  { id: '1/4', label: '1/4' },
  { id: '1/8', label: '1/8' },
  { id: '1/16', label: '1/16' },
];

export const TIMELINE_HINT = (tool: ArrTool, automation = false) =>
  automation
    ? 'Lautstärke: Klick setzt einen Punkt · Ziehen verschiebt · Doppelklick oder Rechtsklick löscht · Alt: ohne Raster'
    : TOOLS.find((t) => t.id === tool)!.hint;

export function TimelineView() {
  return (
    <div className="editor timeline-view">
      <TimelineToolbar />
      <ClipStrip />
      <Timeline />
    </div>
  );
}

function TimelineToolbar() {
  const tool = useUi((s) => s.arrTool);
  const grid = useUi((s) => s.arrGrid);
  const stretchBars = useUi((s) => s.stretchBars);
  const selCount = useUi((s) => s.arrSelection.size);
  const showAutomation = useUi((s) => s.showAutomation);
  const set = uiStore.getState().set;
  return (
    <div className="rolltools">
      <button
        className={`btn toggle ${showAutomation ? 'on' : ''}`}
        aria-pressed={showAutomation}
        onClick={() => set({ showAutomation: !showAutomation })}
        title="Lautstärke-Kurven zeigen und bearbeiten (Fades): Klick setzt Punkt, Ziehen verschiebt, Doppel-/Rechtsklick löscht"
      >
        <Icon name="automation" /> <span className="lbl">Lautstärke</span>
      </button>
      <div className="seg" role="group" aria-label="Werkzeug">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={`btn ${tool === t.id ? 'on' : ''}`}
            onClick={() => set({ arrTool: t.id })}
            aria-pressed={tool === t.id}
            title={`${t.label}: ${t.hint}`}
          >
            <Icon name={t.icon} /> <span className="lbl">{t.label}</span>
          </button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="arr-grid">Raster</label>
        <select id="arr-grid" value={grid} onChange={(e) => set({ arrGrid: e.target.value as ArrGrid })}>
          {GRIDS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      <label className="check" title="Strecken und Stauchen auf ganze Takte einrasten (Alt beim Ziehen hebt es auf)">
        <input type="checkbox" checked={stretchBars} onChange={(e) => set({ stretchBars: e.target.checked })} />
        Strecken auf Takte
      </label>
      <button className="btn" onClick={arr.duplicateSelectedPlacements} disabled={selCount === 0} title="Auswahl dahinter wiederholen (Strg+D)">
        <Icon name="copy" /> <span className="lbl">Duplizieren</span>
      </button>
      <button className="btn" onClick={arr.deleteSelectedPlacements} disabled={selCount === 0} title="Auswahl aus der Zeitleiste entfernen (Entf)">
        <Icon name="trash" /> <span className="lbl">Entfernen</span>
      </button>
      <div className="field zoom">
        <button
          className="btn icon"
          onClick={() => set({ arrZoom: Math.max(4, uiStore.getState().arrZoom / 1.25) })}
          aria-label="Herauszoomen"
          title="Herauszoomen (Strg+Mausrad)"
        >
          <Icon name="minus" />
        </button>
        <button
          className="btn icon"
          onClick={() => set({ arrZoom: Math.min(240, uiStore.getState().arrZoom * 1.25) })}
          aria-label="Hineinzoomen"
          title="Hineinzoomen (Strg+Mausrad)"
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

/** Clips der gewählten Spur: auswählen (wird beim Klicken in die Spur gesetzt), neu, duplizieren, umbenennen, löschen. */
function ClipStrip() {
  const trackId = useUi((s) => s.activeTrackId);
  const activeClipId = useUi((s) => s.activeClipId);
  const track = useProject((p) => p.tracks.find((t) => t.id === trackId));
  const clips = useProject((p) => p.clips);
  const usage = useProject((p) => p.arrangement);
  const [editing, setEditing] = useState<string | null>(null);
  if (!track) return null;
  const list = Object.values(clips).filter((c) => c.trackId === track.id);

  return (
    <div className="clipstrip" style={{ '--track': track.color } as React.CSSProperties}>
      <span className="clipstrip-label">Clips von {track.name}</span>
      <div className="clipstrip-list" role="listbox" aria-label="Clips der Spur">
        {list.map((c) => {
          const uses = usage.filter((pl) => pl.clipId === c.id).length;
          const active = c.id === activeClipId;
          return (
            <div
              key={c.id}
              role="option"
              aria-selected={active}
              className={`clipchip ${active ? 'on' : ''}`}
              onClick={() => selectClip(c.id)}
              onDoubleClick={() => selectClip(c.id, true)}
              title="Klick: wählen (wird beim Klicken in die Spur gesetzt) · Doppelklick: im Editor öffnen"
            >
              {editing === c.id ? (
                <input
                  className="track-name-input"
                  autoFocus
                  defaultValue={c.name}
                  aria-label="Clipname"
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== c.name) arr.renameClip(c.id, v);
                    setEditing(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setEditing(null);
                  }}
                />
              ) : (
                <span className="clipchip-name">{c.name}</span>
              )}
              <span className="clipchip-uses" title={`${uses}× in der Zeitleiste`}>
                {uses > 0 ? `${uses}×` : '–'}
              </span>
            </div>
          );
        })}
      </div>
      <div className="group">
        <button className="btn small" onClick={arr.newClipOnActiveTrack} title="Neuer leerer Clip auf dieser Spur">
          <Icon name="plus" size={16} /> <span className="lbl">Neu</span>
        </button>
        <button className="btn small" onClick={arr.duplicateActiveClip} title="Gewählten Clip kopieren (eigene Noten)">
          <Icon name="copy" size={16} /> <span className="lbl">Kopie</span>
        </button>
        <button
          className="btn small"
          onClick={() => activeClipId && setEditing(activeClipId)}
          title="Gewählten Clip umbenennen"
          aria-label="Clip umbenennen"
        >
          <Icon name="pencil" size={16} />
        </button>
        <button className="btn small" onClick={() => void arr.deleteActiveClip()} title="Gewählten Clip löschen" aria-label="Clip löschen">
          <Icon name="trash" size={16} />
        </button>
      </div>
    </div>
  );
}
