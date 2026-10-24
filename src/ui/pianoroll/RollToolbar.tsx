import * as cmd from '../../app/commands';
import { uiStore, useProject, useUi } from '../../app/singletons';
import { PITCH_CLASS_NAMES, SCALE_IDS, SCALES } from '../../model/scales';
import { GRIDS, ticksPerBar, type GridId } from '../../model/time';
import type { ScaleId } from '../../model/types';
import { Icon } from '../common/Icon';
import { NumberField } from '../common/NumberField';

export function RollToolbar() {
  const tool = useUi((s) => s.tool);
  const grid = useUi((s) => s.grid);
  const snap = useUi((s) => s.snap);
  const strength = useUi((s) => s.quantizeStrength);
  const ends = useUi((s) => s.quantizeEnds);
  const showScale = useUi((s) => s.showScale);
  const selCount = useUi((s) => s.selection.size);
  const key = useProject((p) => p.key);
  const activeClipId = useUi((s) => s.activeClipId);
  const clipBars = useProject((p) => {
    const c = activeClipId ? p.clips[activeClipId] : undefined;
    return c ? Math.round(c.length / ticksPerBar(p.timeSig)) : 0;
  });
  const clipName = useProject((p) => (activeClipId ? (p.clips[activeClipId]?.name ?? '') : ''));
  const showCurve = useUi((s) => s.showPitchCurve);
  const hasCurve = useProject((p) => !!(activeClipId && p.clips[activeClipId]?.pitchCurve?.length));
  const set = uiStore.getState().set;

  return (
    <div className="rolltools">
      <div className="field">
        <span className="clip-title" title="Aktiver Clip">
          {clipName}
        </span>
        <NumberField label="Clip-Länge in Takten" value={clipBars} min={1} max={64} width={40} onCommit={cmd.setActiveClipBars} />
        <span className="unit">Takte</span>
      </div>

      <div className="seg" role="group" aria-label="Werkzeug">
        <button
          className={`btn ${tool === 'draw' ? 'on' : ''}`}
          onClick={() => set({ tool: 'draw' })}
          title="Zeichnen (B): Klick setzt Note, Ziehen bestimmt die Länge"
          aria-pressed={tool === 'draw'}
        >
          <Icon name="pencil" /> <span className="lbl">Zeichnen</span>
        </button>
        <button
          className={`btn ${tool === 'select' ? 'on' : ''}`}
          onClick={() => set({ tool: 'select' })}
          title="Auswählen (V): Rahmen ziehen, Doppelklick setzt Note"
          aria-pressed={tool === 'select'}
        >
          <Icon name="select" /> <span className="lbl">Auswählen</span>
        </button>
      </div>

      <button
        className="btn"
        onClick={cmd.deleteSelection}
        disabled={selCount === 0}
        title="Ausgewählte Noten löschen (Entf)"
      >
        <Icon name="trash" /> <span className="lbl">Löschen</span>
      </button>

      <div className="field">
        <label htmlFor="grid">Raster</label>
        <select id="grid" value={grid} onChange={(e) => set({ grid: e.target.value as GridId })}>
          {GRIDS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
        <button
          className={`btn icon toggle ${snap ? 'on' : ''}`}
          onClick={() => set({ snap: !snap })}
          aria-pressed={snap}
          title="Am Raster einrasten (Alt beim Ziehen kehrt es um)"
          aria-label="Einrasten"
        >
          <Icon name="magnet" />
        </button>
      </div>

      <div className="field quant">
        <label htmlFor="qstrength">Stärke</label>
        <input
          id="qstrength"
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(strength * 100)}
          onChange={(e) => set({ quantizeStrength: Number(e.target.value) / 100 })}
        />
        <span className="unit pct">{Math.round(strength * 100)} %</span>
        <label className="check" title="Auch Notenenden ausrichten">
          <input type="checkbox" checked={ends} onChange={(e) => set({ quantizeEnds: e.target.checked })} />
          Enden
        </label>
        <button className="btn" onClick={cmd.quantize} title="Quantisieren (Q) – Auswahl oder alle Noten">
          <Icon name="wand" /> Quantisieren{selCount ? ` (${selCount})` : ''}
        </button>
      </div>

      <div className="field">
        <label htmlFor="keyroot">Tonart</label>
        <select
          id="keyroot"
          value={key.root}
          onChange={(e) => cmd.setKey({ ...key, root: Number(e.target.value) })}
        >
          {PITCH_CLASS_NAMES.map((n, i) => (
            <option key={n} value={i}>
              {n}
            </option>
          ))}
        </select>
        <select
          aria-label="Tonleiter"
          value={key.scale}
          onChange={(e) => cmd.setKey({ ...key, scale: e.target.value as ScaleId })}
        >
          {SCALE_IDS.map((id) => (
            <option key={id} value={id}>
              {SCALES[id].label}
            </option>
          ))}
        </select>
        <label className="check" title="Töne der Tonleiter hervorheben">
          <input type="checkbox" checked={showScale} onChange={(e) => set({ showScale: e.target.checked })} />
          anzeigen
        </label>
      </div>

      {hasCurve && (
        <label className="check" title="Gesummte Tonhöhe als Linie hinter den Noten zeigen">
          <input type="checkbox" checked={showCurve} onChange={(e) => set({ showPitchCurve: e.target.checked })} />
          Kurve
        </label>
      )}

      <div className="field zoom">
        <button
          className="btn icon"
          onClick={() => set({ zoomX: Math.max(12, uiStore.getState().zoomX / 1.25) })}
          title="Herauszoomen (−, Strg+Mausrad)"
          aria-label="Herauszoomen"
        >
          <Icon name="minus" />
        </button>
        <button
          className="btn icon"
          onClick={() => set({ zoomX: Math.min(960, uiStore.getState().zoomX * 1.25) })}
          title="Hineinzoomen (+, Strg+Mausrad)"
          aria-label="Hineinzoomen"
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
