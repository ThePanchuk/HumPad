import { describe, expect, it } from 'vitest';
import { createNote, createProject } from '../../src/model/factory';
import { parseProject, ProjectFormatError } from '../../src/model/schema';
import { serializeProject } from '../../src/persistence/fileio';

describe('Projekt laden/speichern', () => {
  it('übersteht eine JSON-Rundreise unverändert', () => {
    const p = structuredClone(createProject());
    Object.values(p.clips)[0].notes.push(createNote(62, 120, 240, 0.5));
    const back = parseProject(JSON.parse(serializeProject(p)));
    expect(back).toEqual(p);
  });
  it('meldet kaputte Dateien verständlich', () => {
    const p = JSON.parse(serializeProject(createProject()));
    p.bpm = 'schnell';
    expect(() => parseProject(p)).toThrow(ProjectFormatError);
    expect(() => parseProject(p)).toThrow(/bpm/);
  });
  it('erkennt Clips ohne Spur', () => {
    const p = JSON.parse(serializeProject(createProject()));
    const clip = Object.values(p.clips)[0] as { trackId: string };
    clip.trackId = 'gibtsnicht';
    expect(() => parseProject(p)).toThrow(/track does not exist/);
  });
  it('lehnt unbekannte Versionen ab', () => {
    expect(() => parseProject({ version: 2 })).toThrow(/version 2/);
  });
});
