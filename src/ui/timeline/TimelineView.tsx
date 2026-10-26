import { useState } from 'react';
import * as arr from '../../app/arrangeCommands';
import { selectClip } from '../../app/commands';
import { uiStore, useProject, useUi } from '../../app/singletons';
import type { ArrGrid, ArrTool } from '../../state/uiStore';
import { Icon, type IconName } from '../common/Icon';
import { Timeline } from './Timeline';

const TOOLS: { id: ArrTool; label: string; icon: IconName; hint: string }[] = [
  { id: 'pointer', label: 'Pointer', icon: 'cursor', hint: 'Click in a track: place clip · Drag: move (Ctrl: copy) · Edges: trim · Double-click: open' },
  { id: 'stretch', label: 'Stretch', icon: 'stretch', hint: 'Drag a clip longer = slower, shorter = faster (pitch stays)' },
  { id: 'cut', label: 'Cut', icon: 'scissors', hint: 'Click splits the clip · Drag removes a range' },
  { id: 'trim', label: 'Trim', icon: 'trim', hint: 'Shorten the start or end without changing the tempo' },
  { id: 'erase', label: 'Eraser', icon: 'eraser', hint: 'Click or drag removes clips from the timeline' },
];

const GRIDS: { id: ArrGrid; label: string }[] = [
  { id: 'bar', label: 'Bar' },
  { id: '1/4', label: '1/4' },
  { id: '1/8', label: '1/8' },
  { id: '1/16', label: '1/16' },
];

export const TIMELINE_HINT = (tool: ArrTool, automation = false) =>
  automation
    ? 'Volume: click adds a point · Drag moves · Double-click or right-click deletes · Alt: no snapping'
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
        title="Show and edit volume curves (fades): click adds a point, drag moves, double-/right-click deletes"
      >
        <Icon name="automation" /> <span className="lbl">Volume</span>
      </button>
      <div className="seg" role="group" aria-label="Tool">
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
        <label htmlFor="arr-grid">Grid</label>
        <select id="arr-grid" value={grid} onChange={(e) => set({ arrGrid: e.target.value as ArrGrid })}>
          {GRIDS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      <label className="check" title="Snap stretching and squeezing to whole bars (Alt while dragging overrides it)">
        <input type="checkbox" checked={stretchBars} onChange={(e) => set({ stretchBars: e.target.checked })} />
        Stretch to bars
      </label>
      <button className="btn" onClick={arr.duplicateSelectedPlacements} disabled={selCount === 0} title="Repeat the selection after itself (Ctrl+D)">
        <Icon name="copy" /> <span className="lbl">Duplicate</span>
      </button>
      <button className="btn" onClick={arr.deleteSelectedPlacements} disabled={selCount === 0} title="Remove the selection from the timeline (Del)">
        <Icon name="trash" /> <span className="lbl">Remove</span>
      </button>
      <div className="field zoom">
        <button
          className="btn icon"
          onClick={() => set({ arrZoom: Math.max(4, uiStore.getState().arrZoom / 1.25) })}
          aria-label="Zoom out"
          title="Zoom out (Ctrl+mouse wheel)"
        >
          <Icon name="minus" />
        </button>
        <button
          className="btn icon"
          onClick={() => set({ arrZoom: Math.min(240, uiStore.getState().arrZoom * 1.25) })}
          aria-label="Zoom in"
          title="Zoom in (Ctrl+mouse wheel)"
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
      <span className="clipstrip-label">Clips of {track.name}</span>
      <div className="clipstrip-list" role="listbox" aria-label="Clips of the track">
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
              title="Click: select (placed when you click in the track) · Double-click: open in the editor"
            >
              {editing === c.id ? (
                <input
                  className="track-name-input"
                  autoFocus
                  defaultValue={c.name}
                  aria-label="Clip name"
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
              <span className="clipchip-uses" title={`${uses}× in the timeline`}>
                {uses > 0 ? `${uses}×` : '–'}
              </span>
            </div>
          );
        })}
      </div>
      <div className="group">
        <button className="btn small" onClick={arr.newClipOnActiveTrack} title="New empty clip on this track">
          <Icon name="plus" size={16} /> <span className="lbl">New</span>
        </button>
        <button className="btn small" onClick={arr.duplicateActiveClip} title="Copy the selected clip (with its own notes)">
          <Icon name="copy" size={16} /> <span className="lbl">Copy</span>
        </button>
        <button
          className="btn small"
          onClick={() => activeClipId && setEditing(activeClipId)}
          title="Rename the selected clip"
          aria-label="Rename clip"
        >
          <Icon name="pencil" size={16} />
        </button>
        <button className="btn small" onClick={() => void arr.deleteActiveClip()} title="Delete the selected clip" aria-label="Delete clip">
          <Icon name="trash" size={16} />
        </button>
      </div>
    </div>
  );
}
