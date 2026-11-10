'use strict';
// HumPad Desktop: Electron-Hülle um die unveränderte Web-App (Build: `vite build --mode desktop` → desktop/app).
// Zweck: keine Browser-Drosselung mehr – Zeitgeber, Scheduler und Audio laufen auch bei verdecktem,
// minimiertem oder verstecktem Fenster mit voller Geschwindigkeit; keine Tabs/Erweiterungen im selben Prozess.
//
// Umgebungsvariablen (nur für Tests):
//   HUMPAD_SELFTEST=<datei.json>  Selbsttest: Wiedergabe sichtbar/minimiert/versteckt messen, Ergebnis schreiben, beenden.
//   HUMPAD_THROTTLE=1             Vergleich: Chromium-Drosselung wie im Browser eingeschaltet lassen,
//                                 keine erhöhte Priorität.
//   HUMPAD_FAKE_AUDIO=1           Kein Audiogerät nötig (CI): Chromium gibt in eine stumme Ersatz-Ausgabe aus,
//                                 die im Echtzeit-Takt läuft.
const { app, BrowserWindow, Menu, dialog, net, powerSaveBlocker, protocol, shell, systemPreferences } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_DIR = path.join(__dirname, 'app');
const ORIGIN = 'app://humpad';
const SELFTEST = process.env.HUMPAD_SELFTEST || '';
const THROTTLE = process.env.HUMPAD_THROTTLE === '1';
const IS_MAC = process.platform === 'darwin';

if (!THROTTLE) {
  // Chromium drosselt sonst Zeitgeber verdeckter Fenster (bis 1 s) und senkt die Priorität des Renderers.
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
}
// Der Audio-Kontext darf ohne vorherigen Klick starten (eigene App, keine fremden Seiten).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.env.HUMPAD_FAKE_AUDIO === '1') app.commandLine.appendSwitch('disable-audio-output');

// Eigenes Protokoll statt file://: feste Herkunft für IndexedDB/localStorage (Autosave), sicherer Kontext
// für AudioWorklet, Mikrofon und File System Access.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

const primary = SELFTEST !== '' || app.requestSingleInstanceLock();
if (!primary) app.quit();

let win = null;

function serveApp() {
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    if (url.host !== 'humpad') return new Response('Not found', { status: 404 });
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(APP_DIR, rel));
    if (!file.startsWith(APP_DIR + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

// Windows bevorzugt das Programm im Vordergrund. Damit HumPad im Hintergrund nicht von anderen Programmen
// verdrängt wird (Scheduler zu spät → Noten verschoben), laufen Renderer (Scheduler) und Audio-Dienst mit
// erhöhter Priorität. „Höher als normal“ statt „Hoch“, damit das System bedienbar bleibt.
function raisePriority() {
  // macOS/Linux: höhere Priorität nur mit Administratorrechten – dort sorgt Chromium selbst für den Audio-Thread.
  if (THROTTLE || process.platform !== 'win32') return [];
  const raised = [];
  for (const m of app.getAppMetrics()) {
    const audio = m.type === 'Utility' && /audio/i.test(m.serviceName || m.name || '');
    if (m.type !== 'Tab' && !audio) continue;
    try {
      os.setPriority(m.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL);
      raised.push(audio ? 'audio' : 'renderer');
    } catch {
      // ohne Rechte bleibt die normale Priorität – kein Fehler für die App
    }
  }
  return raised;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'HumPad',
    backgroundColor: '#14161b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      backgroundThrottling: THROTTLE,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  const wc = win.webContents;

  // Nur Mikrofon (Summen), Dateizugriff (Speichern/Öffnen) und Zwischenablage erlauben.
  const allowed = new Set(['media', 'fileSystem', 'clipboard-sanitized-write', 'clipboard-read']);
  wc.session.setPermissionRequestHandler((_wc, permission, cb, details) => {
    if (!allowed.has(permission)) return cb(false);
    // macOS fragt den Mikrofonzugriff einmal systemweit ab (Text: NSMicrophoneUsageDescription in package.json).
    const wantsMic = permission === 'media' && (details.mediaTypes || []).includes('audio');
    if (IS_MAC && wantsMic) {
      void systemPreferences.askForMediaAccess('microphone').then(cb, () => cb(false));
      return;
    }
    cb(true);
  });
  wc.session.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  // Links nach außen im Standardbrowser öffnen, die App selbst nie wegnavigieren.
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGIN + '/')) e.preventDefault();
  });

  // Die Web-App meldet ungespeicherte Änderungen über beforeunload – Electron würde das Schließen sonst still abbrechen.
  wc.on('will-prevent-unload', (e) => {
    if (SELFTEST) return e.preventDefault();
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Close without saving', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'HumPad',
      message: 'The project has unsaved changes.',
      detail: 'The autosave keeps the last versions, but the project file is not up to date.',
    });
    if (choice === 0) e.preventDefault();
  });

  // Entwicklerwerkzeuge zur Fehlersuche: Ctrl+Shift+I.
  wc.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.control && input.shift && input.key.toLowerCase() === 'i') wc.toggleDevTools();
  });

  win.once('ready-to-show', () => win.show());
  // Der Audio-Dienst startet erst mit dem ersten Audio-Kontext – deshalb auch später noch einmal anheben.
  wc.on('did-finish-load', () => raisePriority());
  wc.on('media-started-playing', () => raisePriority());
  // Solange HumPad hörbar spielt: kein App Nap (macOS) und kein Ruhezustand des Systems.
  let blocker = null;
  wc.on('audio-state-changed', (e) => {
    raisePriority();
    if (e.audible && blocker === null) blocker = powerSaveBlocker.start('prevent-app-suspension');
    else if (!e.audible && blocker !== null) {
      powerSaveBlocker.stop(blocker);
      blocker = null;
    }
  });
  win.on('closed', () => (win = null));
  void win.loadURL(`${ORIGIN}/index.html${SELFTEST ? '?test' : ''}`);
  return win;
}

// ---------------------------------------------------------------------------------------------
// Selbsttest: spielt eine Melodie in Schleife und misst die Pünktlichkeit des Schedulers je Phase
// (sichtbar, minimiert, versteckt). Ergebnis als JSON; Konsolenfehler werden mitgezählt.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function selfTest(w) {
  const wc = w.webContents;
  const errors = [];
  wc.on('console-message', (e) => {
    if (e.level === 'error') errors.push(String(e.message).slice(0, 300));
  });
  wc.on('render-process-gone', (_e, d) => errors.push(`render-process-gone: ${d.reason}`));
  await new Promise((r) => wc.once('did-finish-load', r));
  await new Promise((r) => (w.isVisible() ? r() : w.once('show', r)));
  const phaseMs = Number(process.env.HUMPAD_SELFTEST_PHASE_MS || 15000);
  const result = { throttle: THROTTLE, electron: process.versions.electron, phaseMs, phases: {}, errors };
  try {
    result.start = await wc.executeJavaScript(`(async () => {
      for (let i = 0; i < 100 && !window.__hp; i++) await new Promise((r) => setTimeout(r, 100));
      const hp = window.__hp;
      if (!hp) throw new Error('test harness missing');
      hp.notes([[60,0,240],[64,240,240],[67,480,240],[72,720,240],[67,960,480],[64,1440,480]]);
      await hp.cmd.togglePlay();
      await new Promise((r) => setTimeout(r, 1000));
      window.__probe = hp.probeTiming();
      return { playing: hp.engine.globalTick() !== null, outputLatencyMs: Math.round(hp.engine.outputLatency() * 1000) };
    })()`);
    result.priority = raisePriority();
    const phase = async (name, enter) => {
      enter();
      await sleep(phaseMs);
      result.phases[name] = await wc.executeJavaScript('window.__probe()');
    };
    await phase('visible', () => {});
    fs.writeFileSync(SELFTEST.replace(/\.json$/, '') + '.png', (await wc.capturePage()).toPNG());
    await phase('minimized', () => w.minimize());
    await phase('restored', () => w.restore());
    await phase('hidden', () => w.hide());
    // Andere Programme lasten alle Kerne voll aus (normale Priorität), HumPad bleibt im Hintergrund.
    const burners = [];
    await phase('hidden+cpu-load', () => {
      for (let i = 0; i < os.cpus().length; i++) {
        burners.push(spawn(process.execPath, ['-e', 'for(;;){}'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'ignore' }));
      }
    });
    for (const b of burners) b.kill();
    result.end = await wc.executeJavaScript(
      '(() => { const r = window.__probe(true); const playing = window.__hp.engine.globalTick() !== null; window.__hp.cmd.stop(); return { playing, last: r }; })()',
    );
  } catch (err) {
    result.failure = String(err && err.stack ? err.stack : err);
  }
  fs.writeFileSync(SELFTEST, JSON.stringify(result, null, 2));
  app.exit(result.failure ? 1 : 0);
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  if (!primary) return;
  // Windows: kein Menü. macOS braucht ein App-Menü, sonst fehlen Cmd+C/V/A/Q. Undo/Redo bewusst nicht im Menü –
  // die übernimmt HumPads eigene Tastatursteuerung (ui/keyboard.ts).
  const edit = { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] };
  Menu.setApplicationMenu(IS_MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, edit, { role: 'windowMenu' }]) : null);
  serveApp();
  const w = createWindow();
  if (SELFTEST) void selfTest(w);
});

app.on('window-all-closed', () => app.quit());
