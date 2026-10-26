import { useEffect, useRef } from 'react';
import * as cmd from '../../app/commands';
import { openRecordDialog } from '../../app/recording';
import { engine, uiStore, useIsPlaying, useProject, useUi } from '../../app/singletons';
import { MAX_BPM, MIN_BPM } from '../../model/ops/project';
import { formatPosition } from '../../model/time';
import type { TimeSignature } from '../../model/types';
import { Icon } from '../common/Icon';
import { NumberField } from '../common/NumberField';

const TIME_SIGS: TimeSignature[] = [
  [2, 4],
  [3, 4],
  [4, 4],
  [5, 4],
  [6, 8],
  [7, 8],
  [12, 8],
];

export function TransportBar() {
  const playing = useIsPlaying();
  const bpm = useProject((p) => p.bpm);
  const timeSig = useProject((p) => p.timeSig);
  const loop = useProject((p) => p.loop.enabled);
  const metronome = useUi((s) => s.metronome);
  const playAll = useUi((s) => s.playAll);
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const view = useUi((s) => s.view);
  const follow = useUi((s) => s.followPlayhead);
  const previewOn = useUi((s) => s.previewSounds);
  const posRef = useRef<HTMLSpanElement>(null);

  // Positionsanzeige direkt per rAF, ohne React-Renders.
  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = engine.songTick() ?? engine.playheadTick(uiStore.getState().activeClipId);
      const text = formatPosition(t ?? 0, timeSig);
      if (text !== last && posRef.current) {
        posRef.current.textContent = text;
        last = text;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [timeSig]);

  return (
    <div className="transport">
      <button
        className={`btn icon mobile-only ${sidebarOpen ? 'on' : ''}`}
        onClick={() => uiStore.getState().set({ sidebarOpen: !sidebarOpen })}
        aria-pressed={sidebarOpen}
        aria-label="Tracks and sounds"
        title="Tracks and sounds"
      >
        <Icon name="menu" />
      </button>
      <div className="seg viewswitch" role="group" aria-label="View">
        <button
          className={`btn ${view === 'timeline' ? 'on' : ''}`}
          aria-pressed={view === 'timeline'}
          onClick={() => cmd.setView('timeline')}
          title="Timeline: arrange clips (Z)"
        >
          <Icon name="timeline" /> <span className="lbl">Timeline</span>
        </button>
        <button
          className={`btn ${view === 'clip' ? 'on' : ''}`}
          aria-pressed={view === 'clip'}
          onClick={() => cmd.setView('clip')}
          title="Clip editor: edit notes or steps (E)"
        >
          <Icon name="pencil" /> <span className="lbl">Clip</span>
        </button>
        <button
          className={`btn ${view === 'mixer' ? 'on' : ''}`}
          aria-pressed={view === 'mixer'}
          onClick={() => cmd.setView('mixer')}
          title="Mixer: volume, pan and effects (X)"
        >
          <Icon name="mixer" /> <span className="lbl">Mixer</span>
        </button>
        <button
          className={`btn ${view === 'pads' ? 'on' : ''}`}
          aria-pressed={view === 'pads'}
          onClick={() => cmd.setView('pads')}
          title="Pads: loop station for live playing (P)"
        >
          <Icon name="pads" /> <span className="lbl">Pads</span>
        </button>
      </div>
      <button
        className={`btn play ${playing ? 'on' : ''}`}
        onClick={() => void cmd.togglePlay()}
        title="Play / Stop (Space)"
        aria-label={playing ? 'Stop' : 'Play'}
      >
        <Icon name={playing ? 'stop' : 'play'} size={20} />
      </button>
      <button className="btn rec-btn" onClick={openRecordDialog} title="Hum a melody (R)">
        <span className="rec-dot" aria-hidden="true" /> <span className="lbl">Hum</span>
      </button>
      <button
        className={`btn toggle ${loop ? 'on' : ''}`}
        onClick={cmd.toggleLoop}
        aria-pressed={loop}
        title="Loop on/off (L)"
      >
        <Icon name="loop" /> <span className="lbl">Loop</span>
      </button>
      <button
        className={`btn toggle ${metronome ? 'on' : ''}`}
        onClick={cmd.toggleMetronome}
        aria-pressed={metronome}
        title="Metronome on/off (M)"
      >
        <Icon name="metronome" /> <span className="lbl">Metronome</span>
      </button>
      <button
        className={`btn toggle ${follow ? 'on' : ''}`}
        onClick={cmd.toggleFollow}
        aria-pressed={follow}
        title="Follow on/off (F): during playback the view scrolls automatically to the playhead"
      >
        <Icon name="follow" /> <span className="lbl">Follow</span>
      </button>
      <button
        className={`btn toggle ${previewOn ? 'on' : ''}`}
        onClick={cmd.togglePreview}
        aria-pressed={previewOn}
        title="Preview on/off (H): play notes when placing or moving them, on the keyboard and when choosing a sound · Off: only playback makes sound"
      >
        <Icon name="speaker" /> <span className="lbl">Preview</span>
      </button>
      <button
        className={`btn toggle ${playAll ? 'on' : ''}`}
        onClick={cmd.togglePlayAll}
        aria-pressed={playAll}
        title="On: hear all tracks together · Off: only the selected track"
      >
        <Icon name="layers" /> <span className="lbl">All tracks</span>
      </button>

      <div className="field">
        <label>Tempo</label>
        <NumberField label="Tempo in BPM" value={bpm} min={MIN_BPM} max={MAX_BPM} onCommit={cmd.setBpm} />
        <span className="unit">BPM</span>
      </div>

      <div className="field">
        <label htmlFor="timesig">Time sig.</label>
        <select
          id="timesig"
          value={timeSig.join('/')}
          onChange={(e) => {
            const [n, d] = e.target.value.split('/').map(Number);
            cmd.setTimeSig([n, d]);
          }}
        >
          {TIME_SIGS.map((ts) => (
            <option key={ts.join('/')} value={ts.join('/')}>
              {ts.join('/')}
            </option>
          ))}
        </select>
      </div>

      <div className="position" title="Position: bar . beat . sixteenth">
        <span ref={posRef}>1.1.1</span>
      </div>
    </div>
  );
}
