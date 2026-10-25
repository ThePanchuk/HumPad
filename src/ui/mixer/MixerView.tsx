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

const dbText = (db: number) => (db <= MIN_DB ? '−∞' : `${db > 0 ? '+' : db < 0 ? '−' : ''}${Math.abs(db).toFixed(1).replace('.', ',')} dB`);
const panText = (pan: number) => (Math.abs(pan) < 0.01 ? 'Mitte' : pan < 0 ? `L ${Math.round(-pan * 100)}` : `R ${Math.round(pan * 100)}`);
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
      <div className="strips" role="list" aria-label="Kanalzüge">
        {tracks.map((t) => (
          <Strip key={t.id} track={t} active={t.id === active?.id} meterRef={meterRef(t.id)} />
        ))}
        <div className="strip master" role="listitem">
          <div className="strip-name">Master</div>
          <div className="strip-fx-count" title="Schützt vor Übersteuerung">
            Limiter −1 dB
          </div>
          <Fader value={masterDb} label="Master-Lautstärke" onChange={mix.setMaster} meterRef={meterRef('master')} />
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
      <div className="strip-fx-count" title="Aktive Effekte">
        {fxOn ? `${fxOn} Effekt${fxOn === 1 ? '' : 'e'}` : 'keine Effekte'}
      </div>
      <Fader value={track.volumeDb} label={`Lautstärke ${track.name}`} onChange={(v) => mix.setVolume(track.id, v)} meterRef={meterRef} />
      <div className="strip-db">{dbText(track.volumeDb)}</div>
      <input
        type="range"
        className="pan"
        aria-label={`Panorama ${track.name}`}
        title="Panorama (Doppelklick: Mitte)"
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
          title="Stumm"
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
        title={`${label} (Doppelklick: 0 dB)`}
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
    <section className="fx-panel" aria-label={`Effekte für ${track.name}`} style={{ '--track': track.color } as React.CSSProperties}>
      <header className="fx-head">
        <h2>
          Effekte <span className="for">für {track.name}</span>
        </h2>
        <select
          aria-label="Effekt hinzufügen"
          value=""
          onChange={(e) => {
            if (e.target.value) mix.insertEffect(track.id, e.target.value as EffectType);
          }}
        >
          <option value="">+ Effekt hinzufügen…</option>
          {EFFECTS.map((d) => (
            <option key={d.type} value={d.type}>
              {d.label} – {d.description}
            </option>
          ))}
        </select>
        <div className="fx-fades">
          <span className="rec-label">Fade</span>
          <select aria-label="Fade-Länge" value={fadeBars} onChange={(e) => setFadeBars(Number(e.target.value))}>
            {[1, 2, 4, 8].map((b) => (
              <option key={b} value={b}>
                {b} Takt{b === 1 ? '' : 'e'}
              </option>
            ))}
          </select>
          <button className="btn small" onClick={() => mix.fadeIn(track.id, fadeBars)} title="Lautstärke am Anfang der Spur langsam hochfahren">
            Fade-In
          </button>
          <button className="btn small" onClick={() => mix.fadeOut(track.id, fadeBars)} title="Lautstärke am Ende der Spur langsam ausblenden">
            Fade-Out
          </button>
          <button className="btn small ghost" onClick={() => mix.clearFades(track.id)} disabled={!hasAutomation} title="Alle Lautstärke-Punkte dieser Spur löschen">
            Kurve löschen
          </button>
        </div>
      </header>
      {track.effects.length === 0 ? (
        <p className="fx-empty">Noch keine Effekte. Probier z. B. „Hall“ für mehr Raum oder „Echo“ für Wiederholungen im Takt.</p>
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
        <label className="check fx-toggle" title="Effekt an/aus">
          <input type="checkbox" checked={fx.enabled} onChange={() => mix.switchEffect(track.id, fx.id)} />
          <strong>{def.label}</strong>
        </label>
        <div className="group">
          <button className="btn icon small" disabled={first} onClick={() => mix.shiftEffect(track.id, fx.id, -1)} aria-label="Früher in der Kette" title="Früher in der Kette">
            ↑
          </button>
          <button className="btn icon small" disabled={last} onClick={() => mix.shiftEffect(track.id, fx.id, 1)} aria-label="Später in der Kette" title="Später in der Kette">
            ↓
          </button>
          <button className="btn icon small" onClick={() => mix.deleteEffect(track.id, fx.id)} aria-label="Effekt entfernen" title="Effekt entfernen">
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
        title="Doppelklick: Standardwert"
      />
      <span className="fx-value">{formatParam(def, value)}</span>
    </label>
  );
}
