# HumPad – Browser-Musik-App (Eigengebrauch)

Melodien einsummen → Noten → Piano-Roll → Spuren mit synthetischen Instrumenten/Drums →
Effekte → Loopstation → Export. Zielbrowser Chrome/Edge (Desktop). Plan: `docs/PLAN.md`,
Stand und offene Punkte: `docs/PROGRESS.md`.

## Befehle

Node ≥ 20.19 nötig (Vite 8). Das System-Node unter `C:\Program Files\nodejs` ist 18.15 –
`npm run …` greift darauf zurück und scheitert. Deshalb direkt mit dem fnm-Node aufrufen:

```bash
node node_modules/vitest/vitest.mjs run          # Unit-Tests
node node_modules/typescript/bin/tsc --noEmit    # Typprüfung
node node_modules/vite/bin/vite.js build         # Build
```

Handy-Artefakt: `vite build --mode artifact` (ein Bundle, Beispielprojekt) + `node scripts/build-artifact.mjs`
→ `artifact/humpad.html`, veröffentlicht unter https://claude.ai/artifact/53vv7k8VNFWZhvrQceXzaE.
Im Artefakt sind `confirm/alert`, Datei-Dialoge und Download-Links gesperrt → `ui/common/dialog.tsx`,
Speichern über `window.claude.use('downloads')`.

Dev-Server: `humpad-dev` in `.claude/launch.json` (Port 3050, fnm-Node mit absolutem Pfad).
`?test` aktiviert `window.__hp` (projectStore, uiStore, engine, cmd, `notes([[pitch,start,dur]])`,
`reset()`, `clip()`). Nach HMR zeigt `__hp` auf alte Store-Instanzen → Seite neu laden.

## Deployment

Läuft als Unterprojekt der Portfolio-Seite (Repo `ThePanchuk/PanchukPort`) auf IONOS Shared Hosting
(nur statische Dateien, kein Node zur Laufzeit).

| | |
|---|---|
| Slug | `humpad` |
| Live-URL | https://thepanchuk.com/humpad/ |
| Vite-`base` | `/humpad/` nur für `vite build` und `vite preview` (`vite.config.ts`); Dev-Server und Artefakt bleiben bei `/` |
| Workflow | `.github/workflows/deploy.yml`, startet bei jedem Push auf `main` – jeder Push geht live |
| `remote_path` | `/dist/humpad/` – niemals `/dist/`, `/` oder `.` (würde die Portfolio-Seite überschreiben); `delete_remote_files: false` nie ändern |
| Secrets | `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (gleiche Werte wie in `ThePanchuk/PanchukPort`), GitHub → Repo → Settings → Secrets and variables → Actions |
| Screenshots | `portfolio/previews/humpad1.png` … `humpad5.png` (PNG, 1600 × 1000, 16:10; Bild 1 = Startansicht beim ersten Öffnen und Kartenbild). Der Schritt „Replace portfolio screenshots“ lädt sie nach `/dist/images/previews/` und löscht dort `humpad<Ziffer>.png`, die es im Repo nicht mehr gibt |

- Nichts außerhalb von `/humpad/` beanspruchen: kein Service Worker, kein Manifest, kein `robots.txt` oder
  `.well-known` für die Domain. Das Portfolio ist selbst eine PWA und öffnet Unterprojekte im selben Fenster.
- Keine absoluten Pfade im Code (`/assets/…`, `fetch('/…')`); Worklets weiter als Blob-URL laden.
- Kein Client-Routing, deshalb keine `.htaccess`.
- `/dist/humpad/download/` gehört dem Desktop-Workflow (Installer + `latest.json`); der Deploy löscht dort nichts.
- `localStorage` und IndexedDB teilt sich die Domain mit allen anderen Unterprojekten: Schlüssel bleiben mit
  `humpad.` präfixiert, die Datenbank heißt `humpad`.
- **Commit-Titel sind öffentlich:** Der Schritt „Export patch notes“ schreibt bei jedem Deploy die letzten
  5 Commit-Titel nach `dist/patchnotes.json` (→ https://thepanchuk.com/humpad/patchnotes.json); die
  Portfolio-Seite zeigt sie als Patch Notes und im Ticker, auch wenn das Repo privat ist. Erste Zeile daher
  auf Englisch, kurz (< 80 Zeichen), für Nutzer verständlich und ohne Vertrauliches. Merges und Commits, die
  mit `docs`, `readme`, `chore` oder `wip` beginnen oder `docs/…`, `CLAUDE` bzw. `AGENTS.md` erwähnen,
  werden ausgefiltert – „Doku:“ dagegen nicht, reine Doku-Commits deshalb mit `docs:` beginnen.
  `fetch-depth: 100` beim Checkout nicht entfernen.

## Architektur (drei Schichten, strikt getrennt)

- `src/model/` – reines TypeScript: Typen, Zeit (Ticks), Tonleitern, Schema-Prüfung,
  reine Operationen in `ops/`. Kein React, kein Tone.
- `src/state/` – Zustand-Stores (vanilla). `projectStore`: Projekt + Undo/Redo über
  Immer-Patches (`dispatch(label, recipe, {coalesceKey})`, `begin/commit/cancel` für Ziehgesten).
  `uiStore`: Auswahl, Werkzeug, Raster, Zoom … – nicht im Undo.
- `src/audio/` – Tone.js. `engine.ts` gleicht den Graphen mit dem Projekt ab (nur lesend).
  `scheduler.ts` plant alle 1/16 das nächste Fenster; `events.ts` ist die reine Ereignislogik
  (Transport läuft linear ohne Tone-Loop, Wiederholungen berechnet `events.ts`).
  Verspätete Ereignisse (Hauptthread hing) nie stapeln: `catchUp()` holt nur Restdauern nach; Vorlauf 0,1 s,
  bei verdecktem Fenster 1 s; der Scheduler überspringt schon geplante Fenster (Tone verarbeitet sonst doppelt).
  `instruments/registry.ts` = Kategorien + Preset-Liste, `presets.ts` = Klangdefinitionen,
  `native.ts` = schlanke polyfone Stimmen aus direkten Web-Audio-Knoten je Note (rechnen wie Tone-Synths;
  Tone-Stimmen kosten auch still Rechenzeit und ihr Anlegen blockiert den Hauptthread – nicht zurückwechseln),
  `voices.ts` = Hüllen für einstimmige Tone-Synths (`synthVoice`, `strictStart` gegen gleiche Startzeiten) und
  `lfsrNoiseVoice`. Last in Echtzeit messen: siehe docs/PROGRESS.md („Knackser“). Worklets nie über Tones
  `addAudioWorkletModule` laden (nur ein Modul je Kontext) – `rawContext.audioWorklet.addModule`. Neues Preset = Eintrag in `presets.ts`
  (Pegel auf ca. −22 dB RMS der Vorhör-Phrase angleichen). Wiedergabe: `PlayState` = Liste von
  Clips, die ab Tick 0 laufen und sich je nach eigener Länge wiederholen.
  Drums: `drums/kits.ts` beschreibt Kits als Daten (PieceSpec je Stimme), `drums/pieces.ts` baut sie;
  Kits erscheinen in der Registry als Kategorie `drums` und sind normale Voices (Tonhöhe = Stimme).
- `src/pitch/` – Summen → Noten: `analyze.ts` (pitchy-Messung, Schwellen/Gate, Rauschschätzung, Glättung),
  `segment.ts` (Noten), `intonation.ts` (eigene Stimmung, Tonart-Schätzung), `convert.ts` (`measureHum` = teure
  Messung einmal je Aufnahme, `interpretHum` = billige Auswertung mit Reglern `HumSettings`; Sekunden → Ticks, Latenz,
  Quantisierung, Kurve), `calibrate.ts` (Klick-Messung) sind rein und getestet; `recorder.ts` (AudioWorklet-Aufnahme,
  Datei-Dekodierung) braucht den Browser. Ablauf/Dialogzustand in `app/recording.ts` (Aufnahme → Prüfansicht
  `ui/record/Review.tsx` → Spur). Test im Browser: `getUserMedia` durch einen Oszillator ersetzen
  (siehe docs/PROGRESS.md, Etappe 4) – `__hp.recording` ist in der Test-Harness.
- Zeitleiste: `model/ops/arrangement.ts` (Platzierungen: Fenster, Ereignisse, Schneiden, Trimmen, Strecken,
  Clips verwalten), `audio/events.ts` (Modus `arrangement` mit Startmarke und Loop, Song-Abschnitte),
  `ui/timeline/` (Canvas-Ansicht + Werkzeuge), `app/arrangeCommands.ts`. In Immer-Entwürfen kein
  `structuredClone` verwenden (scheitert an Proxys) – `cloneClip()` nutzen.
- Mixer/Effekte: `model/effects.ts` (Effekt-Beschreibungen als Daten), `model/ops/mixer.ts` (Lautstärke, Pan,
  Effektkette, Automation, Fades), `audio/effects/builders.ts` (Tone-Bausteine), `ui/mixer/MixerView.tsx`,
  `app/mixerCommands.ts`. Automation wirkt über den Fenster-Rückruf des Schedulers (`engine.automate`).
- Loopstation: `loopstation/padLogic.ts` (rein: Wünsche, Taktgrenzen, Positionen, Performance), `model/ops/pads.ts`
  (Pad-Liste), Engine-Modus `pads` (Taktgrenzen im Fenster-Rückruf `automate`), `app/padCommands.ts`
  (Pads, Bänke, Live-Loop, Performance), `ui/pads/PadView.tsx`.
- Export/Speichern: `export/render.ts` (Offline-Rendering mit eigener Hülle `offline()`, MP3 per LAME, nachgeladen),
  `export/wav.ts`, `export/midi.ts` (Bereich + MIDI), `export/zip.ts` (für Artefakt-Downloads),
  `persistence/fileio.ts` (`saveBinaryFile`), `persistence/autosave.ts` + `app/autosave.ts` (IndexedDB, letzte 10),
  `app/exportCommands.ts`, `ui/export/`. Dynamische Imports im Browser-Test: nach HMR auf andere Modul-Instanzen achten.
- `src/app/` – `singletons.ts` (Store-/Engine-Instanzen, React-Hooks), `commands.ts`
  (alle Aktionen für UI, Tastatur, Test-Harness).
- `src/ui/` – React-Komponenten; Step-Sequencer (`stepseq/`) ist DOM-basiert, Schritte = Sicht auf die
  Noten eines Drum-Clips (`model/ops/steps.ts`, Vorlagen mit Menü-Gruppe in `model/drumPatterns.ts`). Piano-Roll zeichnet per Canvas (`pianoroll/view.ts` ist reine
  Geometrie + Zeichnen, `PianoRoll.tsx` die Eingabe). `keyboard.ts` = zentrale Kürzel.
- `src/persistence/` – JSON-Datei (File System Access API, Fallback Download).

## Desktop-App (Windows + Mac, Electron)

`desktop/` = Electron-Hülle um die unveränderte Web-App (eigene `package.json`, nicht im Deploy). Zweck: keine
Browser-Drosselung, erhöhte Prozess-Priorität (Details und Messwerte: docs/PROGRESS.md „Desktop-App für Windows“).
Handprüfungen: `docs/TESTPLAN.md`.

```bash
node node_modules/vite/bin/vite.js build --mode desktop      # Web-App → desktop/app (base ./)
cd desktop && npm install --legacy-peer-deps                  # einmalig; fehlt danach node_modules/electron/dist/electron.exe:
node node_modules/electron/install.js                         #   Electron-Binary nachladen
node_modules/electron/dist/electron.exe .                     # starten (in desktop/)
HUMPAD_SELFTEST=out.json node_modules/electron/dist/electron.exe .   # Selbsttest → out.json + out.png (HUMPAD_THROTTLE=1 = wie Browser)
CSC_IDENTITY_AUTO_DISCOVERY=false node node_modules/electron-builder/cli.js --win nsis --x64 --publish never
                                                              # → desktop/release/HumPad-Setup-<version>.exe (unsigniert)
```

- Seite lädt über `app://humpad/index.html` (`protocol.handle` in `main.cjs`); `?test` nur im Selbsttest.
- `beforeunload` (ungespeichert) → `will-prevent-unload` zeigt eigene Rückfrage; sonst schließt das Fenster nie.
- Weil das Fenster nie „hidden“ wird, bleibt der Scheduler-Vorlauf immer 0,1 s.
- Version für den Installer: `desktop/package.json` → `version`.
- macOS: App-Menü nur mit Cut/Copy/Paste/Select All (Undo macht `ui/keyboard.ts`), Mikrofon über
  `systemPreferences.askForMediaAccess` + `NSMicrophoneUsageDescription`, `powerSaveBlocker` solange hörbar
  (kein App Nap), Notsignatur (`identity: "-"`), Universal-DMG. Priorität lässt sich dort nicht anheben.
  Bauen nur in der CI (kein Mac vorhanden).
- **Downloads auf der Webseite:** `.github/workflows/desktop.yml` (nur Knopfdruck: Actions → „Desktop installers“
  bzw. `GITHUB_TOKEN= gh workflow run desktop.yml --ref main`) baut Windows + Mac, testet die gepackte App
  (`HUMPAD_FAKE_AUDIO=1`, `scripts/check-selftest.cjs`) und lädt per SFTP nach `/dist/humpad/download/`
  (Installer, dann `latest.json`, dann alte Versionen löschen). Die Web-App (`app/desktopDownload.ts`,
  `ui/desktop/DownloadDialog.tsx`) zeigt „Desktop app“ nur, wenn `download/latest.json` existiert – nie in der
  Desktop-App oder im Artefakt. Neue Version = `version` in desktop/package.json erhöhen, pushen, Workflow starten.
  Kosten: macOS-Minuten zählen zehnfach (ein Lauf ≈ 10 min Mac ≈ 100 Freiminuten).

## Datenmodell (Kurzfassung, Details in `src/model/types.ts`)

Projekt { bpm, timeSig, key, tracks[], clips{}, arrangement[], pads[], loop, master }.
Zeit in Ticks, **PPQ = 480** (1/16 = 120). Tempo immer in Viertelnoten.
Clip gehört zu einer Spur (`trackId`), Länge in ganzen Takten (als Ticks gespeichert),
Noten relativ zum Clip. Drums = Clips mit Noten (Pitch = GM-Drumnummer).
Platzierung { clipId, start, offset, length } – Schneiden/Trimmen nicht-destruktiv,
Strecken/Stauchen verändert den Clip.

## Konventionen

- UI-Texte (Beschriftungen, Tooltips, Statuszeile, Undo-Labels, Fehlermeldungen, Canvas-Texte): Englisch.
  Zahlen mit Punkt, `30%` ohne Leerzeichen, Tasten als Ctrl/Shift/Del/Page Up. Notennamen englisch (B statt H), MIDI 60 = C4.
- Kommentare, Tests, Doku: Deutsch. Bezeichner: Englisch.
- Jede Projektänderung über `dispatch` (bzw. `commands.ts`) – nie den Store direkt setzen.
- Modell-Operationen sind reine Funktionen und bekommen Unit-Tests in `tests/` (spiegelt `src/`).
- Keine Samples/Assets: alle Klänge synthetisch, Icons als eigene SVG-Pfade.
- Neue Laufzeit-Abhängigkeiten nur nach Prüfung von Version und Lizenz (Tabelle in `docs/PLAN.md`).
- Tastenkürzel nur in `ui/keyboard.ts`; Eingabefelder haben Vorrang (`isTypingTarget`).
- Nach jeder Etappe: Tests, Typprüfung, Build, Browser-Check, `docs/PROGRESS.md`, lokaler Commit,
  dann auf Feedback warten. Lokal committen; GitHub-Repo `ThePanchuk/HumPad` (privat, Branch `main`) – pushen nur auf Wunsch, `gh` mit leerem `GITHUB_TOKEN`.
