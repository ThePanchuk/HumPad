import { useEffect, useRef } from 'react';
import {
  acceptTake,
  adoptDetectedKey,
  auditionTake,
  closeRecordDialog,
  resetHumSettings,
  retake,
  updateHum,
  type RecordState,
  type SnapMode,
} from '../../app/recording';
import { CATEGORIES, PRESETS } from '../../audio/instruments/registry';
import { PITCH_CLASS_NAMES, SCALES } from '../../model/scales';
import type { GridId } from '../../model/time';
import type { Key } from '../../model/types';
import { DEFAULT_HUM_SETTINGS } from '../../pitch/convert';
import { HumPreview } from './HumPreview';

// Prüfansicht nach der Aufnahme: Ergebnis ansehen, anhören, Regler ändern (sofort neu ausgewertet), Spur anlegen.

const keyName = (k: Key) => `${PITCH_CLASS_NAMES[k.root]} ${SCALES[k.scale].label.toLowerCase()}`;
const sameKey = (a: Key, b: Key) => a.root === b.root && a.scale === b.scale;

function tuningText(cents: number): string {
  if (Math.abs(cents) < 5) return 'in tune';
  return `${Math.abs(cents)} cents ${cents < 0 ? 'flat' : 'sharp'}`;
}

const AUDITIONS = [
  { id: 'notes', label: 'Notes', title: 'Play the detected notes with the chosen sound' },
  { id: 'hum', label: 'My humming', title: 'Play your recording' },
  { id: 'both', label: 'Both', title: 'Play notes and recording together (Space)' },
] as const;

export function Review({ s, projectKey }: { s: RecordState; projectKey: Key }) {
  const r = s.review!;
  const st = s.settings;
  const detected = r.key?.key ?? null;
  const addRef = useRef<HTMLButtonElement>(null);
  useEffect(() => addRef.current?.focus(), []);
  const isDefault =
    st.sensitivity === DEFAULT_HUM_SETTINGS.sensitivity &&
    st.minNoteMs === DEFAULT_HUM_SETTINGS.minNoteMs &&
    st.splitting === DEFAULT_HUM_SETTINGS.splitting &&
    st.correctTuning === DEFAULT_HUM_SETTINGS.correctTuning;

  return (
    <>
      <HumPreview notes={r.notes} curve={r.curve} clipLength={r.clipLength} bars={r.bars} />
      <p className="rec-summary">
        <strong>
          {r.notes.length} note{r.notes.length === 1 ? '' : 's'}
        </strong>
        <span>Your tuning: {tuningText(r.tuningCents)}</span>
        <span>{r.noiseDb !== null ? `Room noise: ${r.noiseDb} dB` : 'Room noise: not measured (file)'}</span>
      </p>

      <div className="seg rec-audition" role="group" aria-label="Listen">
        {AUDITIONS.map((a) => (
          <button
            key={a.id}
            className={`btn ${s.auditioning === a.id ? 'on' : ''}`}
            aria-pressed={s.auditioning === a.id}
            title={a.title}
            onClick={() => void auditionTake(a.id)}
          >
            {s.auditioning === a.id ? '■' : '▶'} {a.label}
          </button>
        ))}
      </div>

      <div className="rec-grid">
        <label className="rec-label" htmlFor="rev-preset">
          Sound
        </label>
        <select id="rev-preset" value={s.presetId} onChange={(e) => s.set({ presetId: e.target.value })}>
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
          <select id="rec-grid" value={s.grid} onChange={(e) => updateHum({ grid: e.target.value as GridId })}>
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
            onChange={(e) => updateHum({ strength: Number(e.target.value) / 100 })}
          />
          <span className="unit rec-val">{Math.round(s.strength * 100)}%</span>
        </div>

        <label className="rec-label" htmlFor="rec-snap">
          Snap to key
        </label>
        <div className="field rec-key">
          <select id="rec-snap" value={s.snap} onChange={(e) => updateHum({ snap: e.target.value as SnapMode })}>
            <option value="off">Off</option>
            <option value="project">{keyName(projectKey)} (project)</option>
            <option value="detected" disabled={!detected}>
              {detected ? `${keyName(detected)} (detected)` : 'Detected key'}
            </option>
          </select>
          {detected && (
            <span className="rec-detected">
              Sounds like {keyName(detected)}
              {r.key!.score < 0.6 ? ' (unsure)' : ''}
            </span>
          )}
          {detected && !sameKey(detected, projectKey) && (
            <button className="btn small" onClick={adoptDetectedKey} title="Change the project key (can be undone)">
              Use as project key
            </button>
          )}
        </div>

        <span className="rec-label">Tuning</span>
        <label className="check" title="If you hum slightly flat or sharp throughout, that offset is removed before rounding to notes.">
          <input
            type="checkbox"
            checked={st.correctTuning}
            onChange={(e) => updateHum({ settings: { correctTuning: e.target.checked } })}
          />
          Correct my tuning ({tuningText(r.tuningCents)})
        </label>

        <Slider
          id="rec-sens"
          label="Sensitivity"
          title="Higher: quiet or breathy notes count too. Lower: only clear, loud notes."
          min={0}
          max={100}
          step={5}
          value={st.sensitivity}
          unit="%"
          onChange={(v) => updateHum({ settings: { sensitivity: v } })}
        />
        <Slider
          id="rec-minlen"
          label="Shortest note"
          title="Shorter detected notes are dropped."
          min={40}
          max={300}
          step={10}
          value={st.minNoteMs}
          unit=" ms"
          onChange={(v) => updateHum({ settings: { minNoteMs: v } })}
        />
        <Slider
          id="rec-split"
          label="Note splitting"
          title="Higher: small pitch changes, dips and short dropouts start a new note. Lower: glides, wobbles and short dropouts stay one note."
          min={0}
          max={100}
          step={5}
          value={st.splitting}
          unit="%"
          onChange={(v) => updateHum({ settings: { splitting: v } })}
        />
      </div>

      {r.notes.length === 0 && (
        <p className="rec-error" role="alert">
          No notes detected. Raise the sensitivity or record again – hum a little louder, e.g. “mmm” or “doo”.
        </p>
      )}

      <div className="dialog-btns rec-btns">
        <button className="btn ghost" onClick={retake}>
          Record again
        </button>
        <button
          className="btn ghost"
          onClick={resetHumSettings}
          disabled={isDefault}
          title="Reset sensitivity, shortest note, splitting and tuning correction"
        >
          Reset detection
        </button>
        <span className="spacer" />
        <button className="btn" onClick={closeRecordDialog}>
          Cancel
        </button>
        <button ref={addRef} className="btn primary" onClick={acceptTake} disabled={r.notes.length === 0}>
          Add track
        </button>
      </div>
    </>
  );
}

function Slider(p: {
  id: string;
  label: string;
  title: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <>
      <label className="rec-label" htmlFor={p.id} title={p.title}>
        {p.label}
      </label>
      <div className="field" title={p.title}>
        <input
          id={p.id}
          type="range"
          min={p.min}
          max={p.max}
          step={p.step}
          value={p.value}
          onChange={(e) => p.onChange(Number(e.target.value))}
        />
        <span className="unit rec-val">
          {p.value}
          {p.unit}
        </span>
      </div>
    </>
  );
}
