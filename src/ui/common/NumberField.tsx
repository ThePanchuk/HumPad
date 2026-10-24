import { useEffect, useState } from 'react';

interface Props {
  value: number;
  min: number;
  max: number;
  step?: number;
  width?: number;
  label: string;
  onCommit(v: number): void;
}

/** Zahlenfeld, das erst bei Enter/Verlassen übernimmt; Pfeiltasten ändern schrittweise (Umschalt = ×10). */
export function NumberField({ value, min, max, step = 1, width = 56, label, onCommit }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const commit = (raw: string) => {
    const v = Number(raw.replace(',', '.'));
    if (!Number.isFinite(v)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, v));
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <input
      className="num"
      aria-label={label}
      title={label}
      style={{ width }}
      inputMode="decimal"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit((e.target as HTMLInputElement).value);
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setText(String(value));
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
          commit(String(value + d));
        }
      }}
    />
  );
}
