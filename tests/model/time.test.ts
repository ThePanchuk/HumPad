import { describe, expect, it } from 'vitest';
import { createProject } from '../../src/model/factory';
import { setTimeSignature } from '../../src/model/ops/project';
import { isInScale, noteName, snapToScale } from '../../src/model/scales';
import { formatPosition, gridTicks, PPQ, ticksPerBar, ticksToSeconds } from '../../src/model/time';

describe('Zeit', () => {
  it('rechnet Takte und Raster', () => {
    expect(ticksPerBar([4, 4])).toBe(4 * PPQ);
    expect(ticksPerBar([6, 8])).toBe(3 * PPQ);
    expect(gridTicks('1/16')).toBe(120);
    expect(gridTicks('1/8T')).toBe(160);
  });
  it('wandelt Ticks in Sekunden', () => {
    expect(ticksToSeconds(PPQ, 120)).toBeCloseTo(0.5);
  });
  it('formatiert Positionen', () => {
    expect(formatPosition(0, [4, 4])).toBe('1.1.1');
    expect(formatPosition(4 * PPQ + PPQ + 120, [4, 4])).toBe('2.2.2');
  });
  it('behält beim Taktartwechsel die Taktanzahl', () => {
    const p = structuredClone(createProject());
    setTimeSignature(p, [3, 4]);
    const clip = Object.values(p.clips)[0];
    expect(clip.length).toBe(4 * 3 * PPQ);
    expect(p.loop.end).toBe(4 * 3 * PPQ);
  });
});

describe('Tonleitern', () => {
  const cDur = { root: 0, scale: 'major' as const };
  it('erkennt Leitertöne', () => {
    expect(isInScale(64, cDur)).toBe(true);
    expect(isInScale(61, cDur)).toBe(false);
    expect(isInScale(66, { root: 7, scale: 'major' })).toBe(true); // Fis in G-Dur
  });
  it('rastet auf den nächsten Leiterton', () => {
    expect(snapToScale(61, cDur)).toBe(60);
    expect(snapToScale(63, { root: 0, scale: 'pentatonicMajor' })).toBe(62);
  });
  it('benennt Töne englisch (B statt H)', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(71)).toBe('B4');
  });
});
