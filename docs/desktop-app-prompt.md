# Prompt: HumPad Desktop – native Klang-Engine, VST3, schrittweise

> Für eine neue Claude-Code-Sitzung. Arbeitsordner: `C:\Users\stepa\Documents\AIgames` (der Projektordner
> wird in Etappe 0 angelegt). Alles unter der Linie in den neuen Chat kopieren.

---

Ich möchte meine Browser-Musik-App **HumPad** zu einer **Desktop-App für Windows** ausbauen. Ziele:
1. **VST3-Plugins** (Instrumente und Effekte) laden.
2. Die **Leistungsgrenzen des Browsers** loswerden: Klang auf mehreren Prozessorkernen, geringe Latenz (WASAPI
   exklusiv/ASIO), keine Speicherbereinigung im Zeitablauf.

Weg: Die **Oberfläche bleibt** (React in Electron); die **Klang-Engine wird nativ** (C++) – aber **schrittweise**:
erst Plugins, dann ziehen die eingebauten Instrumente, Effekte, Mixer usw. einzeln um. Nach jeder Etappe muss die
App benutzbar sein. Ein kompletter nativer Neubau mit neuer Oberfläche ist **nicht** gewünscht.

Das Web-Projekt bleibt bestehen und wird weiterentwickelt; die Desktop-App ist ein eigenes Projekt mit eigenem Repo.

## Ausgangslage

- Web-Projekt: `C:\Users\stepa\Documents\AIgames\HumPad`, Repo `ThePanchuk/HumPad` (privat, Branch `main`),
  live unter https://thepanchuk.com/humpad/.
- Stack: Vite 8, React 19, TypeScript 7, Tone.js 15, zustand + immer, pitchy (Tonhöhe), Vitest. ~13 500 Zeilen TS.
- **Lies zuerst** `HumPad/CLAUDE.md` und die Abschnitte zu Audio in `HumPad/docs/PROGRESS.md` (Knackser, schlanke
  Stimmen, verspätete Noten) – nicht das ganze Projekt erkunden. Kernstellen: `src/audio/engine.ts` (gleicht den
  Graphen mit dem Projekt ab), `src/audio/scheduler.ts` (Look-ahead, `catchUp`), `src/audio/events.ts` (reine
  Ereignislogik), `src/audio/instruments/` (Schnittstelle `Voice`: `play/releaseAll/dispose`; Klangdefinitionen in
  `presets.ts`, native Web-Audio-Stimmen in `native.ts`), `src/audio/drums/`, `src/audio/effects/builders.ts`,
  `src/export/render.ts`, `src/persistence/`, `src/app/recording.ts`.

## Architektur (Vorschlag – in Etappe 0 prüfen und mit mir entscheiden)

- **Electron** als Hülle (gleiches Chromium wie im Browser, Node-Addons möglich).
- **Natives Addon in C++** (Node-API, CMake, Visual Studio 2022 ist installiert) = die neue Klang-Engine.
  **VST3-SDK** von Steinberg für Plugins – Lizenz vor Benutzung prüfen und mir nennen; JUCE (AGPL/kommerziell)
  nur nach Rückfrage. Kein VST2.
- **Übergangsphase – Web Audio ist Taktgeber:** Die native Engine hat zunächst **keine eigene Uhr**. Ein AudioWorklet
  holt Blöcke aus einem Ringpuffer (SharedArrayBuffer); ein nativer Thread rendert nach, sobald der Füllstand sinkt.
  So gibt es keinen Gleichlauf-Drift zwischen zwei Uhren. Noten kommen mit Zeitstempel aus dem vorhandenen Scheduler
  (der ohnehin vorausplant) und werden sample-genau gesetzt. Eine native Spur ist im TS-Code einfach eine `Voice`.
  Native Spuren laufen über einen nativen Mischbus; Rechenlast auf mehrere Threads verteilen, sobald es mehrere sind.
- **Endzustand – native Engine ist Taktgeber:** Wenn alles umgezogen ist, gibt die Engine direkt an das Audiogerät
  aus (WASAPI exklusiv, ASIO falls Lizenz passt); Web Audio wird überflüssig (höchstens noch Mikrofon).
- **Plugin-Fenster:** Editor (IPlugView) in eigenem nativen Fenster. **Plugin-Scan in eigenem Prozess**, damit ein
  abstürzendes Plugin die App nicht mitreißt.
- **Plattform-Schicht** im TS-Code (`platform/web` vs. `platform/desktop`) statt verstreuter `if`s, damit die
  Web-Version aus demselben Code baubar bleibt und Upstream-Merges einfach bleiben.

## Etappen und Budget

Ich nutze **Claude Code mit dem Pro-Plan**. Budget in **Arbeitsblöcken** (ein 5-Stunden-Fenster bis zum Limit).
Ich rechne mit etwa 5 Blöcken pro Woche; gesamt 40–65 Blöcke (≈ 2–3,5 Monate). **Läuft eine Etappe deutlich über
ihren Rahmen, anhalten und mit mir sprechen**, statt weiterzubohren.

Nach jeder Etappe: Tests + Typprüfung + Build + Prüfung in der laufenden App, `docs/PROGRESS.md` aktualisieren,
lokal committen, dann **auf mein Feedback warten**.

| # | Etappe | Blöcke | Ergebnis |
|---|---|---|---|
| 0 | Klären, Repo, Werkzeuge, Machbarkeit | 3–5 | Go/No-Go für die Architektur |
| 1 | Desktop-Grundlage | 2–3 | HumPad als installierbare Windows-App |
| 2 | Native Engine als Kern (Renderer hinter der Brücke) | 3–5 | Testton/Testinstrument nativ, sample-genau |
| 3 | Plugins finden | 2–3 | Plugin-Liste im Sound-Browser |
| 4 | VST3-Instrumente auf Spuren | 4–6 | erster echter Nutzen: eigene VSTs spielen |
| 5 | VST3-Effekte in der Effektkette | 2–3 | |
| 6 | Eingebaute Klänge umziehen (in Gruppen) | 12–20 | Synth-Presets, Drum-Kits, Effekte nativ |
| 7 | Mixer, Automation, Loopstation, Export nativ | 5–8 | ganze Wiedergabe nativ |
| 8 | Umschalten: Engine wird Taktgeber, direkte Ausgabe, Aufnahme | 4–6 | geringe Latenz |
| 9 | Feinschliff | 3–5 | |

**0 – Klären, Repo, Werkzeuge, Machbarkeit**
- Zuerst mich fragen: nur Windows oder später macOS? Nur für mich oder zum Weitergeben (Code-Signierung)?
  Welche VST3-Plugins nutze ich, wo liegen sie?
- Ordner `C:\Users\stepa\Documents\AIgames\HumPadDesktop` als Klon von `ThePanchuk/HumPad` **mit Historie**;
  `origin` → neues privates Repo `ThePanchuk/HumPad-Desktop` (`gh repo create`), `upstream` → `ThePanchuk/HumPad`
  (Web-Verbesserungen später per `git merge upstream/main`).
- Im Klon entfernen: `.github/workflows/deploy.yml` (deployt sonst aufs Portfolio), `base: '/humpad/'`,
  `portfolio/`, Artefakt-Build fürs Handy.
- Werkzeuge prüfen/einrichten: C++-Workload von VS 2022, CMake, VST3-SDK, Electron, Node-Addon-Build.
- Spike: Electron startet HumPad; das Addon lädt **ein** VST3-Instrument und spielt eine geplante Melodie über die
  Ringpuffer-Brücke. Messen: Latenz, Gleichlauf mit Tone-Spuren über ≥ 5 Minuten, Knackser, CPU. Ergebnis und
  Empfehlung kurz in PROGRESS.md.

**1 – Desktop-Grundlage:** Plattform-Schicht; native Dateidialoge für Öffnen/Speichern/Export; Autosave in den
App-Datenordner; zuletzt geöffnete Projekte; Fensterzustand; Installer (electron-builder). Mikrofon fürs Summen prüfen.

**2 – Native Engine als Kern:** Brücke produktionsreif (Füllstand, Unterlauf zählen, Neustart nach Stopp), Ereignis-
Warteschlange mit Zeitstempeln, Stopp nimmt geplante Noten zurück, nativer Mischbus, ein einfaches natives
Testinstrument als `Voice`. C++-Logik mit Unit-Tests (z. B. Catch2/GoogleTest oder kleines eigenes Testprogramm).

**3 – Plugins finden:** VST3-Ordner im eigenen Prozess scannen, Ergebnis zwischenspeichern, Fehlschläge merken;
Kategorie „Plugins“ im Sound-Browser; „Rescan“.

**4 – VST3-Instrumente:** Plugin als `Voice`; Plugin-Fenster; Plugin-Zustand im Projekt speichern (Base64); fehlende
Plugins beim Öffnen freundlich melden (Spur bleibt, stumm). Vorhören, Loop, Pads, Stopp wie bei eingebauten Klängen.

**5 – VST3-Effekte** in der Effektkette je Spur; Latenz der Plugins melden und ausgleichen.

**6 – Eingebaute Klänge umziehen**, in Gruppen (z. B. einfache Synths → FM/Filter-Synths → Drum-Kits → Effekte).
Je Klang: in C++ nachbauen und **automatisch vergleichen** – beide Engines rendern dieselbe Testphrase offline,
Pegel, Lautstärkeverlauf und Helligkeit vergleichen (so wurde in der Web-Version schon Tone vs. native Stimmen
abgeglichen, siehe PROGRESS.md „Audiolast allgemein gesenkt“). Mir dann nur eine kurze Hörprobe-Liste geben.
Umschalter alte/neue Engine je Klang, bis ich abgenommen habe.

**7 – Mixer, Automation, Loopstation, Export nativ:** Lautstärke/Pan/Mute/Solo, Automation, Limiter, Pegelanzeigen,
Pad-Taktgrenzen, Offline-Export (WAV/MP3) schneller als Echtzeit inklusive Plugins.

**8 – Umschalten:** Engine wird Taktgeber und gibt direkt aus (WASAPI exklusiv; ASIO nur, wenn die SDK-Lizenz passt –
vorher fragen); Puffergröße einstellbar; Aufnahme/Summen mit Latenzabgleich im neuen Weg; Web Audio entfernen,
soweit nicht mehr nötig.

**9 – Feinschliff:** CPU-/Latenzanzeige, Verhalten bei Plugin-Absturz, MIDI-Keyboard-Eingang, Doku.

## Regeln

- Mit mir auf **Deutsch** sprechen. Oberfläche **englisch**; Kommentare, Tests und Doku **deutsch**.
- `CLAUDE.md` des neuen Projekts von Anfang an pflegen – **kurz und genau** (Architektur, Build-Befehle, Fallen),
  damit spätere Sitzungen nicht neu erkunden müssen.
- Lokal committen; **pushen nur, wenn ich es sage**. `gh` immer mit leerem `GITHUB_TOKEN` (`GITHUB_TOKEN= gh …`),
  das Token in der Umgebung ist ungültig.
- Node-Falle: System-Node ist 18.15 (zu alt für Vite 8). Werkzeuge direkt mit dem fnm-Node starten
  (`node node_modules/vitest/vitest.mjs run`, `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`,
  `node node_modules/vite/bin/vite.js build`); `npm install` braucht `--legacy-peer-deps`.
- Dev-Server-Port **3070** (3050 gehört der Web-Version).
- Bestehende Tests bleiben grün; neue Logik (Brücke, Zeitstempel, Plugin-Zustand, Klangvergleich) bekommt Tests.
- Audio-Last nur in Echtzeit messen (Vorgehen in PROGRESS.md der Web-Version, „Knackser“), nicht über Offline-Rendering.
- Keine Plugins oder SDKs herunterladen/installieren, ohne mich zu fragen (Name, Quelle, Größe nennen).

**Kontingent sparen (Pro-Plan):**
- Eine Etappe (oder bei Etappe 6 eine Klanggruppe) pro Sitzung; danach neue Sitzung statt endlos weiter.
  Am Etappenende in PROGRESS.md festhalten, wo die nächste Sitzung einsteigt.
- Build- und Testausgaben kürzen (`| tail`, nur Fehler); keine großen Logs oder Dateien vollständig einlesen.
- Gezielt lesen statt ganze Ordner erkunden; CLAUDE.md und PROGRESS.md sind die Karte.
- Hörtests mache ich: Gib mir eine kurze Liste, worauf ich achten soll, statt lange Messläufe zu fahren.
- Lange Builds im Hintergrund starten; nicht in Schleifen warten oder abfragen.
