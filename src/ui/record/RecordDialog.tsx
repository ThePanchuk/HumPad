import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import {
  analyzeFile,
  calibrateLatency,
  closeRecordDialog,
  effectiveLatency,
  finishRecording,
  recordStore,
  setLatency,
  startRecording,
} from '../../app/recording';
import { useProject } from '../../app/singletons';
import { CATEGORIES, PRESETS } from '../../audio/instruments/registry';
import { noteName, PITCH_CLASS_NAMES, SCALES } from '../../model/scales';
import type { GridId } from '../../model/time';
import { NumberField } from '../common/NumberField';

/** Als claude.ai-Artefakt eingebettet: dort ist kein Mikrofon erlaubt. */
const EMBEDDED = typeof (window as Window & { claude?: { use?: unknown } }).claude?.use === 'function';

const LENGTHS = [
  { v: 1, label: '1 bar' },
  { v: 2, label: '2 bars' },
  { v: 4, label: '4 bars' },
  { v: 8, label: '8 bars' },
  { v: 0, label: 'Free (until Stop)' },
];

export function RecordDialog() {
  const s = useStore(recordStore);
  const key = useProject((p) => p.key);
  const bpm = useProject((p) => p.bpm);
  const fileRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (s.open && s.phase === 'setup') startRef.current?.focus();
  }, [s.open, s.phase]);

  if (!s.open) return null;
  const busy = s.phase !== 'setup';
  const latencyMs = Math.round(effectiveLatency() * 1000);

  return (
    <div className="dialog-backdrop" onClick={() => !busy && closeRecordDialog()}>
      <div
        className="dialog record"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rec-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="rec-title">Hum a melody</h2>

        {s.phase === 'setup' && (
          <>
            <p className="rec-hint">
              Please use <strong>headphones</strong> – otherwise the microphone also picks up the metronome and the tracks.
              Recording starts after a one-bar count-in.
            </p>
            {EMBEDDED && (
              <p className="rec-hint warn">
                The microphone is blocked in this embedded test version. Here is how it still works: hum into your
                voice memo app (at {bpm} BPM) and load the file below with “Analyze audio file”.
              </p>
            )}

            <div className="rec-grid">
              <span className="rec-label">Monitor</span>
              <div className="seg" role="group" aria-label="Monitor">
                <button
                  className={`btn ${s.monitor === 'click' ? 'on' : ''}`}
                  aria-pressed={s.monitor === 'click'}
                  onClick={() => s.set({ monitor: 'click' })}
                >
                  Metronome only
                </button>
                <button
                  className={`btn ${s.monitor === 'tracks' ? 'on' : ''}`}
                  aria-pressed={s.monitor === 'tracks'}
                  onClick={() => s.set({ monitor: 'tracks' })}
                >
                  Metronome + tracks
                </button>
              </div>

              <label className="rec-label" htmlFor="rec-length">
                Length
              </label>
              <select id="rec-length" value={s.lengthBars} onChange={(e) => s.set({ lengthBars: Number(e.target.value) })}>
                {LENGTHS.map((l) => (
                  <option key={l.v} value={l.v}>
                    {l.label}
                  </option>
                ))}
              </select>

              <label className="rec-label" htmlFor="rec-preset">
                Sound
              </label>
              <select id="rec-preset" value={s.presetId} onChange={(e) => s.set({ presetId: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <optgroup key={c.id} label={c.label}>
                    {PRESETS.filter((p) => p.category === c.id).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              <label className="rec-label" htmlFor="rec-grid">
                Quantize
              </label>
              <div className="field">
                <select id="rec-grid" value={s.grid} onChange={(e) => s.set({ grid: e.target.value as GridId })}>
                  <option value="1/4">1/4</option>
                  <option value="1/8">1/8</option>
                  <option value="1/16">1/16</option>
                </select>
                <input
                  type="range"
                  aria-label="Quantize strength"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(s.strength * 100)}
                  onChange={(e) => s.set({ strength: Number(e.target.value) / 100 })}
                />
                <span className="unit pct">{Math.round(s.strength * 100)}%</span>
              </div>

              <span className="rec-label">Key</span>
              <label className="check">
                <input type="checkbox" checked={s.snapKey} onChange={(e) => s.set({ snapKey: e.target.checked })} />
                Snap to {PITCH_CLASS_NAMES[key.root]} {SCALES[key.scale].label}
              </label>

              <span className="rec-label">Latency</span>
              <div className="field rec-latency">
                <span title={s.calibratedMs !== null ? 'measured' : 'estimated by the device'}>
                  ≈ {latencyMs} ms {s.calibratedMs !== null ? '(measured)' : '(estimated)'}
                </span>
                <NumberField
                  label="Correction in milliseconds"
                  value={s.offsetMs}
                  min={-300}
                  max={300}
                  step={5}
                  width={56}
                  onCommit={(v) => setLatency(v)}
                />
                <span className="unit">ms</span>
                <button
                  className="btn small"
                  onClick={() => void calibrateLatency()}
                  title="Headphones off, speakers on: HumPad plays 8 clicks and measures how late the microphone hears them."
                >
                  Measure
                </button>
              </div>
            </div>

            {s.error && (
              <p className="rec-error" role="alert">
                {s.error}
              </p>
            )}

            <div className="dialog-btns rec-btns">
              <button className="btn ghost" onClick={() => fileRef.current?.click()} title="Analyze a voice memo or another recording">
                Analyze audio file…
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void analyzeFile(f);
                }}
              />
              <span className="spacer" />
              <button className="btn" onClick={closeRecordDialog}>
                Cancel
              </button>
              <button ref={startRef} className="btn rec-start" onClick={() => void startRecording()}>
                <span className="rec-dot" aria-hidden="true" /> Start recording
              </button>
            </div>
          </>
        )}

        {s.phase === 'arming' && <p className="rec-status">Starting the microphone …</p>}

        {s.phase === 'countin' && (
          <div className="rec-live">
            <div className="rec-count" aria-live="assertive">
              {s.countdown}
            </div>
            <p className="rec-status">Count-in – here we go</p>
            <button className="btn" onClick={closeRecordDialog}>
              Cancel
            </button>
          </div>
        )}

        {s.phase === 'recording' && (
          <div className="rec-live">
            <div className="rec-note" aria-live="polite">
              {s.live.midi !== null ? noteName(Math.round(s.live.midi)) : '–'}
            </div>
            <div className="rec-meter" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.round(s.live.level * 400))}%` }} />
            </div>
            <p className="rec-status">
              <span className="rec-dot blink" aria-hidden="true" /> Recording – bar {s.bar}
              {s.lengthBars > 0 ? ` of ${s.lengthBars}` : ''}
            </p>
            <button className="btn rec-start" onClick={() => void finishRecording()}>
              ■ Stop
            </button>
          </div>
        )}

        {s.phase === 'analyzing' && <p className="rec-status">Analyzing …</p>}
        {s.phase === 'calibrating' && (
          <p className="rec-status">Measuring the latency – please stay quiet, the clicks come from the speaker …</p>
        )}
      </div>
    </div>
  );
}
