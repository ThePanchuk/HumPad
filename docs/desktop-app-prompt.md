# Prompt: HumPad als Desktop-App (mit VST3-Plugins)

> Für eine neue Claude-Code-Sitzung. Arbeitsordner: `C:\Users\stepa\Documents\AIgames` (der neue Projektordner
> wird in Etappe 0 angelegt).

---

Ich möchte meine Browser-Musik-App **HumPad** zu einer **Desktop-App für Windows** ausbauen, vor allem damit sie
**VST3-Plugins** (Instrumente und Effekte) laden kann. Das Web-Projekt bleibt bestehen und wird parallel
weiterentwickelt; die Desktop-App ist ein eigenes Projekt mit eigenem GitHub-Repo.

## Ausgangslage

- Web-Projekt: `C:\Users\stepa\Documents\AIgames\HumPad`, Repo `ThePanchuk/HumPad` (privat, Branch `main`),
  live unter https://thepanchuk.com/humpad/.
- Stack: Vite 8, React 19, TypeScript 7, Tone.js 15, zustand + immer, pitchy (Tonhöhe), Vitest. ~13 500 Zeilen TS.
- **Lies zuerst** `HumPad/CLAUDE.md` (Architektur, Werkzeug-Fallen) und `HumPad/docs/PROGRESS.md` (Stand, Entscheidungen,
  gelöste Audio-Probleme). Wichtig daraus: Audio-Engine `src/audio/engine.ts` (gleicht den Tone-Graphen mit dem Projekt
  ab), Look-ahead-Scheduler `src/audio/scheduler.ts`, eigene native Web-Audio-Stimmen `src/audio/instruments/native.ts`
  hinter der Schnittstelle `Voice` (`play/releaseAll/dispose`), Effektkette je Spur, Offline-Export `src/export/render.ts`,
  Speichern/Autosave `src/persistence/`.

## Ziel und Architektur (Vorschlag – in Etappe 0 prüfen)

Die Oberfläche und die bestehende Web-Audio-Engine bleiben; neu ist eine native Schicht für Plugins:

- **Electron** als Hülle (überall gleiches Chromium, Web Audio/AudioWorklet/Mikrofon wie im Browser, Node-Addons möglich).
- **Natives Addon in C++** (Node-API, CMake) mit dem **VST3-SDK von Steinberg** – Lizenz vorher prüfen (seit SDK 3.8
  MIT, falls das stimmt; JUCE wäre AGPL/kommerziell – nur nach Rückfrage). Kein VST2.
- **Audio-Brücke:** Das Addon rendert Plugin-Spuren in einem eigenen Thread blockweise in einen Ringpuffer
  (SharedArrayBuffer); ein AudioWorklet in der Spur liest ihn und speist das Signal in die bestehende Kette
  (Effekte → Mixer → Master). Noten kommen mit Zeitstempel aus dem vorhandenen Scheduler (der ohnehin vorausplant),
  damit sie sample-genau sitzen. Eine Plugin-Spur ist im Code einfach eine weitere `Voice`.
- **Plugin-Fenster:** Die Editor-Ansicht des Plugins (IPlugView) in einem eigenen nativen Fenster.
- **Absturzschutz:** Plugin-Scan in einem eigenen Prozess (ein abstürzendes Plugin darf die App nicht mitreißen).

Alternativen nur, wenn Etappe 0 scheitert: Tauri + Rust-Host (WebView2), oder Plugins in einem separaten Host-Prozess
mit Audio über geteilten Speicher. Ein kompletter nativer Neubau (z. B. JUCE-Oberfläche) ist **nicht** gewünscht.

## Etappen

Nach jeder Etappe: Tests + Typprüfung + Build + Prüfung in der laufenden App, `docs/PROGRESS.md` aktualisieren,
lokal committen, dann **auf mein Feedback warten**, bevor die nächste Etappe beginnt.

0. **Repo und Machbarkeit (Spike)**
   - Neuer Ordner `C:\Users\stepa\Documents\AIgames\HumPadDesktop` als Klon von `ThePanchuk/HumPad` **mit Historie**;
     `origin` → neues privates Repo `ThePanchuk/HumPad-Desktop` (`gh repo create`), `upstream` → `ThePanchuk/HumPad`,
     damit Verbesserungen der Web-Version später per `git merge upstream/main` übernommen werden können.
   - Aus dem Klon entfernen bzw. abschalten: `.github/workflows/deploy.yml` (deployt sonst aufs Portfolio),
     `base: '/humpad/'`, Portfolio-Screenshots, Artefakt-Build fürs Handy.
   - Werkzeuge prüfen: Visual Studio 2022 ist installiert (Build Tools/C++-Workload prüfen), CMake, VST3-SDK.
   - Spike: Electron startet HumPad unverändert; das Addon lädt **ein** VST3-Instrument (z. B. ein freies wie
     Surge XT oder Vital – vorher fragen, was ich installiert habe), spielt eine geplante Melodie über die
     Ringpuffer-Brücke. Messen: Latenz, Gleichlauf mit Tone-Spuren über mehrere Minuten, Knackser, CPU.
   - **Go/No-Go mit mir**, bevor weitergebaut wird.
1. **Desktop-Grundlage:** Electron-Hülle sauber aufsetzen; Plattform-Schicht (`platform/web` vs. `platform/desktop`)
   statt verstreuter `if`s, damit die Web-Version aus demselben Code baubar bleibt und Upstream-Merges einfach bleiben.
   Native Dateidialoge für Öffnen/Speichern/Export, Autosave in den App-Datenordner, zuletzt geöffnete Projekte,
   Fensterzustand, Installer (electron-builder, nur Windows). Mikrofon für das Summen prüfen.
2. **Plugins finden:** VST3-Ordner scannen (eigener Prozess, Ergebnis zwischenspeichern, Fehlschläge merken),
   eigene Kategorie „Plugins“ im Sound-Browser, erneut scannen auf Knopfdruck.
3. **VST3-Instrumente auf Spuren:** Plugin als `Voice`, Plugin-Fenster öffnen, Plugin-Zustand im Projekt speichern
   (Base64), fehlende Plugins beim Öffnen freundlich melden (Spur bleibt erhalten, stumm). Vorhören, Pads, Loop,
   Stopp (geplante Noten zurücknehmen) müssen wie bei eingebauten Instrumenten funktionieren.
4. **VST3-Effekte** in der Effektkette je Spur (Hin- und Rückweg über die Brücke, Latenz ausgleichen oder messen
   und dokumentieren).
5. **Export mit Plugins:** WAV/MP3 offline inkl. Plugin-Spuren (Plugins schneller als Echtzeit rendern, dann mischen).
6. **Feinschliff:** CPU-/Latenzanzeige, Puffergröße einstellbar, Verhalten bei Plugin-Absturz, MIDI-Keyboard-Eingang
   (Web MIDI), Doku.

## Regeln

- Mit mir auf **Deutsch** sprechen. Oberfläche **englisch**; Kommentare, Tests und Doku **deutsch**.
- `CLAUDE.md` des neuen Projekts von Anfang an pflegen (Architektur, Build-Befehle, Fallen).
- Lokal committen; **pushen nur, wenn ich es sage**. `gh` immer mit leerem `GITHUB_TOKEN` aufrufen
  (`GITHUB_TOKEN= gh …`), das Token in der Umgebung ist ungültig.
- Node-Falle: Das System-Node ist 18.15 (zu alt für Vite 8). Werkzeuge direkt mit dem fnm-Node starten
  (`node node_modules/vitest/vitest.mjs run`, `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`,
  `node node_modules/vite/bin/vite.js build`); `npm install` braucht `--legacy-peer-deps`.
- Dev-Server-Port **3070** (3050 gehört der Web-Version).
- Bestehende Tests müssen grün bleiben; neue Logik (Brücke, Zeitstempel, Plugin-Zustand) bekommt Tests.
- Audio-Last nur in Echtzeit messen (siehe PROGRESS.md der Web-Version, „Knackser“), nicht über Offline-Rendering.
- Keine Plugins herunterladen oder installieren, ohne mich zu fragen.

## Zuerst klären (vor Etappe 0 fragen)

1. Nur Windows, oder später auch macOS?
2. Nur für mich, oder soll ich die App weitergeben (dann Code-Signierung/Updates einplanen)?
3. Welche VST3-Plugins nutze ich und wo liegen sie?
