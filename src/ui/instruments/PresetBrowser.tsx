import { useEffect, useState } from 'react';
import * as cmd from '../../app/commands';
import { useProject, useUi } from '../../app/singletons';
import {
  CATEGORIES,
  DRUM_CATEGORY,
  getPreset,
  PRESETS,
  type InstrumentCategory,
} from '../../audio/instruments/registry';
import { Icon } from '../common/Icon';

/** Klangfarben der aktiven Spur: Klick wählt und spielt an, ▶ hört nur vor. */
export function PresetBrowser() {
  const activeTrackId = useUi((s) => s.activeTrackId);
  const track = useProject((p) => p.tracks.find((t) => t.id === activeTrackId));
  const currentId = track?.instrument.presetId ?? '';
  const [category, setCategory] = useState<InstrumentCategory>(getPreset(currentId).category);

  // Beim Spurwechsel die Kategorie des aktuellen Klangs zeigen.
  useEffect(() => setCategory(getPreset(currentId).category), [activeTrackId]);

  if (!track) return null;
  const isDrums = track.kind === 'drums';
  const shown = isDrums ? DRUM_CATEGORY.id : category;
  const list = PRESETS.filter((p) => p.category === shown);

  return (
    <section className="panel presets" aria-label="Klangfarbe">
      <header className="panel-head">
        <h2>
          {isDrums ? 'Drum-Kit' : 'Klangfarbe'} <span className="for">für {track.name}</span>
        </h2>
      </header>
      <div className="tabs" role="tablist" hidden={isDrums}>
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={c.id === category}
            className={`tab ${c.id === category ? 'on' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <ul className="preset-list" role="listbox" aria-label="Presets">
        {list.map((p) => {
          const selected = p.id === currentId;
          return (
            <li
              key={p.id}
              role="option"
              aria-selected={selected}
              className={`preset ${selected ? 'on' : ''}`}
              onClick={() => {
                if (!selected) cmd.chooseTrackPreset(track.id, p.id);
                cmd.previewPreset(p.id);
              }}
              title="Klick: für diese Spur wählen und anhören"
            >
              <div className="preset-text">
                <span className="preset-name">{p.name}</span>
                <span className="preset-desc">{p.description}</span>
              </div>
              <button
                className="btn icon small listen"
                onClick={(e) => {
                  e.stopPropagation();
                  cmd.previewPreset(p.id);
                }}
                title="Nur vorhören"
                aria-label={`${p.name} vorhören`}
              >
                <Icon name="play" size={14} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
