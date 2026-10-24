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
  { v: 1, label: '1 Takt' },
  { v: 2, label: '2 Takte' },
  { v: 4, label: '4 Takte' },
  { v: 8, label: '8 Takte' },
  { v: 0, label: 'Frei (bis Stopp)' },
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
        <h2 id="rec-title">Melodie einsummen</h2>

        {s.phase === 'setup' && (
          <>
            <p className="rec-hint">
              Bitte <strong>Kopfhörer</strong> benutzen – sonst hört das Mikrofon das Metronom und die Spuren mit.
              Nach einem Takt Vorzähler geht die Aufnahme los.
            </p>
            {EMBEDDED && (
              <p className="rec-hint warn">
                In dieser eingebetteten Testversion ist das Mikrofon gesperrt. So geht es trotzdem: mit der
                Sprachmemo-App summen (zum Tempo {bpm} BPM) und die Datei unten mit „Audiodatei analysieren“ laden.
              </p>
            )}

            <div className="rec-grid">
              <span className="rec-label">Mithören</span>
              <div className="seg" role="group" aria-label="Mithören">
                <button
                  className={`btn ${s.monitor === 'click' ? 'on' : ''}`}
                  aria-pressed={s.monitor === 'click'}
                  onClick={() => s.set({ monitor: 'click' })}
                >
                  Nur Metronom
                </button>
                <button
                  className={`btn ${s.monitor === 'tracks' ? 'on' : ''}`}
                  aria-pressed={s.monitor === 'tracks'}
                  onClick={() => s.set({ monitor: 'tracks' })}
                >
                  Metronom + Spuren
                </button>
              </div>

              <label className="rec-label" htmlFor="rec-length">
                Länge
              </label>
              <select id="rec-length" value={s.lengthBars} onChange={(e) => s.set({ lengthBars: Number(e.target.value) })}>
                {LENGTHS.map((l) => (
                  <option key={l.v} value={l.v}>
                    {l.label}
                  </option>
                ))}
              </select>

              <label className="rec-label" htmlFor="rec-preset">
                Klang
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
                Quantisieren
              </label>
              <div className="field">
                <select id="rec-grid" value={s.grid} onChange={(e) => s.set({ grid: e.target.value as GridId })}>
                  <option value="1/4">1/4</option>
                  <option value="1/8">1/8</option>
                  <option value="1/16">1/16</option>
                </select>
                <input
                  type="range"
                  aria-label="Stärke der Quantisierung"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(s.strength * 100)}
                  onChange={(e) => s.set({ strength: Number(e.target.value) / 100 })}
                />
                <span className="unit pct">{Math.round(s.strength * 100)} %</span>
              </div>

              <span className="rec-label">Tonart</span>
              <label className="check">
                <input type="checkbox" checked={s.snapKey} onChange={(e) => s.set({ snapKey: e.target.checked })} />
                In {PITCH_CLASS_NAMES[key.root]} {SCALES[key.scale].label} einrasten
              </label>

              <span className="rec-label">Latenz</span>
              <div className="field rec-latency">
                <span title={s.calibratedMs !== null ? 'gemessen' : 'vom Gerät geschätzt'}>
                  ≈ {latencyMs} ms {s.calibratedMs !== null ? '(gemessen)' : '(geschätzt)'}
                </span>
                <NumberField
                  label="Korrektur in Millisekunden"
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
                  title="Kopfhörer ab, Lautsprecher an: HumPad spielt 8 Klicks und misst, wie spät das Mikrofon sie hört."
                >
                  Messen
                </button>
              </div>
            </div>

            {s.error && (
              <p className="rec-error" role="alert">
                {s.error}
              </p>
            )}

            <div className="dialog-btns rec-btns">
              <button className="btn ghost" onClick={() => fileRef.current?.click()} title="Sprachmemo oder andere Aufnahme auswerten">
                Audiodatei analysieren…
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
                Abbrechen
              </button>
              <button ref={startRef} className="btn rec-start" onClick={() => void startRecording()}>
                <span className="rec-dot" aria-hidden="true" /> Aufnahme starten
              </button>
            </div>
          </>
        )}

        {s.phase === 'arming' && <p className="rec-status">Mikrofon wird gestartet …</p>}

        {s.phase === 'countin' && (
          <div className="rec-live">
            <div className="rec-count" aria-live="assertive">
              {s.countdown}
            </div>
            <p className="rec-status">Vorzähler – gleich geht’s los</p>
            <button className="btn" onClick={closeRecordDialog}>
              Abbrechen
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
              <span className="rec-dot blink" aria-hidden="true" /> Aufnahme läuft – Takt {s.bar}
              {s.lengthBars > 0 ? ` von ${s.lengthBars}` : ''}
            </p>
            <button className="btn rec-start" onClick={() => void finishRecording()}>
              ■ Stopp
            </button>
          </div>
        )}

        {s.phase === 'analyzing' && <p className="rec-status">Werte aus …</p>}
        {s.phase === 'calibrating' && (
          <p className="rec-status">Messe die Latenz – bitte still sein, die Klicks kommen aus dem Lautsprecher …</p>
        )}
      </div>
    </div>
  );
}
