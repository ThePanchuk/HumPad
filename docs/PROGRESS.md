# Fortschritt

## Entscheidungen (24.10.2026)

- Name/Ordner: **Summwerk** (`Documents\AIgames\Summwerk`), Git nur lokal.
- Pads: zwei Buttons pro Pad wählen den Startmodus („Von vorn“ / „Synchron“), Klick aufs Pad
  bzw. Zahlentaste startet/stoppt in diesem Modus.
- Pad-Ansicht: Arrangement schweigt, Takt und Tempo laufen weiter.
- MP3: LGPL-Encoder (`@breezystack/lamejs`) ist ok, wird erst beim Export nachgeladen.

## Etappe 1 – Grundgerüst und Piano-Roll ✅ (wartet auf Feedback)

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
