import * as cmd from '../../app/commands';
import { useProject, useUi } from '../../app/singletons';
import { DRUM_PATTERNS } from '../../model/drumPatterns';
import { ticksPerBar } from '../../model/time';
import { Icon } from '../common/Icon';
import { NumberField } from '../common/NumberField';

export function StepToolbar() {
  const clipId = useUi((s) => s.activeClipId);
  const clipName = useProject((p) => (clipId ? (p.clips[clipId]?.name ?? '') : ''));
  const swing = useProject((p) => (clipId ? (p.clips[clipId]?.swing ?? 0) : 0));
  const empty = useProject((p) => (clipId ? (p.clips[clipId]?.notes.length ?? 0) === 0 : true));
  const clipBars = useProject((p) => {
    const c = clipId ? p.clips[clipId] : undefined;
    return c ? Math.round(c.length / ticksPerBar(p.timeSig)) : 0;
  });

  return (
    <div className="rolltools steptools">
      <div className="field">
        <span className="clip-title" title="Aktiver Drum-Clip">
          {clipName}
        </span>
        <NumberField label="Clip-Länge in Takten" value={clipBars} min={1} max={16} width={40} onCommit={cmd.setActiveClipBars} />
        <span className="unit">Takte</span>
      </div>

      <div className="field">
        <label htmlFor="pattern">Vorlage</label>
        <select
          id="pattern"
          value=""
          onChange={(e) => {
            if (e.target.value) cmd.applyDrumPattern(e.target.value);
          }}
          title="Ersetzt den Beat durch eine Vorlage (Strg+Z macht es rückgängig)"
        >
          <option value="">Beat einfügen…</option>
          {DRUM_PATTERNS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="field quant">
        <label htmlFor="swing">Swing</label>
        <input
          id="swing"
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(swing * 100)}
          onChange={(e) => cmd.setSwing(Number(e.target.value) / 100)}
          title="Verzögert jede zweite Sechzehntel – mehr Groove"
        />
        <span className="unit pct">{Math.round(swing * 100)} %</span>
      </div>

      <button className="btn" onClick={cmd.clearActiveClip} disabled={empty} title="Alle Schritte löschen">
        <Icon name="trash" /> <span className="lbl">Leeren</span>
      </button>
    </div>
  );
}
