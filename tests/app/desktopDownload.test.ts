import { describe, expect, it } from 'vitest';
import { formatSize, parseDownloadInfo, preferredPlatform } from '../../src/app/desktopDownload';

describe('parseDownloadInfo', () => {
  const ok = {
    version: '0.1.0',
    date: '2026-11-10',
    windows: { file: 'HumPad-Setup-0.1.0.exe', size: 121523248 },
    mac: { file: 'HumPad-0.1.0-universal.dmg', size: 250000000 },
  };

  it('übernimmt eine gültige Datei', () => {
    expect(parseDownloadInfo(ok)).toEqual(ok);
  });

  it('lässt ein fehlendes System weg', () => {
    const info = parseDownloadInfo({ ...ok, mac: undefined });
    expect(info?.mac).toBeNull();
    expect(info?.windows?.file).toBe('HumPad-Setup-0.1.0.exe');
  });

  it('nimmt keine Pfade oder fremden Adressen an', () => {
    expect(parseDownloadInfo({ ...ok, windows: { file: 'https://evil.example/x.exe', size: 1 }, mac: null })).toBeNull();
    expect(parseDownloadInfo({ ...ok, windows: { file: '../x.exe', size: 1 }, mac: null })).toBeNull();
  });

  it('verwirft unbrauchbare Angaben', () => {
    expect(parseDownloadInfo(null)).toBeNull();
    expect(parseDownloadInfo('<html>')).toBeNull();
    expect(parseDownloadInfo({ ...ok, version: '' })).toBeNull();
    expect(parseDownloadInfo({ version: '1', windows: { file: 'a.exe', size: 0 } })).toBeNull();
  });
});

describe('formatSize / preferredPlatform', () => {
  it('rundet auf MB', () => {
    expect(formatSize(121523248)).toBe('116 MB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('erkennt Mac, nicht aber iPad/iPhone', () => {
    expect(preferredPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac');
    expect(preferredPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('windows');
    expect(preferredPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
  });
});
