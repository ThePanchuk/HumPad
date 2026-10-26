import { useEffect, useRef, useState } from 'react';
import { selectTrack, toggleTrackFlag } from '../../app/commands';
import * as mix from '../../app/mixerCommands';
import { engine, useProject, useUi } from '../../app/singletons';
import { EFFECTS, effectDef, formatParam, type EffectType, type ParamDef } from '../../model/effects';
import { MAX_DB, MIN_DB } from '../../model/ops/mixer';
import type { EffectInstance, Track } from '../../model/types';
import { Icon } from '../common/Icon';

// Mixer: Kanalzüge (Lautstärke, Panorama, Stumm/Solo, Pegel) und darunter die
// Effektkette der gewählten Spur. Pegel werden per rAF direkt ins DOM geschrieben.

const dbText = (db: number) => (db <= MIN_DB ? '−∞' : `${db > 0 ? '+' : db < 0 ? '−' : ''}${Math.abs(db).toFixed(1)} dB`);
const panText = (pan: number) => (Math.abs(pan) < 0.01 ? 'Center' : pan < 0 ? `L ${Math.round(-pan * 100)}` : `R ${Math.round(pan * 100)}`);
/** Pegel −60…0 dBFS → Füllhöhe 0…100 %. */
const meterPct = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));

export function MixerView() {
  const tracks = useProject((p) => p.tracks);
  const masterDb = useProject((p) => p.master.volumeDb);
  const activeTrackId = useUi((s) => s.activeTrackId);
  const meters = useRef(new Map<string, HTMLSpanElement>());

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33 || !engine.ready) return;
      last = now;
      const lv = engine.levels();
      for (const [id, el] of meters.current) {
        const db = id === 'master' ? lv.master : (lv.tracks[id] ?? -Infinity);
        el.style.height = `${meterPct(db)}%`;
        el.classList.toggle('hot', db > -3);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const meterRef = (id: string) => (el: HTMLSpanElement | null) => {
    if (el) meters.current.set(id, el);
    else meters.current.delete(id);
  };
  const active = tracks.find((t) => t.id === activeTrackId) ?? tracks[0];

  return (
    <div className="editor mixer-view">
      <div className="strips" role="list" aria-label="Channel strips">
        {tracks.map((t) => (
          <Strip key={t.id} track={t} active={t.id === active?.id} meterRef={meterRef(t.id)} />
        ))}
        <div className="strip master" role="listitem">
          <div className="strip-name">Master</div>
          <div className="strip-fx-count" title="Protects against clipping">
            Limiter −1 dB
          </div>
          <Fader value={masterDb} label="Master volume" onChange={mix.setMaster} meterRef={meterRef('master')} />
          <div className="strip-db">{dbText(masterDb)}</div>
        </div>
      </div>
      {active && <EffectPanel track={active} />}
    </div>
  );
}

function Strip({ track, active, meterRef }: { track: Track; active: boolean; meterRef: (el: HTMLSpanElement | null) => void }) {
  const fxOn = track.effects.filter((e) => e.enabled).length;
  return (
    <div
      className={`strip ${active ? 'active' : ''}`}
      role="listitem"
      style={{ '--track': track.color } as React.CSSProperties}
      onClick={() => selectTrack(track.id)}
    >
      <div className="strip-name" title={track.name}>
        {track.name}
      </div>
      <div className="strip-fx-count" title="Active effects">
        {fxOn ? `${fxOn} effect${fxOn === 1 ? '' : 's'}` : 'no effects'}
      </div>
      <Fader value={track.volumeDb} label={`Volume ${track.name}`} onChange={(v) => mix.setVolume(track.id, v)} meterRef={meterRef} />
      <div className="strip-db">{dbText(track.volumeDb)}</div>
      <input
        type="range"
        className="pan"
        aria-label={`Pan ${track.name}`}
        title="Pan (double-click: center)"
        min={-1}
        max={1}
        step={0.05}
        value={track.pan}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => mix.setPan(track.id, Number(e.target.value))}
        onDoubleClick={() => mix.setPan(track.id, 0)}
      />
      <div className="strip-pan">{panText(track.pan)}</div>
      <div className="strip-btns" onClick={(e) => e.stopPropagation()}>
        <button
          className={`btn tiny ${track.mute ? 'on mute' : ''}`}
          aria-pressed={track.mute}
          onClick={() => toggleTrackFlag(track.id, 'mute')}
          title="Mute"
        >
          M
        </button>
        <button
          className={`btn tiny ${track.solo ? 'on solo' : ''}`}
          aria-pressed={track.solo}
          onClick={() => toggleTrackFlag(track.id, 'solo')}
          title="Solo"
        >
          S
        </button>
      </div>
    </div>
  );
}

function Fader({
  value,
  label,
  onChange,
  meterRef,
}: {
  value: number;
  label: string;
  onChange(v: number): void;
  meterRef: (el: HTMLSpanElement | null) => void;
}) {
  return (
    <div className="fader-wrap" onClick={(e) => e.stopPropagation()}>
      <div className="meter" aria-hidden="true">
        <span ref={meterRef} />
      </div>
      <input
        type="range"
        className="fader"
        aria-label={label}
        title={`${label} (double-click: 0 dB)`}
        min={MIN_DB}
        max={MAX_DB}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(0)}
      />
    </div>
  );
}

function EffectPanel({ track }: { track: Track }) {
  const [fadeBars, setFadeBars] = useState(2);
  const hasAutomation = track.automation.volume.length > 0;
  return (
    <section className="fx-panel" aria-label={`Effects for ${track.name}`} style={{ '--track': track.color } as React.CSSProperties}>
      <header className="fx-head">
        <h2>
          Effects <span className="for">for {track.name}</span>
        </h2>
        <select
          aria-label="Add effect"
          value=""
          onChange={(e) => {
            if (e.target.value) mix.insertEffect(track.id, e.target.value as EffectType);
          }}
        >
          <option value="">+ Add effect…</option>
          {EFFECTS.map((d) => (
            <option key={d.type} value={d.type}>
              {d.label} – {d.description}
            </option>
          ))}
        </select>
        <div className="fx-fades">
          <span className="rec-label">Fade</span>
          <select aria-label="Fade length" value={fadeBars} onChange={(e) => setFadeBars(Number(e.target.value))}>
            {[1, 2, 4, 8].map((b) => (
              <option key={b} value={b}>
                {b} bar{b === 1 ? '' : 's'}
              </option>
            ))}
          </select>
          <button className="btn small" onClick={() => mix.fadeIn(track.id, fadeBars)} title="Slowly raise the volume at the start of the track">
            Fade in
          </button>
          <button className="btn small" onClick={() => mix.fadeOut(track.id, fadeBars)} title="Slowly fade out the volume at the end of the track">
            Fade out
          </button>
          <button className="btn small ghost" onClick={() => mix.clearFades(track.id)} disabled={!hasAutomation} title="Delete all volume points of this track">
            Clear curve
          </button>
        </div>
      </header>
      {track.effects.length === 0 ? (
        <p className="fx-empty">No effects yet. Try e.g. “Reverb” for more space or “Echo” for repeats in time.</p>
      ) : (
        <div className="fx-list">
          {track.effects.map((e, i) => (
            <EffectCard key={e.id} track={track} fx={e} first={i === 0} last={i === track.effects.length - 1} />
          ))}
        </div>
      )}
    </section>
  );
}

function EffectCard({ track, fx, first, last }: { track: Track; fx: EffectInstance; first: boolean; last: boolean }) {
  const def = effectDef(fx.type);
  if (!def) return null;
  return (
    <div className={`fx-card ${fx.enabled ? '' : 'off'}`}>
      <div className="fx-card-head">
        <label className="check fx-toggle" title="Effect on/off">
          <input type="checkbox" checked={fx.enabled} onChange={() => mix.switchEffect(track.id, fx.id)} />
          <strong>{def.label}</strong>
        </label>
        <div className="group">
          <button className="btn icon small" disabled={first} onClick={() => mix.shiftEffect(track.id, fx.id, -1)} aria-label="Earlier in the chain" title="Earlier in the chain">
            ↑
          </button>
          <button className="btn icon small" disabled={last} onClick={() => mix.shiftEffect(track.id, fx.id, 1)} aria-label="Later in the chain" title="Later in the chain">
            ↓
          </button>
          <button className="btn icon small" onClick={() => mix.deleteEffect(track.id, fx.id)} aria-label="Remove effect" title="Remove effect">
            <Icon name="trash" size={14} />
          </button>
        </div>
      </div>
      {def.params.map((p) => (
        <ParamControl key={p.key} def={p} value={fx.params[p.key] ?? p.default} onChange={(v) => mix.setParam(track.id, fx.id, p.key, v)} />
      ))}
    </div>
  );
}

function ParamControl({ def, value, onChange }: { def: ParamDef; value: number; onChange(v: number): void }) {
  if (def.choices) {
    return (
      <label className="fx-param">
        <span>{def.label}</span>
        <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
          {def.choices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  // Logarithmische Regler (Frequenz) laufen intern über 0…1000.
  const toSlider = (v: number) => (def.log ? (Math.log(v / def.min) / Math.log(def.max / def.min)) * 1000 : v);
  const fromSlider = (s: number) => (def.log ? Math.round(def.min * (def.max / def.min) ** (s / 1000)) : s);
  return (
    <label className="fx-param">
      <span>{def.label}</span>
      <input
        type="range"
        min={def.log ? 0 : def.min}
        max={def.log ? 1000 : def.max}
        step={def.log ? 1 : def.step}
        value={toSlider(value)}
        onChange={(e) => onChange(fromSlider(Number(e.target.value)))}
        onDoubleClick={() => onChange(def.default)}
        title="Double-click: default value"
      />
      <span className="fx-value">{formatParam(def, value)}</span>
    </label>
  );
}
