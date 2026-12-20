# Fortschritt

## Entscheidungen (24.10.2026)

- Name/Ordner: **HumPad** (`Documents\AIgames\HumPad`), Git lokal, seit 28.10.2026 auch auf GitHub (`ThePanchuk/HumPad`, privat). Bis 24.10.2026 hieß das Projekt „Summwerk“
  (alte Projektdateien `*.summwerk.json` lassen sich weiter öffnen).
- Pads: zwei Buttons pro Pad wählen den Startmodus („Von vorn“ / „Synchron“), Klick aufs Pad
  bzw. Zahlentaste startet/stoppt in diesem Modus.
- Pad-Ansicht: Arrangement schweigt, Takt und Tempo laufen weiter.
- MP3: LGPL-Encoder (`@breezystack/lamejs`) ist ok, wird erst beim Export nachgeladen.

## Öffentlich + Download über die Portfolio-Seite (20.12.2026)

- Repo `ThePanchuk/HumPad` ist öffentlich, Lizenz **GPL-3.0** (`LICENSE`, auch `desktop/package.json`).
- Der Knopf „Desktop app“ samt Dialog ist aus der Web-App entfernt (`app/desktopDownload.ts`,
  `ui/desktop/DownloadDialog.tsx` und Test gelöscht). Die Installer bietet jetzt die Portfolio-Seite an
  (thepanchuk.com → HumPad → Knöpfe „GitHub“ und „Download“ mit Wahl Windows/macOS); sie liest weiter
  `/humpad/download/latest.json` aus `desktop.yml`.
- `CLAUDE.md` ist jetzt eine englische Anleitung für alle, die das Repo mit Claude benutzen; die
  Betreiber-Notizen (Deploy, Node-Falle, Artefakt, Push-Regeln) stehen in `docs/MAINTAINER.md`.
  `README.md` neu. `.claude/launch.json` ist nur noch lokal (enthielt Pfade dieses Rechners).

## Mehr Beat-Vorlagen, nach Stil gruppiert (10.11.2026)

- 12 neue Vorlagen in `model/drumPatterns.ts`, jetzt 19 insgesamt:
  - Electronic: House, Techno, Disco, Electro, Drum & Bass (~170 BPM), Half-time (Dubstep).
  - Hip-hop & urban: Lo-fi Hip-Hop.
  - Band: Rock (Ride + Crash), Funk, Ballad.
  - Fills: Tom fill (1 bar), Snare build-up (1 bar). Sie werden am besten in einen eigenen 1-Takt-Clip eingefügt.
- Toms, Ride und Crash kommen jetzt auch in Vorlagen vor.
- Jede Vorlage hat ein Feld `group`; das Menü „Insert beat…“ zeigt die Vorlagen in Gruppen (`<optgroup>`).
- Geprüft:
  - 171 Tests grün, inklusive neuer Prüfung auf eindeutige IDs und Gruppen; Typprüfung fehlerfrei.
  - Im Browser alle 19 Vorlagen eingefügt.
  - Offline-Rendering von Tom fill, Rock (Ride), Techno, Lo-fi und Snare build-up ist hörbar (Spitze 0,4–0,6).
  - Toms, Ride, Crash und Perc einzeln gerendert: alle klingen (808-Kit).
- Nicht automatisch prüfbar: ob die Grooves musikalisch gut klingen. Bitte selbst anhören.
- Desktop-App auf 0.2.0 erhöht, damit die Installer die neuen Beats enthalten; Lauf von `desktop.yml` gestartet.

## Desktop-App für Mac (CI) + Downloads auf der Webseite (10.11.2026)

- Mac-Version wird nur in der CI gebaut (kein Mac vorhanden): Universal-DMG (Apple Silicon + Intel), Notsignatur,
  App-Menü (Cut/Copy/Paste/Select All, Quit), Mikrofon-Abfrage mit Begründungstext, kein App Nap solange HumPad
  hörbar spielt (`powerSaveBlocker`, auch unter Windows: kein Ruhezustand während der Wiedergabe). Icon jetzt 1024 px.
- Workflow `.github/workflows/desktop.yml` (nur auf Knopfdruck): Windows + Mac bauen, gepackte App mit Selbsttest
  prüfen (Ersatz-Audioausgabe `HUMPAD_FAKE_AUDIO=1`, Ergebnis als Tabelle in der Job-Zusammenfassung), dann per SFTP
  nach thepanchuk.com/humpad/download/ mit `latest.json` (Version, Datum, Dateien, Größen).
- Webseite: Knopf „Desktop app“ in der Kopfleiste (nur Desktop-Breite, nur wenn `latest.json` erreichbar) öffnet einen
  Dialog mit beiden Downloads – das eigene System zuerst – und Schritt-für-Schritt-Hinweisen zu SmartScreen bzw.
  „Trotzdem öffnen“ auf dem Mac, plus Hinweis, dass Projekte per Datei zwischen Web und App wandern.
- Hosting-Entscheidung: IONOS-Webspace (GitHub Releases eines privaten Repos sind nicht öffentlich).
Geprüft: 170 Tests (neu: tests/app/desktopDownload.test.ts – Prüfung von latest.json, nur einfache Dateinamen),
Typprüfung, Web-Build; im Browser Knopf + Dialog mit Test-`latest.json`, Links zeigen auf `download/…`, ohne Datei kein
Knopf, keine Konsolenfehler; Windows-Installer neu gebaut, gepackte App besteht den Selbsttest (auch mit Ersatz-Audio).
Mac: nur CI – Hören, Mikrofon, Gatekeeper-Ablauf und Bedienung stehen in docs/TESTPLAN.md.
Erster Lauf (Run 42827661599): beide Builds + Upload grün. Windows-Runner: Selbsttest alle Phasen 0 zu spät,
Vorlauf ≥ 40 ms. Mac-Runner (VM, ohne Prioritätsanhebung): 0 zu spät, Vorlauf aber bis −28 ms (knapp unter der
Toleranz von 30 ms) – auf echter Hardware prüfen. DMG: Universal (x86_64 + arm64), Signatur adhoc. Live:
download/latest.json, HumPad-Setup-0.1.0.exe (115 MB) und HumPad-0.1.0-universal.dmg (194 MB) abrufbar, Knopf und
Dialog auf thepanchuk.com/humpad/ ohne Konsolenfehler.

## Desktop-App für Windows (Electron, Installer) (10.11.2026)

Ziel (Entscheidung 10.11.): HumPad soll nicht mehr von der Browserleistung eingeschränkt werden – vorerst nur eine
installierbare Windows-Datei. Der große Plan (native C++-Engine, VST3/CLAP, drei Systeme, `docs/desktop-app-prompt.md`)
ist **verworfen**. Falls später Open Source: GPL-3.0 (Antwort 10.11.).
Umsetzung: die unveränderte Web-App in Electron (`desktop/`, eigene `package.json`, Build `vite build --mode desktop`
→ `desktop/app`), Installer per electron-builder (NSIS, unsigniert) → `desktop/release/HumPad-Setup-0.1.0.exe` (≈ 120 MB).
- Chromium-Drosselung aus (`backgroundThrottling: false`, `disable-background-timer-throttling`,
  `disable-renderer-backgrounding`, `disable-backgrounding-occluded-windows`) – die Seite bleibt auch minimiert/versteckt
  „sichtbar“, der 1-s-Vorlauf für verdeckte Fenster greift deshalb nie.
- Renderer (Scheduler) und Chromium-Audio-Dienst laufen mit Priorität „Höher als normal“ (`raisePriority()`),
  damit andere Programme im Vordergrund HumPad nicht verdrängen.
- Eigenes Protokoll `app://humpad/` (feste Herkunft für Autosave/IndexedDB, sicherer Kontext für Worklets, Mikrofon,
  File System Access); nur Mikrofon, Dateizugriff und Zwischenablage erlaubt; externe Links im Standardbrowser.
- Ungespeicherte Änderungen: `beforeunload` würde in Electron das Schließen still verhindern → eigene Rückfrage
  („Close without saving / Cancel“).
- Kein Menü; Ctrl+Shift+I öffnet die Entwicklerwerkzeuge. Icon aus dem Favicon (`desktop/scripts/make-icon.cjs`).
- Selbsttest `HUMPAD_SELFTEST=<datei.json>` (desktop/main.cjs): Melodie in Schleife, je 15 s sichtbar / minimiert /
  wiederhergestellt / versteckt / versteckt + alle Kerne durch andere Prozesse voll ausgelastet; misst je 1/16 den
  Vorlauf des Schedulers (`__hp.probeTiming()`), schreibt JSON + Screenshot. `HUMPAD_THROTTLE=1` = Vergleich wie im Browser.

Gemessen (i5-7600K, 4 Kerne; „zu spät“ = Fenster > 30 ms nach seiner Startzeit geplant, dann greift `catchUp`):

| Phase | Desktop: zu spät / kleinster Vorlauf / größte Lücke | wie Browser (gedrosselt, normale Priorität) |
|---|---|---|
| sichtbar | 0 / 20 ms / 190 ms | 0 / 3 ms / 209 ms |
| minimiert | 0 / 25 ms / 190 ms | 2 / −115 ms / 1228 ms |
| versteckt | 0 / 40 ms / 167 ms | 0 / 117 ms / 548 ms (Vorlauf 1 s) |
| versteckt + volle CPU-Last | **0 / 42 ms / 160 ms** | **94 / −7,9 s / 9 s** |

Die gepackte `HumPad.exe` (win-unpacked) besteht denselben Test (alle Phasen 0 zu spät, keine Konsolenfehler).
Geprüft: 164 Tests, Typprüfung, Web-Build (Basis weiter `/humpad/`), Desktop-Build, Installer gebaut, Screenshot.
Grenzen: Web Audio rechnet weiter auf einem Audio-Thread (die Last lag zuletzt bei ≈ 6 %), keine Plugins;
Pufferunterläufe des Audio-Threads selbst misst der Test nicht (nur der Scheduler) → Hörtest in `docs/TESTPLAN.md`.
Nicht automatisch geprüft: Installieren/Deinstallieren, Mikrofon, Datei-Dialoge (native Fenster) → `docs/TESTPLAN.md`.

## Fehler: Instrument „Noise“ (8-Bit) fehlte im WAV/MP3-Export (09.11.2026)

Ursache: `lfsrNoiseVoice` entsorgte jede Note in Tones `onended` von `ToneBufferSource`. Das läuft über die
Kontext-Uhr (`context.setTimeout`), und Tones `OfflineContext.render()` lässt diese Uhr bis zum Ende durchlaufen,
**bevor** gerendert wird → alle Rauschnoten waren schon abgekoppelt, der Export stumm (live klang es).
Lösung: Rauschstimme aus direkten Web-Audio-Knoten (AudioBufferSource + Gain) mit nativem `onended`, wie `native.ts`.
Merke: Im Export-Pfad nichts über Tone-Rückrufe (`onended`, `context.setTimeout`) entsorgen.
Geprüft: Offline-Export jedes Presets (13) und Kits (5) im Browser – alle mit Pegel (Noise vorher RMS 0, jetzt 0,045);
live Noise per Probehören (Spitze 0,19), Stopp mitten in der Note ohne Fehler; Tests, Typprüfung, Build.

## Fehler: Töne verzerren/vermischen sich, wenn ein anderes Programm im Vordergrund ist (28.10.2026)

Ursache: Der Scheduler plant auf dem Hauptthread nur 0,1 s voraus. Ist das Fenster verdeckt (Browser drosselt)
oder hängt der Hauptthread, holt Tones Uhr die verpassten Fenster auf einmal nach; Web Audio spielt Startzeiten in
der Vergangenheit sofort → mehrere Melodietöne gleichzeitig, Summe übersteuert. Gemessen: bei sichtbarem Fenster
über 6 Minuten kein Wachstum (Stimmen, Pegel, Speicher stabil, 0 verspätete Noten); verdeckt bis 0,53 s zu spät,
nach 1,5 s Blockade 6 Noten im selben Moment.
Lösung:
- `catchUp()` (scheduler.ts): Ereignisse > 30 ms zu spät werden nicht gestapelt – gehaltene Noten setzen ab jetzt mit
  der Restdauer ein (Rest < 50 ms entfällt), Drums und Metronom entfallen.
- Vorlauf 1 s statt 0,1 s, solange das Fenster verdeckt ist (`visibilitychange`, nur am Echtzeit-Kontext).
- Tones Uhr setzt beim Verkleinern des Vorlaufs ihren Stand zurück und verarbeitet Ticks doppelt → der Scheduler
  überspringt schon geplante Fenster (`lastFrom`).
Geprüft: 164 Tests (neu: tests/audio/scheduler.test.ts), Typprüfung, Build; im Browser 1,5 s Blockade → nur eine
gekürzte Note nachgeholt statt 6 gestapelt; verdeckt/sichtbar umgeschaltet → Vorlauf 1 s/0,1 s, keine doppelten Noten,
Abstände gleichmäßig. Echtes Verdecken ließ sich im Test-Browser nicht erzwingen (nur simuliert).
Bekannte Kleinigkeit: Stopp innerhalb von 1 s nach dem Zurückkehren – schon geplante Drum-/Bass-Schläge können noch kommen.

## Deployment auf thepanchuk.com/humpad/ (28.10.2026)

- Web-Build mit `base: '/humpad/'` (nur `vite build`/`vite preview`; Dev-Server und Artefakt unverändert).
- `.github/workflows/deploy.yml` nach `PanchukPort/docs/deploy-subproject-prompt.md`: Build mit Node 22
  (`npm install --legacy-peer-deps`), Patch Notes nach `dist/patchnotes.json`, SFTP nach `/dist/humpad/`,
  Screenshots aus `portfolio/previews/` nach `/dist/images/previews/`.
- Fünf Screenshots (1600 × 1000): Startansicht, Beispielprojekt in Piano-Roll, Step-Sequencer, Timeline und Pads.
- Geprüft: Typprüfung und Build, `vite preview` unter `/humpad/` lädt alle Assets ohne Fehler.
- Offen: erster echter Deploy (Push); Mikrofon in der Android-App des Portfolios ungetestet.

## Summen verbessert: Prüfansicht, Stimmungsausgleich, Rauschmessung, Tonart (27.10.2026)

- Auswertung zweigeteilt (`pitch/convert.ts`): `measureHum` (teuer, einmal: pitchy-Frames + Grundrauschen) und
  `interpretHum` (billig: Schwellen, Glättung, Segmente, Noten) → Regler wirken sofort ohne neue Aufnahme.
- Prüfansicht nach Aufnahme/Datei (`ui/record/Review.tsx`, Phase `review`): Vorschau (Noten über Summ-Kurve,
  `HumPreview.tsx`), Anhören „Notes / My humming / Both“ (Leertaste = Both; `engine.audition`, unabhängig vom
  Vorhör-Schalter, Aufnahme zeitgleich zu Clip-Tick 0 ausgerichtet), Klang, Quantisierung, Einrasten, Stimmungsausgleich,
  Regler Sensitivity / Shortest note / Note splitting, „Reset detection“, „Record again“, „Add track“. Quantisierung und
  Tonart sind aus den Einstellungen vor der Aufnahme in die Prüfansicht gewandert.
- Regler 0–100, Mittelstellung = bisherige Standardwerte (`classifyParams`, `segmentParams`); „Note splitting“ steuert
  Tonwechsel-Schwelle, Hysterese, Pausenlänge (kurze Aussetzer) und Wiederanschlag. Einstellungen werden im Browser
  gespeichert (`humpad.humSettings`) und gelten auch für das Live-Einsummen in der Pad-Ansicht.
- Stimmungsausgleich (`pitch/intonation.ts`, `tuningOffset`): Kreismittel der Nachkommastellen aller Noten, nach Dauer
  gewichtet, wird vor dem Runden abgezogen; bei wild streuenden Tönen (Vektorlänge < 0,4) keine Korrektur.
  Sauber getroffene Töne können dadurch nie kippen (Abweichung bleibt < 0,5 Halbtöne).
- Rauschpegel: die Aufnahme lief schon im Vorzähler mit; Median des Pegels bis 0,15 s vor dem Einsatz = Grundrauschen
  (Klicks fallen durch den Median heraus). Gate = max(Rauschen × 2,5, 12 % des lauten Pegels) statt fester 0,006 –
  leises Summen in stillen Räumen geht durch, Raumrauschen wird höher abgeschnitten. Ohne Vorlauf (Datei) wie bisher.
- Tonart-Vorschlag (`guessKey`, Krumhansl-Schmuckler, Dur/Moll): „Sounds like A minor“, Einrasten in Projekt- oder
  erkannte Tonart, Knopf „Use as project key“ (eigener Undo-Schritt).
Geprüft: 159 Tests (neu u. a. Kreismittel, Tonart Dur/Moll/transponiert, Rauschmessung mit Klicks, Gate, Regler-Mitte =
alte Werte, ganze Kette: −45 Cent verstimmte Melodie mit Streuung → mit Ausgleich alle Töne richtig, ohne nicht).
Browser mit Ersatz-Mikrofon (A-Moll-Melodie, −45 Cent, Rauschen −51 dB): Prüfansicht zeigt 16/16 richtige Töne,
„45 cents flat“, „Room noise −51 dB“, „Sounds like A minor“; ohne Ausgleich 5 falsche Töne; Anhören aller drei
Varianten (Pegel am Master), Start/Stopp, Tonart übernehmen, Spur anlegen, Audiodatei-Weg, Handygröße, Escape.
Nicht geprüft: echtes Summen mit echtem Mikrofon – bitte selbst ausprobieren.

## Audiolast allgemein gesenkt: schlanke Stimmen + größerer Puffer (27.10.2026)

- Audio-Kontext mit `latencyHint: 'playback'` (singletons.ts): Puffer 10 → 20 ms, ≈ +10 ms Verzögerung beim Vorhören.
- Neue Stimmen-Engine `audio/instruments/native.ts`: je Note ein paar direkte Web-Audio-Knoten (Oszillatoren, Gains,
  Biquads), die nach dem Ausklingen enden – keine Kosten im Ruhezustand, Anlegen ≈ 0,3 ms. Rechnet wie Tone 15
  (Envelope-Kurven, FMSynth mit Träger/Modulator −10 dB, MonoSynth-Filterhüllkurve mit Exponent 2 als Werteverlauf,
  FatOscillator-Verstimmung/Phasen/Pegel, Pulswelle bandbegrenzt ohne Gleichanteil). Gleiche Tonhöhe schlägt neu an,
  höchstens 48 Noten je Spur. Alle polyfonen Presets umgestellt; Sub-Bass (einstimmig mit Glide) und Drums bleiben Tone.
- `VoicePool`, `polyphony.ts`, `prepare/trim` entfernt (nicht mehr nötig).
- Klangabgleich alt/neu (Testphrase, Offline): Pegel ≤ 0,9 dB, Lautstärkeverlauf ≤ 1,5 dB, Helligkeit Saw Lead ±2 %;
  Pulswellen ohne die Gleichanteil-Knacker von Tone.
- Echtzeit-Last mit dem Nutzerprojekt (FM-Keys-Akkorde): 44 % (Tone) → 14 % (Pool) → ≈ 6 % (Messauflösung ±5 %);
  Start 49 ms statt 154 ms; Export-Rendering 9,5× statt 1,25× Echtzeit; keine verspäteten Noten.
- Nebenbei gefundene ältere Fehler: (1) Tones `addAudioWorkletModule` lädt je Kontext nur EIN Modul – nach dem
  BitCrusher (Triangle) fehlte das Aufnahme-Worklet → Aufnahme lädt jetzt direkt über `audioWorklet.addModule`.
  (2) Einstimmige Tone-Synths (Sub-Bass, Flöten-Atem, Drum-Bausteine) warfen bei gleichzeitigen Tönen
  „Start time must be strictly greater“ und brachen die Wiedergabe ab → `strictStart()`.
Geprüft: 143 Tests, Typprüfung, Build; im Browser alle Instrumente/Kits mit Akkorden, Doppeltönen, Vorhören, Pads,
Aufnahme nach Triangle (Ersatz-Mikrofon), Export – ohne Fehler.

## Fehler: Knackser und Verzögerungen bei dichten Akkorden (26.10.2026)

Anlass: Nutzerprojekt mit FM-Keys, 6-Ton-Akkorde je zweimal als Sechzehntel (Release 0,9 s).
Echtzeit-Messung (AudioWorklet-Sonde, die künstliche Last erzeugt, bis der Audio-Thread zurückfällt → freie Reserve):
Wiedergabe belegte 44 % des Audio-Threads, nach dem Stopp noch 19 %. Ursachen:
- Jede Tone-Stimme kostet, solange sie existiert – auch still (FM ≈ 0,75 %); Abkoppeln spart nichts, nur `dispose()`.
- Der Pool belegte für jeden erneuten Anschlag derselben Tonhöhe eine weitere Stimme (bis 26 Stimmen).
- Anlegen einer Stimme kostet 2–7 ms auf dem Hauptthread → beim ersten Akkord 30–80 ms Blockade, Noten zu spät.
Lösung in `VoicePool`: gleiche Tonhöhe schlägt ihre Stimme neu an; `prepare()` legt vor dem Start so viele Stimmen an,
wie die nächsten 32 Takte brauchen (`polyphony.ts`, rein + Tests); `trim()` entsorgt stille Stimmen 2,5 s nach Stopp/Vorhören.
Außerdem behoben: Das frühere Aufräumen nach Notenzeit konnte beim Export (> 10 s) Stimmen vor dem Rendern entsorgen.
Ergebnis: Wiedergabe 14 %, nach Stopp 0 %, keine verspäteten Noten, Start ≈ 0,15 s später; Export vollständig.
Offen: Pads legen Stimmen weiter erst beim Spielen an (dort kein Vorab-Bedarf bekannt).

## Fehler: Störungen beim Verschieben von Noten während der Wiedergabe (26.10.2026)

Ursache: Beim Ziehen spielte jeder Tonhöhenschritt einen Vorschau-Ton – über dieselbe Instrumentstimme der Spur,
die auch die Wiedergabe spielt. Das klang wie falsche Töne im Track; bei einstimmigen Instrumenten (Sub-Bass,
Drum-Kits) brach der Vorschau-Ton zudem schon geplante Noten der Wiedergabe ab. Die Wiedergabe selbst lief sauber
(gemessen: keine verspäteten Ereignisse, keine Knackser in der Ausgabe).
Lösung: `engine.preview(…, { edit })` – Bearbeitungs-Rückmeldung (Note setzen/verschieben/transponieren, Schritt setzen)
entfällt während der Wiedergabe; bewusstes Vorhören (Klaviatur, Drum-Name) klingt weiter, aber über eine eigene,
bei Bedarf erzeugte Vorschau-Stimme je Spur (`previewVoice`, gleiche Effektkette). Restliche deutsche interne
Undo-Labels übersetzt. Im Browser mit echtem Ziehen geprüft: 0 Vorschau-Töne beim Ziehen, Klaviatur nur über die
Vorschau-Stimme, im Stillstand Vorschau wie bisher.

## Schalter „Preview“ (Vorhören an/aus) (26.10.2026)

Neuer Umschalter in der Transportleiste (Taste H, pro Browser gemerkt wie „Follow“, Standard an). Aus: kein Ton beim
Setzen/Verschieben/Transponieren von Noten, auf der Klaviatur, im Step-Sequencer und bei der Klangwahl; laufende
Klang-Vorschauen enden sofort, die ▶-Vorhörknöpfe im Klang-Browser sind ausgeblendet. Die Wiedergabe klingt normal.
Umsetzung zentral in `engine.preview()`/`previewPreset()` über `EngineOptions.previews()` (uiStore `previewSounds`).
Im Browser geprüft: an → Vorschau klingt; aus → 0 Vorschau-Aufrufe, Wiedergabe spielt weiter; Taste H schaltet.

## Pads: Taktmarkierungen im Fortschrittsbalken (26.10.2026)

Der Fortschrittsbalken jedes Pads ist in Takte geteilt (schmale Lücken in Pad-Farbe, `--pad-bg`), sichtbar auf
Füllung und Hintergrund; ab 17 Takten nur jeder 4. Takt. Balken 6 px hoch. Im Browser geprüft (1, 2, 4, 8, 32 Takte).

## Fehler: Noten verschluckt bei vielen gleichzeitigen Tönen (26.10.2026)

Ursache: `Tone.PolySynth` hat höchstens 32 Stimmen und hält jede Stimme bis Notenende + Release belegt;
darüber verwirft es neue Noten stillschweigend („Max polyphony exceeded. Note dropped.“). Bei vollen Akkorden
oder langen Noten (z. B. Piano) fehlten ganze Anschläge.
Lösung: eigener Stimmen-Pool `VoicePool` in `audio/instruments/voices.ts` für alle polyfonen Presets –
teilt beim Planen zu, übernimmt notfalls die älteste klingende Stimme (Voice Stealing), gibt lange ruhende
Stimmen frei und nimmt beim Stopp schon geplante Einsätze zurück.
Geprüft: Offline-Rendering 32 × 10-Ton-Akkord (Achtel, je 2 s lang) – vorher fielen 8 Anschläge auf −22…−36 dB ab,
jetzt alle bei −6…−9 dB; über den Export-Weg ebenfalls vollständig. Tests, Typprüfung, Build grün.
Offen: Sehr dichte Akkorde übersteuern den Master leicht (Limiter-Einschwingzeit, Spitzen bis ≈ +1 dB).

## Oberfläche auf Englisch (26.10.2026)

Alle sichtbaren Texte übersetzt: Beschriftungen, Tooltips, aria-Labels, Hinweise in der Statuszeile,
Undo-Beschriftungen, Status- und Fehlermeldungen, Dialoge, Canvas-Texte, Presets/Kits/Effekte/Tonleitern,
Standardnamen (Track n, Melody n, Hummed n, New Project). Notennamen jetzt mit B statt H, Zahlen mit Punkt
(1.2 kHz, ×1.25, −3.0 dB), Datum der Sicherungen im Format en-GB, `<html lang="en">`.
Kommentare, Tests und Doku bleiben deutsch. Gespeicherte Projekte behalten ihre alten (deutschen) Spur-/Clipnamen.

Geprüft: 143 Tests grün (Erwartungen angepasst), Typprüfung, Build; im Browser alle Ansichten und Dialoge
per Textsuche auf deutsche Reste durchsucht – keine gefunden.

## Etappe 8 – Export und Speichern ✅ (wartet auf Feedback)

Umgesetzt:
- Button „Export“ in der Kopfzeile: WAV 16/24 Bit, MP3 128/192/320 kbit/s, MIDI; Bereich „Ganzer Song“
  (bis zur letzten Platzierung, auf ganze Takte) oder „Loop-Bereich“; Längenanzeige, Fortschritt, klare Fehlermeldung
  bei leerer Zeitleiste.
- WAV: Offline-Rendering (`src/export/render.ts`) mit demselben Signalweg wie die Wiedergabe – Instrumente, Effekte
  (Hall wartet auf seine Impulsantwort), Lautstärke-Automation, Lautstärke/Pan/Stumm/Solo, Master + Limiter;
  3 s Ausklang, Stille am Ende wird abgeschnitten. Eigene Offline-Hülle statt Tone.Offline: dessen Pause pro
  Audio-Sekunde wird in verdeckten Fenstern auf ~1 s gebremst (20-s-Song: 17 s → rund 4 s).
- MP3: LAME (`@breezystack/lamejs`, LGPL) wird erst beim MP3-Export nachgeladen (eigener Chunk), kodiert in Häppchen.
- MIDI (`@tonejs/midi`): eine Spur pro Instrument mit GM-Programm, Drums auf Kanal 10, Tempo und Taktart,
  stumme Spuren weg, Solo beachtet; 480 Ticks pro Viertel wie in HumPad.
- Speichern der Dateien: Datei-Dialog (Chrome/Edge) bzw. Download. Im claude.ai-Artefakt sind nur bestimmte Endungen
  erlaubt – dort kommt die Datei als ZIP (eigener ZIP-Schreiber `src/export/zip.ts`).
- Autosave im Browser (IndexedDB, `src/persistence/autosave.ts`): ungespeicherte Änderungen werden 2 s nach der
  letzten Änderung gesichert (und beim Verlassen der Seite), die letzten 10 Stände bleiben. Beim Start wird der
  letzte Stand angeboten; Button „Automatische Sicherungen“ (Uhr-Symbol) listet alle zum Laden. Mit `?test` aus.
- Projekt als JSON speichern/laden gab es schon (Etappe 1).

Geprüft: 143 Unit-Tests grün (neu: WAV-Kopf/Verschachtelung/Begrenzung/24 Bit/Stille, 16-Bit-Wandlung, CRC-32 und
ZIP-Aufbau, Exportbereich, MIDI-Rundreise mit Spuren/Kanälen/Noten/Tempo/Taktart/Programm, Loop-Bereich, stumme Spuren,
Beispielprojekt). Im Browser: Offline-Render des Beispiels (auch mit Hall, Echo, 8-Bit-Kit) – richtige Länge, Spitze
−1,5 dB (Limiter), Fade-In und Solo wirken; MP3 mit gültigem Rahmenkopf; Wiedergabe nach Export ok; Autosave mit
10er-Grenze, Wiederherstellen nach Neuladen, Sicherungs- und Export-Dialog, Handygröße.
Nicht geprüft: das tatsächliche Speichern über Datei-Dialog bzw. die Download-Freigabe im Artefakt (öffnet Systemdialoge).

## Etappe 7 – Loopstation ✅

Umgesetzt:
- Vierte Ansicht „Pads“ (Taste P). Gleiche Clips, gleiches Tempo; das Arrangement schweigt, ein globaler Takt läuft durch.
- Jeder Clip liegt auf einem eigenen Pad (`model/ops/pads.ts`): gespeichert werden Reihenfolge und Startmodus,
  neue Clips erscheinen automatisch auf dem nächsten freien Pad. Altes Dateiformat (Clip-IDs) wird beim Laden umgewandelt.
- Pads unabhängig, beliebig viele gleichzeitig; jeder Clip wiederholt sich nach seiner eigenen Länge.
- Start/Stopp quantisiert zum nächsten Taktanfang – ausgeführt im Scheduler an der Taktgrenze (Audio-Zeit),
  die Anzeige wechselt zur Klangzeit. Wartende Pads blinken, erneutes Drücken nimmt den Wunsch zurück.
- Startmodus je Pad mit zwei Buttons: „Von vorn“ (Clip-Anfang) oder „Synchron“ (als liefe er seit Takt 1).
- Bedienung: Maus/Finger, Ziffernreihe und Ziffernblock 1–9, 0; Bänke à 10 Pads (Buttons, Bild auf/ab);
  Esc = alle stoppen. Kürzel werden in Eingabefeldern ignoriert. Fortschrittsbalken je Pad, Taktanzeige.
- Live einsummen: Länge 1/2/4/8 Takte oder frei (Stopp → endet am nächsten Takt), Mithören „Mit Pads“ oder
  „Nur Metronom“ (Pads stumm), Start am nächsten Takt mit Countdown. Der neue Loop landet auf einem freien Pad
  und läuft nahtlos weiter (als hätte er bei Aufnahmebeginn gestartet). Nutzt Klang/Quantisierung/Latenz aus dem Summen-Dialog.
- Performance aufnehmen: beginnt am nächsten Takt, schreibt Pad-Starts/-Stopps mit; beim Beenden werden daraus
  Platzierungen (mit passendem Versatz für „Synchron“) ans Ende der Zeitleiste gelegt.
- Pure Logik in `src/loopstation/padLogic.ts` (quantisierte Wünsche, Positionen, Ereignisse, Performance → Platzierungen).

Geprüft: 132 Unit-Tests grün (neu: Pad-Liste/Modi/Altformat, quantisierter Start/Stopp, Zurücknehmen, alle stoppen,
„Von vorn“ vs. „Synchron“, eigene Schleifenlängen, Performance → Platzierungen). Im Browser: Klick startet sofort
(Transport beginnt), Taste 3 startet an der nächsten Grenze synchron, Ziffernblock 1 stoppt an der Grenze,
Performance landet mit richtigem Versatz in der Zeitleiste, Live-Loop (Oszillator als Mikrofon) mit Countdown,
neuem Pad und nahtlosem Weiterlaufen, Handygröße.
Beobachtung: Der künstliche Audioweg im Test hatte heute ≈ 84 ms statt gestern ≈ 10 ms Verzögerung – Pad-Loop und
Summen-Dialog lieferten dabei exakt gleiche Werte (also kein Pad-Fehler); im echten Einsatz gleicht „Messen“ das aus.
Im Handy-Artefakt ist das Mikrofon gesperrt, Live-Einsummen geht dort nicht (Hinweis erscheint).

## Etappe 6 – Effekte und Mixer ✅

Umgesetzt:
- Dritte Ansicht „Mixer“ (Taste X). Zwischen Zeitleiste und Mixer läuft die Wiedergabe weiter; beide spielen das Arrangement.
- Kanalzüge je Spur: Lautstärke-Fader (−60 … +6 dB, Doppelklick = 0 dB), Pegelanzeige, Panorama (Doppelklick = Mitte),
  Stumm/Solo, Anzahl aktiver Effekte. Master-Zug mit Fader, Pegel und festem Limiter (−1 dBFS) gegen Übersteuerung.
- Effektkette je Spur (Karten unter den Kanalzügen): hinzufügen, an/aus, Reihenfolge ↑↓, entfernen, Regler mit
  Klartext-Werten (Hz/kHz, ms/s, %), Doppelklick = Standardwert.
  Effekte: Hall (Raumgröße, Vorverzögerung, Anteil – synthetische Impulsantwort), Echo (Abstand im Takt 1/16 … 1/2 inkl.
  punktiert, folgt dem Tempo; Wiederholungen; Anteil), Filter (Tiefpass/Hochpass, Frequenz logarithmisch, Resonanz),
  Verzerrung (Stärke, Anteil).
- Erweiterbar: Beschreibung als Daten in `src/model/effects.ts` (Parameter, Bereiche, Standardwerte), Klang in
  `src/audio/effects/builders.ts`. Neuer Effekt = ein Eintrag in beiden; die Oberfläche baut die Regler selbst.
- Lautstärke-Automation je Spur: Fade-In/Fade-Out-Knöpfe im Mixer (1/2/4/8 Takte, um die Clips der Spur herum),
  „Kurve löschen“; in der Zeitleiste Schalter „Lautstärke“: Kurven sehen, Punkte setzen/ziehen/löschen (Doppel-/Rechtsklick).
  Wirkt bei Arrangement-Wiedergabe, im Clip-Editor nicht.
- Engine: Signalweg Instrument → Einschub → Effekte → Fade → Kanal → Master → Limiter; Effekte werden nur bei
  Aufbauänderung neu verkabelt, Parameter live übernommen.

Geprüft: 120 Unit-Tests grün (neu: Effekt-Beschreibungen, Begrenzung/Anzeige, Mixer-Grenzen, Effektkette,
Automation-Interpolation, Punkte, Fades, Speichern/Laden, Undo). Im Browser gemessen: Tiefpass 400 Hz senkt den
Höhenanteil von 8,3 % auf 1,2 %, Hall-Nachklang −44 dB statt −88 dB, Echo-Nachklang −26 dB (aus: Stille),
Fader −12 dB senkt genau um 12 dB, Fade-In steigt über 2 Takte linear von 0 auf 1. Kurven-Gesten, Mixer in Handygröße.
Nicht sichtbar geprüft: die Pegelbalken (bei verdecktem Fenster pausiert das Zeichnen; die Messwerte selbst kommen an).

Offen / Ideen:
- Send-Effekte (gemeinsamer Hall für mehrere Spuren) statt nur Einschübe.
- Automation weiterer Parameter (z. B. Filterfrequenz).

## Etappe 5 – Bearbeitungsansicht ✅

Umgesetzt:
- Ansichtsumschalter „Zeitleiste“ / „Clip“ (Tasten Z / E). Projekte mit Arrangement öffnen in der Zeitleiste.
  Play spielt in der Zeitleiste das Arrangement, im Clip-Editor wie bisher die Clips.
- Zeitleiste (Canvas, `src/ui/timeline/`): Spuren mit Kopf, Taktlineal, Mini-Noten bzw. Drum-Punkte in den Clips,
  sichtbare Nähte, wo sich ein Clip wiederholt, Abspielkopf, Zoom (Strg+Mausrad, Buttons, zwei Finger),
  Scrollen (Mausrad, mittlere Taste, zwei Finger).
- Lineal: Klick setzt die Startmarke, Ziehen setzt den Loop-Bereich (Taktraster). Schleife-Button schaltet ihn.
- Werkzeugleiste mit eigenen Werkzeugen:
  - Zeiger: Klick in eine Spur setzt den gewählten Clip, Ziehen verschiebt (auch auf andere Spur gleicher Art –
    dort entsteht eine Clip-Kopie), Strg+Ziehen kopiert, Ränder trimmen, Doppelklick öffnet im Editor,
    Rechtsklick entfernt, Umschalt-Klick erweitert die Auswahl.
  - Strecken: Ende ziehen = Noten proportional langsamer bzw. schneller (Tonhöhe bleibt), rastet standardmäßig
    auf ganze Takte („Strecken auf Takte“, Alt hebt auf); Geisterrahmen mit Faktor beim Ziehen.
    Wird der Clip noch woanders benutzt, bekommt die Platzierung eine eigene Kopie. Tonhöhenkurve wird mitskaliert.
  - Schneiden: Klick teilt, Ziehen entfernt einen Bereich (nicht-destruktiv).
  - Trimmen: Anfang/Ende kürzen ohne Tempoänderung; Verlängern über das Clip-Ende wiederholt ihn.
  - Radierer (für Touch): Klick oder Ziehen entfernt Clips.
- Raster der Zeitleiste: Takt, 1/4, 1/8, 1/16. Duplizieren (Strg+D), Entfernen (Entf), Strg+A, Escape.
- Clip-Leiste: Clips der gewählten Spur mit Nutzungszahl; wählen, im Editor öffnen (Doppelklick), neu, kopieren,
  umbenennen, löschen (mit Rückfrage, wenn platziert; der letzte Clip einer Spur bleibt).
- „Alle Spuren“ im Clip-Editor spielt je Spur den zuletzt gewählten Clip.
- Handy-Beispiel hat ein 8-Takt-Arrangement (Melodie zweimal, Bass und Beat durchgehend, Loop 8 Takte).

Geprüft: 110 Unit-Tests grün (neu: Fenster/Versatz/Wiederholung, Ereignisse in Song-Ticks, Swing, Schneiden,
Bereich entfernen, Trimmen, Strecken/Stauchen inkl. Ausschnitt, Unabhängig-Machen und Kurve, Spurwechsel,
Duplizieren, Clips verwalten, Loop-Übergänge, Startmarke, Metronom-Betonung, alles auch im Store mit Undo).
Im Browser: alle Werkzeuge per Zeiger-Ereignissen, Lineal, Doppelklick, Undo, Wiedergabe mit Loop, Handygröße.
Gefunden und behoben: structuredClone scheiterte an Immer-Entwürfen (Strecken/Spurwechsel ging im Browser nicht).

Nachtrag (Feedback): Schalter „Mitlaufen“ in der Transportleiste (Taste F) – an: Zeitleiste und Piano-Roll
scrollen beim Abspielen zum Abspielkopf, aus: die Ansicht bleibt stehen. Wird im Browser gemerkt (Standard: an).

Offen / Ideen:
- Auswahlrahmen in der Zeitleiste (bisher Umschalt-Klick, Strg+A).
- Spuren in der Zeitleiste umsortieren.

## Etappe 4 – Summen → Noten ✅

Umgesetzt:
- Aufnahme-Dialog (Button „Summen“, Taste R): Mithören „Nur Metronom“ oder „Metronom + Spuren“,
  Länge 1/2/4/8 Takte oder frei (bis Stopp, auf ganze Takte aufgerundet), Klang des Ergebnisses,
  Quantisierung (Raster + Stärke, Standard 50 %), optional in die Tonart einrasten, Kopfhörer-Hinweis.
  Leertaste startet/stoppt, Escape bricht ab.
- 1 Takt Vorzähler (große Zahl 4-3-2-1), während der Aufnahme Live-Anzeige von Ton und Pegel.
- Mikrofon ohne Echo-/Rausch-/Pegelautomatik, Rohdaten per AudioWorklet mit Sample-Zeitstempel
  (`src/pitch/recorder.ts`) → exakte Zuordnung zum Transport.
- Auswertung als reine Funktionen (`src/pitch/`): pitchy-Frames (10 ms), Pegel-Gate, Oktavsprung-Korrektur,
  Median-Filter, Segmentierung mit Hysterese, Pausen und erneutem Ansetzen, Mindestlänge 90 ms,
  Ausgleich des Analysefensters (Einsätze sonst ca. 13 ms zu früh), Latenzausgleich, Quantisierung,
  Tonart-Einrasten, Anschlagstärke aus der Lautstärke.
- Latenz: Schätzung aus AudioContext + Mikrofon, manuelle Korrektur in ms, „Messen“ spielt 8 Klicks über
  den Lautsprecher und misst die Verzögerung im Mikrofon (im Browser gespeichert, gilt pro Gerät).
- Ergebnis: neue Spur „Gesummt N“ mit eigenem Clip; Tonhöhenkurve wird gespeichert und halbtransparent
  hinter den Noten gezeichnet (Schalter „Kurve“ in der Piano-Roll).
- „Audiodatei analysieren…“: Sprachmemo/Datei auswerten (Start = Takt 1, aktuelles Tempo). Das ist der Weg
  in der Handy-Testversion, weil claude.ai dort kein Mikrofon erlaubt (Hinweis im Dialog).

Geprüft: 87 Unit-Tests grün (Erkennung mit künstlichem Summen inkl. Vibrato, Oktavfehler, Pausen,
Wiederanschlag, Latenz, Fensterausgleich, Überlappungen, Kalibrierung, Vorzähler-Versatz). Im Browser:
komplette Aufnahme mit einem Oszillator als „Mikrofon“ – Töne richtig, Einsätze ohne Quantisierung auf 1 Tick
genau (nach Messung), Vorzähler 4-3-2-1, Mithören der Spuren; WAV-Datei-Weg; Latenzmessung über den
Lautsprecher-Pfad (27 ms); gesperrtes Mikrofon zeigt verständliche Meldung; Dialog in Handygröße.
Nicht geprüft: echtes Summen mit echtem Mikrofon (Stimme mit Atem, Gleiten, Raumklang) – bitte selbst testen.

Offen / Ideen:
- Ergebnis landet immer auf einer neuen Spur; „als Clip in vorhandene Spur“ kommt mit der Bearbeitungsansicht (Etappe 5).
- Parameter der Erkennung (Empfindlichkeit, Mindestlänge) sind noch nicht im Dialog einstellbar.

## Etappe 3 – Drums ✅ (wartet auf Feedback)

Umgesetzt:
- 11 Drum-Stimmen (`src/model/drums.ts`, GM-Nummern): Kick, Snare, Clap, Hi-Hat zu/offen, 3 Toms,
  Crash, Ride, Percussion. Geschlossene Hi-Hat würgt die offene ab.
- 5 synthetische Kits als Datenbeschreibung (`src/audio/drums/kits.ts`, Bausteine in `pieces.ts`):
  808, 909, Akustisch, 8-Bit (BitCrusher), Lo-Fi (Verzerrung, BitCrusher, Tiefpass).
  Pegel je Stimme im Browser gemessen und angeglichen (alle höchstens ca. 9 dB unter dem Kick).
- Step-Sequencer für Drum-Clips (16 Schritte je 4/4-Takt, 12 bei 3/4 und 6/8): Klick an/aus,
  in der Zeile ziehen = mehrere setzen/löschen, senkrecht ziehen = Anschlag (als Balkenhöhe sichtbar),
  Umschalt+Klick = betont, Stimmenname = anhören, Abspielkopf, jede Geste ein benannter Undo-Schritt.
- Swing pro Clip (0–100 %, max. 60 Ticks auf jeder zweiten Sechzehntel), wirkt beim Abspielen.
- 7 Beat-Vorlagen: Four-on-the-Floor, Pop/Rock, Hip-Hop (mit Swing), Breakbeat, Trap, Reggaeton, Bossa Nova.
- Drum-Spuren über „+ Drums“, Kit-Auswahl im Seitenmenü (nur Kits bei Drum-Spuren).
- Drum-Clips sind normale Clips (Länge in Takten, eigene Schleifenlänge beim Abspielen).
- Handy-Beispiel hat jetzt auch einen Beat (Akustisch, Pop/Rock).

Geprüft: 66 Unit-Tests grün (neu: Schritte, Vorlagen, 3/4-Abschnitt, Swing, Drum-Spur, Kits),
Typprüfung, Build. Im Browser: alle Gesten per Zeiger-Ereignissen, Vorlage über das Auswahlfeld,
Swing-Zeitpunkt im Audio gemessen (448,4 ms statt 437,5 ms bei 240 BPM, wie berechnet),
Pegel aller Kits und Stimmen, Handygröße (ein Takt passt ohne Scrollen). Klangqualität nur gemessen, nicht gehört.

Offen / Ideen:
- Stimmen einzeln stumm schalten oder lauter/leiser je Zeile.
- Hi-Hat-Wirbel (32tel) sind im 16tel-Raster nicht möglich.

## Handy-Testversion (24.10.2026)

- Privates Artefakt: https://claude.ai/artifact/53vv7k8VNFWZhvrQceXzaE (Fähigkeit `downloads` zum Speichern).
  Neu bauen: `node node_modules/vite/bin/vite.js build --mode artifact && node scripts/build-artifact.mjs`
  → `artifact/humpad.html`, dann dieselbe Datei erneut veröffentlichen (URL bleibt).
- Startet mit Beispiel „Alle meine Entchen“ (Melodie + Bass), nur im Artefakt-Build.
- Mobil: unter 820 px Seitenleiste als Menü (☰), einzeilige wischbare Leisten, Symbol-Buttons,
  größere Zeilen bei Fingerbedienung, zwei Finger = verschieben/zoomen (angefangener Strich wird verworfen),
  Löschen-Button für die Auswahl, Audio-Freigabe beim ersten Tippen (iOS).
- Eigene Rückfrage-Dialoge statt confirm/alert (im Artefakt gesperrt). Speichern im Artefakt über
  `downloads`, Öffnen über die Dateiauswahl.
- Nicht auf echtem Handy geprüft: Pinch nur per simulierten Touch-Events, iOS-Stummschalter dämpft Web-Audio.

## Etappe 2 – Instrumente ✅ (wartet auf Feedback)

Umgesetzt:
- 13 synthetische Presets in drei Kategorien (`src/audio/instruments/presets.ts`):
  - 8-Bit: Puls 12,5 %, Puls 25 %, Rechteck 50 %, Dreieck (BitCrusher, NES-Bass), Rauschen
    (echtes 15-Bit-LFSR wie beim NES, über die Abspielgeschwindigkeit gestimmt).
  - Elektro: Einfacher Synth (bisheriger Test-Synth), Saw-Lead (Filterhüllkurve), FM-Keys, Sub-Bass (einstimmig mit Glide), Pad (Chorus).
  - Klassik: Klavier (FM mit abklingendem Modulationsindex), Streicher (Ensemble + Vibrato + Chorus), Flöte (Ton + Atemrauschen + Vibrato).
- Pegel angeglichen: alle Presets −20 … −27 dB RMS bei der Vorhör-Phrase (gemessen im Browser).
- Mehrere Spuren: Seitenleiste mit Spurliste (hinzufügen, wählen, Doppelklick = umbenennen,
  Stumm/Solo, löschen mit Rückfrage; die letzte Spur bleibt). Jede neue Spur bekommt einen leeren Clip.
- Klangfarben-Browser für die gewählte Spur: Reiter je Kategorie, Klick wählt und spielt an, ▶ hört nur vor.
  Vorhören nutzt eine eigene Stimme und verändert keine Spur. Klangwechsel ist rückgängig machbar.
- Transport „Alle Spuren“: an = Hauptclip jeder Spur spielt mit, jeder wiederholt sich nach eigener
  Länge; aus = nur die gewählte Spur. Ohne Schleife endet die Wiedergabe mit dem längsten Clip.

Geprüft: 50 Unit-Tests grün (neu: Spur-Operationen inkl. Undo, mehrere Clips mit eigener
Schleifenlänge, Preset-Liste), Typprüfung und Build ohne Fehler. Im Browser: alle 13 Presets
erzeugt und angespielt ohne Fehler, Pegel gemessen, Zusammenspiel zweier Spuren per Zähler geprüft,
Preset-Wahl per Klick + Undo, Vorhören ohne Auswahl.

Offen / Ideen:
- Noten der anderen Spuren als blasse „Geisternoten“ in der Piano-Roll (würde beim Begleiten helfen).
- Preset-Parameter (z. B. Helligkeit, Ausklang) sind im Modell vorgesehen (`instrument.params`), aber noch nicht bedienbar.

## Etappe 1 – Grundgerüst und Piano-Roll ✅

Umgesetzt:
- Vite 8 + React 19 + TypeScript 7 + Tone 15, Vitest 5. Datenmodell, Schema-Prüfung beim Laden.
- Undo/Redo über Immer-Patches; Ziehgesten als ein Schritt, Regler/Tasten-Wiederholungen
  zusammengefasst; Beschriftung „Rückgängig: …“ im Tooltip und in der Statuszeile.
- Transport: Play/Stop (Leertaste), Schleife (L), Metronom (M, betonte Eins), Tempo 40–240,
  Taktarten 2/4 … 12/8 (Clips behalten ihre Taktanzahl), Positionsanzeige.
- Look-ahead-Scheduler: Änderungen während der Wiedergabe wirken sofort (im Browser geprüft).
- Piano-Roll (Canvas): Zeichnen (Klick, Ziehen = Länge, übernimmt letzte Länge), Verschieben,
  Länge am rechten Rand, Rechtsklick/Rechtsziehen löscht, Auswahlrahmen (Auswahl-Werkzeug oder
  Strg+Ziehen), Umschalt-Klick, Strg+Ziehen kopiert, Strg+A/C/X/V/D, Pfeiltasten (Umschalt = Oktave/Takt),
  Zoom (Strg+Mausrad, Strg+Umschalt+Mausrad vertikal, ±-Buttons), Scrollen, mittlere Taste schiebt,
  Klaviatur zum Vorhören (auch Gleiten), Vorhören beim Zeichnen/Transponieren, Abspielkopf folgt.
- Raster 1/4, 1/8, 1/16, 1/8T, 1/16T; Einrasten an/aus (Alt kehrt um).
  Quantisieren (Q) mit Stärke 0–100 %, optional mit Notenenden.
- Tonart + Tonleiter (9 Leitern), Hervorhebung ein-/ausblendbar.
- Projekt als JSON speichern/öffnen (Strg+S, Strg+Umschalt+S, Strg+O), Warnung bei ungespeicherten Änderungen.
- Tonhöhenkurve wird schon gezeichnet, falls ein Clip eine hat (Etappe 4 füllt sie).

Geprüft: 40 Unit-Tests grün, Typprüfung und Build ohne Fehler, Browser-Check aller Gesten außer
Strg+Ziehen (das Testwerkzeug reicht Modifikatortasten beim Ziehen nicht durch; Logik gleich wie
Auswahl-Werkzeug) und außer den Datei-Dialogen (Rundreise per Unit-Test abgedeckt). Hörprobe
nicht automatisch möglich – Auslösung der Noten/Klicks per Zähler geprüft.

Offen / bekannt:
- `npm run …` nutzt das System-Node 18 → scheitert. Abhilfe: Node-Update oder fnm-Node direkt (siehe CLAUDE.md).
- Notennamen immer mit ♯ (auch in b-Tonarten).
- Anschlagstärke ist im Modell, aber in Etappe 1 noch nicht editierbar (kommt mit Step-Sequencer/Velocity-Leiste).

## itch.io-Veröffentlichung vorbereitet (2026-12-20)

- Seite, Beschreibung, Theme und erster Devlog in `itch/` (PAGE.md, DEVLOG.md, Bilder aus `itch/art/compose.html`).
- Browser-Build für itch.io: `node scripts/build-itch.mjs` (Vite-Modus `itch`, relative Pfade, ZIP nach `itch-build/`).
- `.github/workflows/itch.yml`: bei Tag `v*` oder per Knopfdruck Browser-Version + Installer per butler auf itch.io.
- Ablauf und Regeln in `docs/MAINTAINER.md`, Abschnitt „itch.io“.
