> **Verworfen am 10.11.2026.** Stattdessen: Electron-Hülle um die Web-App, nur Windows (`desktop/`, siehe
> docs/PROGRESS.md „Desktop-App für Windows“). Datei bleibt nur zum Nachlesen.

# Prompt: HumPad Desktop – native Klang-Engine, Plugins, Windows/macOS/Linux

> Für eine neue Claude-Code-Sitzung. Arbeitsordner: `C:\Users\stepa\Documents\AIgames` (der Projektordner
> wird in Etappe 0 angelegt). Alles unter der Linie in den neuen Chat kopieren.

---

Ich möchte meine Browser-Musik-App **HumPad** zu einer **Desktop-App** ausbauen. Ziele:
1. **Audio-Plugins** laden (Instrumente und Effekte) – möglichst alle verbreiteten Plugins.
2. Die **Leistungsgrenzen des Browsers** loswerden: Klang auf mehreren Prozessorkernen, geringe Latenz,
   keine Speicherbereinigung im Zeitablauf.
3. Läuft auf **Windows, macOS und Linux** und wird **kostenlos an andere weitergegeben**: fertige Downloads für normale
   Nutzer (Installer, Updates). Zunächst **ohne kostenpflichtige Signierung** – mit klarer Anleitung für die
   Warnmeldungen; Signierung wird so vorbereitet, dass sie sich später ohne Umbau einschalten lässt.

Weg: Die **Oberfläche bleibt** (React in Electron); die **Klang-Engine wird nativ** (C++) – aber **schrittweise**:
erst Plugins, dann ziehen die eingebauten Instrumente, Effekte, Mixer usw. einzeln um. Nach jeder Etappe muss die
App benutzbar sein. Ein kompletter nativer Neubau mit neuer Oberfläche ist **nicht** gewünscht.
Reihenfolge: **zuerst Windows** (dort entwickle und teste ich), aber von Anfang an portabel bauen und per CI auf allen
drei Systemen kompilieren; macOS und Linux werden in eigenen Etappen fertiggestellt.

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
- Mein Rechner: Windows 10, Visual Studio 2022 installiert. Mac/Linux-Zugang: in Etappe 0 fragen.

## Architektur (Vorschlag – in Etappe 0 prüfen und mit mir entscheiden)

- **Electron** als Hülle (gleiches Chromium auf allen drei Systemen, Node-Addons möglich).
- **Natives Addon in C++** (Node-API, CMake) = die neue Klang-Engine; ein Codebestand für alle Systeme,
  Systemspezifisches nur hinter kleinen Schnittstellen (Audiogerät, Plugin-Fenster, Plugin-Pfade).
- **Plugin-Formate:** **VST3** (alle Systeme, Steinberg-SDK) zuerst, dann **CLAP** (offenes Format, MIT, einfach).
  **Audio Units** auf macOS optional später (viele Mac-Plugins gibt es auch als VST3). **Kein VST2** (SDK nicht mehr
  lizenzierbar).
- **Audiogerät:** plattformübergreifende Bibliothek mit freier Lizenz (z. B. miniaudio oder RtAudio – in Etappe 0
  vergleichen): WASAPI (ASIO nur, wenn die SDK-Lizenz zur Weitergabe passt), CoreAudio, ALSA/PipeWire (JACK optional).
- **Übergangsphase – Web Audio ist Taktgeber:** Die native Engine hat zunächst **keine eigene Uhr**. Ein AudioWorklet
  holt Blöcke aus einem Ringpuffer (SharedArrayBuffer); ein nativer Thread rendert nach, sobald der Füllstand sinkt.
  So gibt es keinen Gleichlauf-Drift zwischen zwei Uhren. Noten kommen mit Zeitstempel aus dem vorhandenen Scheduler
  (der ohnehin vorausplant) und werden sample-genau gesetzt. Eine native Spur ist im TS-Code einfach eine `Voice`.
  Native Spuren laufen über einen nativen Mischbus; Rechenlast auf mehrere Threads verteilen, sobald es mehrere sind.
- **Endzustand – native Engine ist Taktgeber:** Wenn alles umgezogen ist, gibt die Engine direkt an das Audiogerät
  aus; Web Audio wird überflüssig (höchstens noch Mikrofon).
- **Plugin-Fenster:** Editor in eigenem nativen Fenster (HWND / NSView / X11). **Plugin-Scan in eigenem Prozess**;
  weil die App weitergegeben wird, prüfen, ob Plugins später auch zur Laufzeit abgeschottet laufen sollen
  (eigener Host-Prozess, ein Absturz reißt die App nicht mit) – Aufwand und Latenz mit mir abwägen.
- **Plattform-Schicht** im TS-Code (`platform/web` vs. `platform/desktop`) statt verstreuter `if`s, damit die
  Web-Version aus demselben Code baubar bleibt und Upstream-Merges einfach bleiben.
- **Lizenzen:** Weil die App weitergegeben wird, muss jede Abhängigkeit das erlauben. Keine GPL/AGPL-Bibliothek
  (z. B. JUCE unter AGPL) ohne meine Zustimmung – das würde erzwingen, den eigenen Code offenzulegen.
  Für jedes SDK (VST3, CLAP, ASIO, Audio-Bibliothek) Lizenz und ggf. Logo-/Markenregeln kurz in `docs/LICENSES.md`.
  Falls ich mich für **Open Source** entscheide, sind GPL-Bibliotheken (z. B. JUCE, ASIO) möglich, sofern die Lizenzen
  zueinander passen – dann Aufwand und Nutzen mit mir neu abwägen.

## Testen: so viel wie möglich selbst, den Rest gezielt an mich

**Du testest alles, was sich automatisieren oder messen lässt, selbst.** Ich übernehme nur, was du nicht kannst
(Hören, echte Mac-/Linux-Hardware, Bedienung im Alltag). Dafür:

- **Unit-Tests** für TS und C++ (Brücke, Zeitstempel, Ereignisse, Plugin-Zustand, Klangbausteine).
- **Ende-zu-Ende-Tests der App** (z. B. Playwright mit Electron): App starten, Projekt laden, abspielen, Plugin-Spur
  anlegen, speichern/öffnen, exportieren – ohne Fehler in Konsole und Logs.
- **Klang messen statt hören:** Die native Engine bekommt einen Testmodus, der ihre Ausgabe mitschneidet (WAV) und
  Zähler liefert (Pufferunterläufe, verspätete Ereignisse, CPU je Block). Daraus prüfst du automatisch: Noten-Einsätze
  sample-genau an der erwarteten Stelle (Onset-Erkennung), keine Sprünge/Knackser, Pegel, Gleichlauf über ≥ 5 Minuten,
  Abgleich alt/neu je Klang (Etappe 6).
- **Plugin-Tests ohne Downloads in der CI:** Beispiel-Plugins aus dem VST3-SDK (z. B. AGain, Note Expression Synth)
  und aus den CLAP-Beispielen selbst bauen; dazu ein eigenes **absichtlich abstürzendes Test-Plugin** für den
  Absturzschutz.
- **CI auf allen drei Systemen** mit Audio-Ausgabe auf ein Null-Gerät (in der CI gibt es keine Soundkarte);
  Linux-Oberfläche unter xvfb.
- **Plugin-Fenster:** soweit möglich per Screenshot prüfen (auf Windows lokal, in der CI nur, ob das Fenster aufgeht).

**Test-Plugins wählst du selbst aus:** kostenlose, gängige Plugins mit VST3 (und möglichst CLAP) für alle drei
Systeme, Download ohne Konto/Anmeldung. Kandidaten (Formate, Lizenz und Bezugsquelle vorher prüfen):
Surge XT (Synth), Dexed (FM-Synth), OB-Xd (Analog-Synth), TAL-NoiseMaker (Synth), Airwindows Consolidated (Effekte),
Dragonfly Reverb (Hall), ChowTapeModel (Bandsättigung). Mir **einmal** die Auswahl mit Quelle, Größe und Lizenz
nennen; nach meinem OK darfst du sie von den offiziellen Seiten herunterladen und installieren.

**Liste für mich:** `docs/TESTPLAN.md` führt alle Punkte, die nur ich prüfen kann, als Checkliste je Etappe – jeweils
mit kurzen Schritten und worauf ich achten soll (z. B. „Surge XT laden, C-Dur-Akkord halten: kein Knacken, kein
Nachhinken gegenüber der Drum-Spur“). Am Ende jeder Etappe die neuen Punkte auch im Chat nennen. Was ich abhake
oder als Fehler melde, übernimmst du in die nächste Sitzung.

## Etappen und Budget

Ich nutze **Claude Code mit dem Pro-Plan**. Budget in **Arbeitsblöcken** (ein 5-Stunden-Fenster bis zum Limit).
Ich rechne mit etwa 5 Blöcken pro Woche; gesamt 55–90 Blöcke (≈ 3–4,5 Monate). **Läuft eine Etappe deutlich über
ihren Rahmen, anhalten und mit mir sprechen**, statt weiterzubohren.

Nach jeder Etappe: alle automatischen Tests (lokal + CI auf allen drei Systemen) grün, Prüfung in der laufenden App,
`docs/PROGRESS.md` und `docs/TESTPLAN.md` aktualisieren, lokal committen, mir die neuen Testpunkte nennen, dann
**auf mein Feedback warten**.

| # | Etappe | Blöcke | Ergebnis |
|---|---|---|---|
| 0 | Klären, Repo, Werkzeuge, CI, Machbarkeit | 4–6 | Go/No-Go für die Architektur |
| 1 | Desktop-Grundlage (Windows) | 2–3 | HumPad als Windows-App |
| 2 | Native Engine als Kern (Renderer hinter der Brücke) | 3–5 | Testinstrument nativ, sample-genau |
| 3 | Plugins finden (VST3) | 2–3 | Plugin-Liste im Sound-Browser |
| 4 | VST3-Instrumente auf Spuren | 4–6 | erster echter Nutzen: eigene Plugins spielen |
| 5 | VST3-Effekte, dann CLAP | 4–6 | beide Formate als Instrument und Effekt |
| 6 | Eingebaute Klänge umziehen (in Gruppen) | 12–20 | Synth-Presets, Drum-Kits, Effekte nativ |
| 7 | Mixer, Automation, Loopstation, Export nativ | 5–8 | ganze Wiedergabe nativ |
| 8 | Umschalten: Engine wird Taktgeber, direkte Ausgabe, Aufnahme | 4–6 | geringe Latenz |
| 9 | macOS fertigstellen | 4–7 | Audiogerät, Plugin-Fenster, Mikrofon-Freigabe, Pakete |
| 10 | Linux fertigstellen | 3–6 | Audiogerät, X11-Plugin-Fenster, Pakete |
| 11 | Verteilung | 4–6 | signierte Installer, Updates, Release-Ablauf |
| 12 | Feinschliff | 3–5 | |

**0 – Klären, Repo, Werkzeuge, CI, Machbarkeit**
- Bereits entschieden: kostenlos, alle drei Systeme, fertige Downloads, zunächst ohne Zertifikate, Test-Plugins
  wählst du (siehe „Testen“). Noch fragen, kurz und mit Empfehlung: Habe ich Zugang zu einem Mac und/oder
  Linux-Rechner zum Testen (sonst: welche Punkte bis dahin offen bleiben)? Soll der Code Open Source werden
  (beeinflusst Lizenzwahl, siehe Architektur)?
- Ordner `C:\Users\stepa\Documents\AIgames\HumPadDesktop` als Klon von `ThePanchuk/HumPad` **mit Historie**;
  `origin` → neues privates Repo `ThePanchuk/HumPad-Desktop` (`gh repo create`), `upstream` → `ThePanchuk/HumPad`
  (Web-Verbesserungen später per `git merge upstream/main`).
- Im Klon entfernen: `.github/workflows/deploy.yml` (deployt sonst aufs Portfolio), `base: '/humpad/'`,
  `portfolio/`, Artefakt-Build fürs Handy.
- Werkzeuge prüfen/einrichten: C++-Workload von VS 2022, CMake, VST3-SDK, Electron, Node-Addon-Build.
- **CI** (GitHub Actions): Build + Tests auf Windows, macOS, Linux bei jedem Push, damit Portabilitätsfehler früh
  auffallen. Hinweis an mich: Bei privaten Repos verbrauchen macOS-Minuten das Freikontingent um ein Vielfaches –
  Verbrauch schätzen, Builds cachen, macOS ggf. nur auf Knopfdruck.
- Spike (Windows): Electron startet HumPad; das Addon lädt **ein** VST3-Instrument und spielt eine geplante Melodie
  über die Ringpuffer-Brücke. Messen: Latenz, Gleichlauf mit Tone-Spuren über ≥ 5 Minuten, Knackser, CPU.
  Ergebnis und Empfehlung kurz in PROGRESS.md.

**1 – Desktop-Grundlage (Windows):** Plattform-Schicht; native Dateidialoge für Öffnen/Speichern/Export; Autosave in
den App-Datenordner; zuletzt geöffnete Projekte; Fensterzustand; unsignierter Installer (electron-builder) zum Testen.
Mikrofon fürs Summen prüfen.

**2 – Native Engine als Kern:** Brücke produktionsreif (Füllstand, Unterlauf zählen, Neustart nach Stopp), Ereignis-
Warteschlange mit Zeitstempeln, Stopp nimmt geplante Noten zurück, nativer Mischbus, ein einfaches natives
Testinstrument als `Voice`. C++-Logik mit Unit-Tests (z. B. Catch2/GoogleTest), laufen in der CI.

**3 – Plugins finden:** Standard-Plugin-Ordner je System, eigene Ordner einstellbar; Scan im eigenen Prozess,
Ergebnis zwischenspeichern, Fehlschläge merken; Kategorie „Plugins“ im Sound-Browser; „Rescan“.

**4 – VST3-Instrumente:** Plugin als `Voice`; Plugin-Fenster; Plugin-Zustand im Projekt speichern (Base64); fehlende
Plugins beim Öffnen freundlich melden (Spur bleibt, stumm). Vorhören, Loop, Pads, Stopp wie bei eingebauten Klängen.

**5 – VST3-Effekte, dann CLAP:** Effekte in der Effektkette je Spur, Plugin-Latenz melden und ausgleichen.
Danach CLAP-Host hinter derselben internen Plugin-Schnittstelle (Instrument + Effekt).

**6 – Eingebaute Klänge umziehen**, in Gruppen (z. B. einfache Synths → FM/Filter-Synths → Drum-Kits → Effekte).
Je Klang: in C++ nachbauen und **automatisch vergleichen** – beide Engines rendern dieselbe Testphrase offline,
Pegel, Lautstärkeverlauf und Helligkeit vergleichen (so wurde in der Web-Version schon Tone vs. native Stimmen
abgeglichen, siehe PROGRESS.md „Audiolast allgemein gesenkt“). Mir dann nur eine kurze Hörprobe-Liste geben.
Umschalter alte/neue Engine je Klang, bis ich abgenommen habe.

**7 – Mixer, Automation, Loopstation, Export nativ:** Lautstärke/Pan/Mute/Solo, Automation, Limiter, Pegelanzeigen,
Pad-Taktgrenzen, Offline-Export (WAV/MP3) schneller als Echtzeit inklusive Plugins.

**8 – Umschalten:** Engine wird Taktgeber und gibt direkt aus; Gerät und Puffergröße einstellbar; Aufnahme/Summen
mit Latenzabgleich im neuen Weg; Web Audio entfernen, soweit nicht mehr nötig.

**9 – macOS:** CoreAudio, Plugin-Fenster (NSView/Cocoa), Mikrofon-Berechtigung, Apple Silicon + Intel (Universal),
Plugin-Pfade; optional Audio Units nach Rückfrage. Ad-hoc signieren (nötig auf Apple Silicon). Entitlements schon
für später vorbereiten: Hardened Runtime + `com.apple.security.cs.disable-library-validation` (sonst lädt eine
signierte App keine fremden Plugins), Mikrofon (`com.apple.security.device.audio-input`) – prüfen, ob mehr nötig ist. Tests auf einem echten Mac (meinem oder geliehenen) – was nur
in der CI geprüft werden konnte, klar benennen.

**10 – Linux:** ALSA/PipeWire (JACK optional), Plugin-Fenster unter X11 (Wayland-Verhalten dokumentieren),
Pakete (AppImage, ggf. .deb). Testen in einer VM oder auf echter Hardware.

**11 – Verteilung für normale Nutzer:** Fertige Downloads aus der CI über GitHub Releases: Windows-Installer,
macOS-`.dmg` (Universal), Linux-AppImage. **Zunächst unsigniert** (macOS ad-hoc). Dazu eine kurze, bebilderte
Installationsanleitung für Nicht-Techniker: Windows-SmartScreen („Weitere Informationen → Trotzdem ausführen“),
macOS ab Version 15 („Systemeinstellungen → Datenschutz & Sicherheit → Trotzdem öffnen“), Linux (AppImage ausführbar
machen). Wortlaut der Meldungen vorher aktuell prüfen. Automatische Updates (z. B. electron-updater; prüfen, was
unsigniert auf macOS funktioniert – sonst Hinweis auf neue Version in der App). Lizenz-/Drittanbieterhinweise in der
App, Absturzberichte nur mit Einwilligung. **Signierung vorbereiten, aber ausgeschaltet lassen:** Release-Workflow
so bauen, dass Windows-Signierung (z. B. SignPath Foundation, kostenlos für Open Source, oder ein Zertifikat) und
Apple-Signierung + Notarisierung (Apple Developer Program, kostenpflichtig) nur über Geheimnisse in der CI
eingeschaltet werden. Zertifikate und Geheimnisse richte ich selbst ein – du sagst mir, was nötig ist.

**12 – Feinschliff:** CPU-/Latenzanzeige, Verhalten bei Plugin-Absturz, MIDI-Keyboard-Eingang, Doku.

## Regeln

- Mit mir auf **Deutsch** sprechen. Oberfläche **englisch**; Kommentare, Tests und Doku **deutsch**.
- `CLAUDE.md` des neuen Projekts von Anfang an pflegen – **kurz und genau** (Architektur, Build-Befehle je System,
  Fallen), damit spätere Sitzungen nicht neu erkunden müssen.
- Lokal committen; **pushen nur, wenn ich es sage**. `gh` immer mit leerem `GITHUB_TOKEN` (`GITHUB_TOKEN= gh …`),
  das Token in der Umgebung ist ungültig.
- Node-Falle: System-Node ist 18.15 (zu alt für Vite 8). Werkzeuge direkt mit dem fnm-Node starten
  (`node node_modules/vitest/vitest.mjs run`, `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`,
  `node node_modules/vite/bin/vite.js build`); `npm install` braucht `--legacy-peer-deps`.
- Dev-Server-Port **3070** (3050 gehört der Web-Version).
- Kein systemspezifischer Code außerhalb der dafür vorgesehenen Schnittstellen; die CI muss auf allen drei Systemen
  grün sein, bevor eine Etappe als fertig gilt (ab Etappe 0).
- Bestehende Tests bleiben grün; neue Logik (Brücke, Zeitstempel, Plugin-Zustand, Klangvergleich) bekommt Tests.
- Audio-Last nur in Echtzeit messen (Vorgehen in PROGRESS.md der Web-Version, „Knackser“), nicht über Offline-Rendering.
- Keine Plugins, SDKs oder Zertifikate herunterladen/installieren/kaufen, ohne mich zu fragen (Name, Quelle, Größe,
  Lizenz bzw. Preis nennen) – Ausnahme: die von mir einmal freigegebene Liste der Test-Plugins. Nichts kaufen.

**Kontingent sparen (Pro-Plan):**
- Eine Etappe (oder bei Etappe 6 eine Klanggruppe) pro Sitzung; danach neue Sitzung statt endlos weiter.
  Am Etappenende in PROGRESS.md festhalten, wo die nächste Sitzung einsteigt.
- Build-, CI- und Testausgaben kürzen (`| tail`, nur Fehler); keine großen Logs oder Dateien vollständig einlesen.
- Gezielt lesen statt ganze Ordner erkunden; CLAUDE.md und PROGRESS.md sind die Karte.
- Hörtests mache ich: Gib mir eine kurze Liste, worauf ich achten soll, statt lange Messläufe zu fahren.
- Lange Builds im Hintergrund starten; CI-Läufe nicht in Schleifen abfragen.
