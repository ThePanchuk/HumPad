import { useState } from 'react';
import * as cmd from '../../app/commands';
import { useProject, useUi } from '../../app/singletons';
import { getPreset } from '../../audio/instruments/registry';
import type { Track } from '../../model/types';
import { Icon } from '../common/Icon';

export function TrackPanel() {
  const tracks = useProject((p) => p.tracks);
  const activeTrackId = useUi((s) => s.activeTrackId);

  return (
    <section className="panel tracks" aria-label="Tracks">
      <header className="panel-head">
        <h2>Tracks</h2>
        <div className="group">
          <button className="btn small" onClick={() => cmd.addTrack()} title="New instrument track">
            <Icon name="plus" size={16} /> Instrument
          </button>
          <button className="btn small" onClick={() => cmd.addDrums()} title="New drum track with step sequencer">
            <Icon name="plus" size={16} /> Drums
          </button>
        </div>
      </header>
      <ul className="track-list">
        {tracks.map((t) => (
          <TrackRow key={t.id} track={t} active={t.id === activeTrackId} canDelete={tracks.length > 1} />
        ))}
      </ul>
    </section>
  );
}

function TrackRow({ track, active, canDelete }: { track: Track; active: boolean; canDelete: boolean }) {
  const [editing, setEditing] = useState(false);
  const preset = getPreset(track.instrument.presetId);

  return (
    <li
      className={`track-row ${active ? 'active' : ''}`}
      style={{ '--track': track.color } as React.CSSProperties}
      onClick={() => cmd.selectTrack(track.id)}
    >
      <span className="swatch" aria-hidden="true" />
      <div className="track-text">
        {editing ? (
          <input
            className="track-name-input"
            autoFocus
            defaultValue={track.name}
            aria-label="Track name"
            onClick={(e) => e.stopPropagation()}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== track.name) cmd.setTrackName(track.id, v);
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') setEditing(false);
            }}
          />
        ) : (
          <span className="track-name" onDoubleClick={() => setEditing(true)} title="Double-click to rename">
            {track.name}
          </span>
        )}
        <span className="track-preset">{preset.name}</span>
      </div>
      <div className="track-btns" onClick={(e) => e.stopPropagation()}>
        <button
          className={`btn tiny ${track.mute ? 'on mute' : ''}`}
          onClick={() => cmd.toggleTrackFlag(track.id, 'mute')}
          aria-pressed={track.mute}
          title="Mute"
        >
          M
        </button>
        <button
          className={`btn tiny ${track.solo ? 'on solo' : ''}`}
          onClick={() => cmd.toggleTrackFlag(track.id, 'solo')}
          aria-pressed={track.solo}
          title="Solo – hear only this track (or these)"
        >
          S
        </button>
        {canDelete && (
          <button className="btn tiny ghost" onClick={() => void cmd.deleteTrack(track.id)} title="Delete track" aria-label="Delete track">
            ×
          </button>
        )}
      </div>
    </li>
  );
}
