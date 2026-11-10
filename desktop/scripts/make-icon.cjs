'use strict';
// Erzeugt desktop/build/icon.png (1024 × 1024, auch für macOS) aus dem SVG-Favicon von index.html.
// Aufruf: node_modules/electron/dist/electron.exe scripts/make-icon.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SIZE = 1024;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${SIZE}" height="${SIZE}">
<rect width="32" height="32" rx="7" fill="#f5a524"/>
<path d="M5 18c3 0 3-6 6-6s3 9 6 9 3-12 6-12 2 6 4 6" fill="none" stroke="#14161b" stroke-width="3" stroke-linecap="round"/>
</svg>`;
const html = `<html><body style="margin:0;background:transparent">${svg}</body></html>`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 300));
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE });
  const out = path.join(__dirname, '..', 'build', 'icon.png');
  fs.writeFileSync(out, img.resize({ width: SIZE, height: SIZE }).toPNG());
  console.log('icon written', out, img.getSize());
  app.exit(0);
});
