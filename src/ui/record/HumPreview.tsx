import { useEffect, useRef } from 'react';
import type { Note, PitchPoint } from '../../model/types';

// Kleine Vorschau in der Prüfansicht: erkannte Noten über der gesummten Tonhöhenkurve, mit Taktlinien.

const HEIGHT = 120;

export function HumPreview({ notes, curve, clipLength, bars }: { notes: Note[]; curve: PitchPoint[]; clipLength: number; bars: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const w = canvas.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
      const g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#1f232b';
      g.fillRect(0, 0, w, HEIGHT);

      const pitches = [...notes.map((n) => n.pitch), ...curve.flatMap((p) => (p.midi === null ? [] : [p.midi]))];
      let lo = pitches.length ? Math.min(...pitches) - 2 : 55;
      let hi = pitches.length ? Math.max(...pitches) + 2 : 67;
      if (hi - lo < 12) {
        const mid = (hi + lo) / 2;
        lo = mid - 6;
        hi = mid + 6;
      }
      const row = HEIGHT / (hi - lo + 1);
      const x = (tick: number) => (tick / clipLength) * w;
      const y = (midi: number) => HEIGHT - (midi - lo + 1) * row;

      // Taktlinien (bei vielen Takten nur jede vierte)
      const every = bars > 16 ? 4 : 1;
      g.fillStyle = '#2a2f39';
      for (let b = every; b < bars; b += every) g.fillRect(Math.round(x((b * clipLength) / bars)), 0, 1, HEIGHT);

      // Noten
      g.fillStyle = 'rgba(245, 165, 36, 0.7)';
      for (const n of notes) {
        g.fillRect(x(n.start), y(n.pitch), Math.max(2, x(n.duration) - 1), Math.max(3, row - 1));
      }

      // Gesummte Kurve (Lücken bei stimmlosen Stellen)
      g.strokeStyle = '#8fd8ff';
      g.lineWidth = 2;
      g.beginPath();
      let pen = false;
      for (const p of curve) {
        if (p.midi === null) {
          pen = false;
          continue;
        }
        const px = x(p.tick);
        const py = y(p.midi) + row / 2;
        if (pen) g.lineTo(px, py);
        else g.moveTo(px, py);
        pen = true;
      }
      g.stroke();
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [notes, curve, clipLength, bars]);

  return <canvas ref={ref} className="rec-preview" style={{ height: HEIGHT }} aria-label={`${notes.length} detected notes over the hummed pitch`} />;
}
