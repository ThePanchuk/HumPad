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
        aria-label="Spuren und Klangfarben"
        title="Spuren und Klangfarben"
      >
        <Icon name="menu" />
      </button>
      <div className="seg viewswitch" role="group" aria-label="Ansicht">
        <button
          className={`btn ${view === 'timeline' ? 'on' : ''}`}
          aria-pressed={view === 'timeline'}
          onClick={() => cmd.setView('timeline')}
          title="Zeitleiste: Clips anordnen (Z)"
        >
          <Icon name="timeline" /> <span className="lbl">Zeitleiste</span>
        </button>
        <button
          className={`btn ${view === 'clip' ? 'on' : ''}`}
          aria-pressed={view === 'clip'}
          onClick={() => cmd.setView('clip')}
          title="Clip-Editor: Noten bzw. Schritte bearbeiten (E)"
        >
          <Icon name="pencil" /> <span className="lbl">Clip</span>
        </button>
        <button
          className={`btn ${view === 'mixer' ? 'on' : ''}`}
          aria-pressed={view === 'mixer'}
          onClick={() => cmd.setView('mixer')}
          title="Mixer: Lautstärke, Panorama und Effekte (X)"
        >
          <Icon name="mixer" /> <span className="lbl">Mixer</span>
        </button>
        <button
          className={`btn ${view === 'pads' ? 'on' : ''}`}
          aria-pressed={view === 'pads'}
          onClick={() => cmd.setView('pads')}
          title="Pads: Loopstation zum Live-Spielen (P)"
        >
          <Icon name="pads" /> <span className="lbl">Pads</span>
        </button>
      </div>
      <button
        className={`btn play ${playing ? 'on' : ''}`}
        onClick={() => void cmd.togglePlay()}
        title="Abspielen / Stopp (Leertaste)"
        aria-label={playing ? 'Stopp' : 'Abspielen'}
      >
        <Icon name={playing ? 'stop' : 'play'} size={20} />
      </button>
      <button className="btn rec-btn" onClick={openRecordDialog} title="Melodie einsummen (R)">
        <span className="rec-dot" aria-hidden="true" /> <span className="lbl">Summen</span>
      </button>
      <button
        className={`btn toggle ${loop ? 'on' : ''}`}
        onClick={cmd.toggleLoop}
        aria-pressed={loop}
        title="Schleife an/aus (L)"
      >
        <Icon name="loop" /> <span className="lbl">Schleife</span>
      </button>
      <button
        className={`btn toggle ${metronome ? 'on' : ''}`}
        onClick={cmd.toggleMetronome}
        aria-pressed={metronome}
        title="Metronom an/aus (M)"
      >
        <Icon name="metronome" /> <span className="lbl">Metronom</span>
      </button>
      <button
        className={`btn toggle ${follow ? 'on' : ''}`}
        onClick={cmd.toggleFollow}
        aria-pressed={follow}
        title="Mitlaufen an/aus (F): Beim Abspielen scrollt die Ansicht automatisch zum Abspielkopf"
      >
        <Icon name="follow" /> <span className="lbl">Mitlaufen</span>
      </button>
      <button
        className={`btn toggle ${playAll ? 'on' : ''}`}
        onClick={cmd.togglePlayAll}
        aria-pressed={playAll}
        title="An: alle Spuren zusammen hören · Aus: nur die gewählte Spur"
      >
        <Icon name="layers" /> <span className="lbl">Alle Spuren</span>
      </button>

      <div className="field">
        <label>Tempo</label>
        <NumberField label="Tempo in BPM" value={bpm} min={MIN_BPM} max={MAX_BPM} onCommit={cmd.setBpm} />
        <span className="unit">BPM</span>
      </div>

      <div className="field">
        <label htmlFor="timesig">Taktart</label>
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

      <div className="position" title="Position: Takt . Zählzeit . Sechzehntel">
        <span ref={posRef}>1.1.1</span>
      </div>
    </div>
  );
}
