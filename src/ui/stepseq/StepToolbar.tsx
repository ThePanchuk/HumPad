import * as cmd from '../../app/commands';
import { useProject, useUi } from '../../app/singletons';
import { DRUM_PATTERNS, PATTERN_GROUPS } from '../../model/drumPatterns';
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
        <span className="clip-title" title="Active drum clip">
          {clipName}
        </span>
        <NumberField label="Clip length in bars" value={clipBars} min={1} max={16} width={40} onCommit={cmd.setActiveClipBars} />
        <span className="unit">bars</span>
      </div>

      <div className="field">
        <label htmlFor="pattern">Pattern</label>
        <select
          id="pattern"
          value=""
          onChange={(e) => {
            if (e.target.value) cmd.applyDrumPattern(e.target.value);
          }}
          title="Replaces the beat with a pattern (Ctrl+Z undoes it)"
        >
          <option value="">Insert beat…</option>
          {PATTERN_GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {DRUM_PATTERNS.filter((p) => p.group === group).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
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
          title="Delays every second sixteenth – more groove"
        />
        <span className="unit pct">{Math.round(swing * 100)}%</span>
      </div>

      <button className="btn" onClick={cmd.clearActiveClip} disabled={empty} title="Clear all steps">
        <Icon name="trash" /> <span className="lbl">Clear</span>
      </button>
    </div>
  );
}
