import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import * as pad from '../../app/padCommands';
import { engine, useIsPlaying, usePads, useProject, useUi } from '../../app/singletons';
import { padClipPosition } from '../../loopstation/padLogic';
import { padList, PADS_PER_BANK } from '../../model/ops/pads';
import { ticksPerBar } from '../../model/time';
import type { PadMode, PadSlot } from '../../model/types';
import { Icon } from '../common/Icon';

// Loopstation: ein Pad je Clip, Tasten 1–9 und 0, Bänke à 10 Pads. Start/Stopp
// geschieht immer zum nächsten Takt; wartende Pads blinken.

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export function PadView() {
  const project = useProject((p) => p);
  const bank = useUi((s) => s.padBank);
  const { pads: snap, perf } = usePads();
  const playing = useIsPlaying();
  const slots = padList(project);
  const banks = Math.max(1, Math.ceil(slots.length / PADS_PER_BANK));
  const visible = slots.slice(bank * PADS_PER_BANK, bank * PADS_PER_BANK + PADS_PER_BANK);
  const progress = useRef(new Map<string, HTMLSpanElement>());
  const beatRef = useRef<HTMLSpanElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  // Fortschritt der Loops und Taktanzeige per rAF
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const g = engine.globalTick();
      const p = projectRef.current;
      const active = engine.pads().active;
      for (const [clipId, el] of progress.current) {
        const a = active.find((x) => x.clipId === clipId);
        const len = p.clips[clipId]?.length ?? 0;
        el.style.width = a && g !== null && g >= a.startTick && len ? `${(padClipPosition(a, len, g) / len) * 100}%` : '0%';
      }
      if (beatRef.current) {
        const bar = ticksPerBar(p.timeSig);
        const beats = p.timeSig[0];
        beatRef.current.textContent =
          g === null ? '–' : `Bar ${Math.floor(g / bar) + 1} · ${Math.floor((g % bar) / (bar / beats)) + 1}/${beats}`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const stateOf = (clipId: string) => {
    const pending = snap.pending.find((x) => x.clipId === clipId)?.action;
    const active = snap.active.some((x) => x.clipId === clipId);
    return { active, pending };
  };

  return (
    <div className="editor pad-view">
      <PadToolbar banks={banks} bank={bank} perf={perf} playing={playing} beatRef={beatRef} anyActive={snap.active.length > 0} />
      <div className="pad-grid" role="grid" aria-label="Pads">
        {visible.map((slot, i) => (
          <Pad
            key={slot.clipId}
            slot={slot}
            index={bank * PADS_PER_BANK + i}
            keyLabel={KEYS[i]}
            state={stateOf(slot.clipId)}
            progressRef={(el) => {
              if (el) progress.current.set(slot.clipId, el);
              else progress.current.delete(slot.clipId);
            }}
          />
        ))}
        {visible.length === 0 && <p className="fx-empty">No clips yet – add tracks or hum a loop below.</p>}
      </div>
    </div>
  );
}

/** Taktgrenzen im Fortschrittsbalken; bei langen Clips nur jeden 4. Takt, damit es lesbar bleibt. */
function barMarks(bars: number): number[] {
  const step = bars > 16 ? 4 : 1;
  const marks: number[] = [];
  for (let k = step; k < bars; k += step) marks.push(k);
  return marks;
}

function Pad({
  slot,
  index,
  keyLabel,
  state,
  progressRef,
}: {
  slot: PadSlot;
  index: number;
  keyLabel: string;
  state: { active: boolean; pending?: 'start' | 'stop' };
  progressRef: (el: HTMLSpanElement | null) => void;
}) {
  const clip = useProject((p) => p.clips[slot.clipId]);
  const track = useProject((p) => p.tracks.find((t) => t.id === p.clips[slot.clipId]?.trackId));
  const bars = useProject((p) => Math.round((p.clips[slot.clipId]?.length ?? 0) / ticksPerBar(p.timeSig)));
  if (!clip || !track) return null;
  const cls = ['pad', state.active ? 'on' : '', state.pending === 'start' ? 'wait-start' : '', state.pending === 'stop' ? 'wait-stop' : ''].join(' ');
  const setMode = (m: PadMode) => (e: React.MouseEvent) => {
    e.stopPropagation();
    pad.setPadStartMode(slot.clipId, m);
  };
  return (
    <div
      className={cls}
      role="button"
      tabIndex={-1}
      aria-pressed={state.active}
      aria-label={`Pad ${index + 1}: ${clip.name}`}
      style={{ '--track': track.color } as React.CSSProperties}
      onPointerDown={(e) => {
        if (e.button === 0) pad.togglePadAt(index);
      }}
    >
      <div className="pad-top">
        <span className="pad-key" title={`Key ${keyLabel}`}>
          {keyLabel}
        </span>
        <span className="pad-state">
          {state.pending === 'start' ? 'starting …' : state.pending === 'stop' ? 'stopping …' : state.active ? 'playing' : ''}
        </span>
      </div>
      <div className="pad-name">{clip.name}</div>
      <div className="pad-meta">
        {track.name} · {bars} bar{bars === 1 ? '' : 's'}
      </div>
      <div className="pad-progress" aria-hidden="true">
        <span ref={progressRef} />
        {barMarks(bars).map((k) => (
          <i key={k} style={{ left: `${(k / bars) * 100}%` }} />
        ))}
      </div>
      <div className="seg pad-modes" role="group" aria-label="Start mode" onPointerDown={(e) => e.stopPropagation()}>
        <button className={`btn ${slot.mode === 'start' ? 'on' : ''}`} aria-pressed={slot.mode === 'start'} onClick={setMode('start')} title="Starts at the beginning of the clip">
          From top
        </button>
        <button
          className={`btn ${slot.mode === 'sync' ? 'on' : ''}`}
          aria-pressed={slot.mode === 'sync'}
          onClick={setMode('sync')}
          title="Comes in where the clip would be if it had been playing since bar 1"
        >
          In sync
        </button>
      </div>
    </div>
  );
}

function PadToolbar({
  banks,
  bank,
  perf,
  playing,
  beatRef,
  anyActive,
}: {
  banks: number;
  bank: number;
  perf: boolean;
  playing: boolean;
  beatRef: React.RefObject<HTMLSpanElement | null>;
  anyActive: boolean;
}) {
  const loop = useStore(pad.loopRecStore);
  const busy = loop.phase !== 'idle';
  const loopLabel =
    loop.phase === 'arming'
      ? 'Microphone …'
      : loop.phase === 'waiting'
        ? `Starting in: ${loop.countdown}`
        : loop.phase === 'recording'
          ? loop.lengthBars === 0
            ? loop.stopping
              ? 'Ends at the bar …'
              : `Bar ${loop.bar} – Stop`
            : `Bar ${loop.bar}/${loop.lengthBars}`
          : loop.phase === 'analyzing'
            ? 'Analyzing …'
            : 'Hum a loop';
  return (
    <div className="rolltools pad-tools">
      <span className="pad-beat" ref={beatRef} aria-live="off">
        –
      </span>
      {banks > 1 && (
        <div className="seg" role="group" aria-label="Bank">
          {Array.from({ length: banks }, (_, b) => (
            <button key={b} className={`btn ${b === bank ? 'on' : ''}`} onClick={() => pad.setBank(b)} title={`Bank ${b + 1} (Page Up/Down)`}>
              {b + 1}
            </button>
          ))}
        </div>
      )}
      <button className="btn" onClick={pad.stopAllPads} disabled={!playing || !anyActive} title="Stop all pads at the next bar (Esc)">
        <Icon name="stop" size={14} /> <span className="lbl">Stop all</span>
      </button>
      <button
        className={`btn ${perf ? 'rec-start' : ''}`}
        onClick={() => void pad.togglePerformance()}
        aria-pressed={perf}
        title="Records when which pads play and puts that into the timeline as an arrangement"
      >
        <span className={`rec-dot ${perf ? 'blink' : ''}`} aria-hidden="true" /> <span className="lbl">{perf ? 'End performance' : 'Record performance'}</span>
      </button>
      <div className="field loop-rec">
        <label htmlFor="loop-len">Loop</label>
        <select id="loop-len" value={loop.lengthBars} disabled={busy} onChange={(e) => loop.set({ lengthBars: Number(e.target.value) })}>
          {[1, 2, 4, 8].map((b) => (
            <option key={b} value={b}>
              {b} bar{b === 1 ? '' : 's'}
            </option>
          ))}
          <option value={0}>free</option>
        </select>
        <select
          aria-label="Monitor while humming"
          value={loop.monitor}
          disabled={busy}
          onChange={(e) => loop.set({ monitor: e.target.value as 'pads' | 'click' })}
        >
          <option value="pads">With pads</option>
          <option value="click">Metronome only</option>
        </select>
        <button
          className={`btn ${busy ? 'rec-start' : ''}`}
          onClick={() => void pad.toggleLoopRecording()}
          disabled={loop.phase === 'arming' || loop.phase === 'analyzing'}
          title="Hum a new loop (headphones!). Starts at the next bar and lands on a free pad."
        >
          <span className={`rec-dot ${loop.phase === 'recording' ? 'blink' : ''}`} aria-hidden="true" /> {loopLabel}
        </button>
      </div>
    </div>
  );
}
