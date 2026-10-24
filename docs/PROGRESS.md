# Fortschritt

## Entscheidungen (24.10.2026)

- Name/Ordner: **HumPad** (`Documents\AIgames\HumPad`), Git nur lokal. Bis 24.10.2026 hieß das Projekt „Summwerk“
  (alte Projektdateien `*.summwerk.json` lassen sich weiter öffnen).
- Pads: zwei Buttons pro Pad wählen den Startmodus („Von vorn“ / „Synchron“), Klick aufs Pad
  bzw. Zahlentaste startet/stoppt in diesem Modus.
- Pad-Ansicht: Arrangement schweigt, Takt und Tempo laufen weiter.
- MP3: LGPL-Encoder (`@breezystack/lamejs`) ist ok, wird erst beim Export nachgeladen.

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
