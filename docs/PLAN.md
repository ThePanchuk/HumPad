# HumPad – Architektur- und Umsetzungsplan

Stand: 2026-10-24 · Ziel: Chrome/Edge (Desktop) · nur Eigengebrauch

## 1. Bibliotheken (geprüft am 24.10.2026 per `npm view`)

| Paket | Version | Lizenz | Zweck / Anmerkung |
|---|---|---|---|
| vite | 8.3.5 | MIT | Build/Dev-Server (braucht Node ≥ 20.19 – vorhanden: 20.20.2) |
| react / react-dom | 19.3.1 | MIT | UI |
| @vitejs/plugin-react | 6.1.2 | MIT | passt zu Vite 8 |
| typescript | 7.0.2 | Apache-2.0 | neuer nativer Compiler; Fallback auf 5.9, falls Tooling hakt |
| tone | 15.1.22 | MIT | Audio-Engine, Transport, Synths, Effekte, Offline-Rendering |
| pitchy | 4.1.0 | MIT | Tonhöhenerkennung (McLeod-Methode), liefert Tonhöhe + Klarheit; Abhängigkeit fft.js 4.0.4 (MIT) |
| @tonejs/midi | 2.0.28 | MIT | MIDI-Export (und Lesen für Tests); Abhängigkeiten midi-file 1.2.4 (MIT), array-flatten 3.0.0 (MIT) |
| zustand | 5.0.16 | MIT | Store |
| immer | 11.2.9 | MIT | unveränderliche Updates + Patches für Undo/Redo |
| idb | – | – | nicht nötig: Autosave nutzt IndexedDB direkt (kleiner eigener Wrapper) |
| vitest | 5.0.5 | MIT | Unit-Tests |
| **@breezystack/lamejs** | 1.2.7 | **LGPL-3.0** | MP3-Encoder (Fork von lamejs 1.2.1 mit funktionierenden ES-Modulen) |

**Lizenzhinweis MP3:** Alle MP3-Encoder in JS/WASM beruhen auf LAME und stehen unter LGPL
(auch `wasm-media-encoders`, dessen Wrapper MIT ist, enthält LAME). Für Eigengebrauch
unproblematisch; LGPL verlangt erst bei Weitergabe, dass die Bibliothek austauschbar bleibt.
Der Encoder wird als eigenes Modul per `import()` nur beim MP3-Export geladen.
Alle anderen Pakete: MIT/ISC/Apache – keine Auflagen für Eigengebrauch.
**Keine Samples:** Sämtliche Klänge (Instrumente, Drums, Metronom, Hall-Impulsantwort) werden
zur Laufzeit synthetisch erzeugt.

## 2. Architektur – drei Schichten

```
 ┌──────────── UI (React) ─────────────┐
 │ Piano-Roll · Step-Seq · Zeitleiste  │  liest Store, schickt Befehle
 │ Mixer · Pads · Aufnahme-Dialog      │
 └───────────────┬─────────────────────┘
                 │ commands (undo-fähig)          ui-Store (Auswahl, Zoom,
 ┌───────────────▼─────────────────────┐          Ansicht – nicht im Undo)
 │ Datenmodell (reines TypeScript)      │
 │ Projekt · Spuren · Clips · Arrangem. │ ← einzige Quelle der Wahrheit
 │ + reine Operationen (quantize, …)    │
 └───────────────┬─────────────────────┘
                 │ subscribe (nur lesen)
 ┌───────────────▼─────────────────────┐
 │ Audio-Engine (Tone.js)               │
 │ Graph-Abgleich · Look-ahead-Scheduler│
 │ Instrumente · Drums · Effekte · Master│
 └──────────────────────────────────────┘
```

- **Modell** kennt weder React noch Tone. Alle Operationen sind reine Funktionen
  (`(project, args) => project`) – dadurch direkt unit-testbar.
- **Store**: Zustand + Immer. Jede Änderung läuft über `dispatch(label, recipe)`;
  Immer liefert Patches + Inverse-Patches → History-Eintrag. Ziehgesten werden zu
  **Transaktionen** gebündelt (Pointer-Down öffnet, Pointer-Up schließt → ein Undo-Schritt).
  Auswahl, Zoom, Scroll, aktive Ansicht liegen in einem separaten UI-Store ohne Undo.
- **Audio-Engine** abonniert den Store und gleicht ab: pro Spur ein Kanal
  (Instrument → Effektkette → Lautstärke/Pan/Mute/Solo → Master → Limiter → Ausgang).
  Parameteränderungen werden live übernommen, Strukturänderungen bauen nur den
  betroffenen Teil neu.
- **Scheduler (Kernidee):** Statt Tone.Part-Objekte bei jeder Änderung neu zu bauen, läuft
  ein Look-ahead-Scheduler über `Tone.Transport.scheduleRepeat` (alle 1/16). Er fragt eine
  **reine Funktion** `collectEvents(project, playState, fromTick, toTick)` nach den Ereignissen
  im nächsten Fenster und plant sie sample-genau. Vorteile: Bearbeiten während der Wiedergabe
  wirkt sofort; Arrangement, Loopstation, Metronom, WAV-Export (Offline) und MIDI-Export
  benutzen dieselbe Ereignislogik; Pad-Starts sind an die Audio-Zeit gebunden, nicht an UI-Events.
- Die Engine wird von Anfang an als `createEngineGraph(context, project)` gebaut, damit sie
  auch im `Tone.Offline`-Kontext (WAV-Export) läuft.

## 3. Datenmodell

Zeit wird überall in **Ticks** (ganzzahlig, PPQ = 480; 1/16 = 120 Ticks, Triolen möglich)
gespeichert. Tone.Transport läuft mit derselben PPQ, Umrechnung über `"123i"`-Notation.

```ts
interface Project {
  version: 1;               // Schema-Version + Migrationen beim Laden
  name: string;
  bpm: number;              // 40–240
  timeSig: [number, number];// z. B. [4,4], [3,4], [6,8]
  key: { root: 0..11; scale: ScaleId } | null; // null = keine Tonart-Anzeige
  tracks: Track[];          // Reihenfolge = Anzeige
  clips: Record<ClipId, Clip>;
  arrangement: Placement[];
  pads: (ClipId | null)[];  // Pad-Belegung, 10 pro Bank
  loop: { enabled: boolean; start: Tick; end: Tick };
  master: { volumeDb: number };
}

interface Track {
  id; name; color;
  kind: 'instrument' | 'drums';
  instrument: { presetId: string; params?: Partial<…> }; // bei drums: { kitId }
  effects: EffectInstance[];     // { id, type, enabled, params } – Reihenfolge = Kette
  volumeDb; pan;                 // pan -1..1
  mute; solo;
  automation: { volume: { tick: Tick; gain: number }[] }; // Fades (Etappe 6)
}

interface Clip {
  id; name; color;
  trackId: TrackId;              // Heimat-Spur → bestimmt Klang (auch auf dem Pad)
  kind: 'notes' | 'drums';
  length: Tick;                  // immer ganze Takte
  notes: Note[];                 // auch Drums: pitch = Drum-Stimme (GM-Nummern)
  swing?: number;                // 0..1, nur Drums, wirkt beim Abspielen
  pitchCurve?: { tick: number; midi: number | null; clarity: number }[]; // aus Summen
}

interface Note { id; pitch: number /*MIDI*/; start: Tick /*relativ zum Clip*/; duration: Tick; velocity: number /*0..1*/ }

interface Placement {            // Arrangement
  id; clipId; start: Tick;       // absolute Position (Spur = clip.trackId)
  offset: Tick;                  // Einstiegspunkt im Clip (für Trimmen/Schneiden/Synchron-Start)
  length: Tick;                  // darf > clip.length sein → Clip wiederholt sich
}
```

Entscheidungen dazu:
- **Drums sind normale Clips mit Noten.** Der Step-Sequencer ist nur eine Ansicht auf
  Noten im 1/16-Raster (Anschlagstärke = velocity). Dadurch funktionieren Strecken,
  Schneiden, Pads und MIDI-Export (Kanal 10, GM-Nummern) ohne Sonderfälle.
- **Clips gehören zu einer Spur** (wie in Ableton). So weiß jedes Pad, mit welchem Klang
  es spielt. Clip auf andere Spur ziehen = Kopie dort anlegen.
- **Schneiden und Trimmen sind nicht-destruktiv** (verändern nur `offset`/`length` der
  Platzierung), **Strecken/Stauchen verändern den Clip** (Noten skaliert). Wird ein Clip an
  mehreren Stellen benutzt, wird er dabei automatisch zur eigenen Kopie („unique machen“).
- Die **Tonhöhenkurve** gehört zum Clip und wird beim Strecken mit skaliert.

## 4. Ordnerstruktur

```
<Projekt>/
  CLAUDE.md                Architektur, Datenmodell, Konventionen (wird gepflegt)
  docs/PLAN.md             dieser Plan
  docs/PROGRESS.md         Etappen-Log, offene Punkte
  .claude/launch.json      Dev-Server (Port 3050)
  index.html · package.json · vite.config.ts · tsconfig.json
  src/
    main.tsx · App.tsx · testHarness.ts (?test → window.__hp)
    model/        types.ts · time.ts · ids.ts · factory.ts · scales.ts · schema.ts
      ops/        notes.ts · quantize.ts · clipTools.ts · arrangement.ts
    state/        projectStore.ts · history.ts · uiStore.ts
    audio/        engine.ts · scheduler.ts · events.ts · metronome.ts · master.ts
      instruments/ registry.ts · presets/{chip,electro,classic}.ts
      drums/       voices.ts · kits.ts · patterns.ts
      effects/     registry.ts · reverb.ts · delay.ts · filter.ts · …
    pitch/        recorder.ts · capture.worklet.ts · analyze.ts · segment.ts · latency.ts
    loopstation/  padLogic.ts · performanceLog.ts
    export/       render.ts · wav.ts · mp3.ts · midi.ts
    persistence/  fileio.ts · autosave.ts
    ui/
      common/     Button, Slider, Knob, NumberField, Modal …
      transport/  pianoroll/  stepseq/  timeline/  mixer/  pads/  record/
  tests/          *.test.ts (spiegelt src/)
```

## 5. Etappen – Umsetzung im Detail

### Etappe 1 – Grundgerüst und Piano-Roll
- Projekt-Setup (Vite, React, TS, Vitest, ESLint-frei, Prettier optional), CLAUDE.md, PROGRESS.md, git.
- Modell + Fabrik (leeres Projekt mit einer Synth-Spur und einem 4-Takt-Clip), Schema-Check beim Laden.
- Store mit Undo/Redo (Strg+Z / Strg+Y / Strg+Umschalt+Z), Transaktionen für Ziehgesten.
- Transport: Play/Stop, Loop (über Clip-Länge), Tempo, Taktart, Metronom (synthetischer Klick, Betonung auf 1).
  Engine startet erst nach erstem Klick (Browser-Autoplay-Regel).
- Piano-Roll (Canvas): Tastatur links (Klick = Vorhören), Raster, Noten zeichnen (Klick/Ziehen),
  verschieben, Länge am rechten Rand ziehen, löschen (Rechtsklick / Entf), Mehrfachauswahl
  (Rahmen ziehen, Umschalt-Klick, Strg+A), Kopieren/Einfügen/Duplizieren, Pfeiltasten, Zoom
  (Strg+Mausrad horizontal, Umschalt+Mausrad vertikal + Buttons), Abspielkopf.
- Raster 1/4, 1/8, 1/16 (+ Triolen) – Einrasten beim Zeichnen (Alt = frei).
  Befehl **Quantisieren** mit Stärke-Regler 0–100 % (Start, optional auch Länge).
- Tonart/Tonleiter-Auswahl; Zeilen außerhalb der Tonleiter abgedunkelt, Grundton markiert.
- Ein Test-Synth, Projekt als JSON speichern/laden (File System Access API, Fallback Download).
- Tests: Quantisierung (inkl. Stärke), Notenoperationen, Undo/Redo, Schema/Laden, Tick-Umrechnung.

### Etappe 2 – Instrumente
- Preset-Registry (`id, name, kategorie, create(context) → Voice`), alles mit Tone-Bausteinen:
  - 8-Bit: Pulse 12,5/25/50 %, Triangle, Noise (bandpass-gefiltert, tonhöhenfolgend)
  - Elektro: Saw-Lead (detunt + Filter), FM-Glocke/E-Piano, Sub-Bass (mono, Glide), Pad (langsamer Attack, Chorus)
  - Klassik-artig: synth. Piano (FM + abklingender Filter), Streicher (Saw-Ensemble, Vibrato), Flöte (Sinus + Atemrauschen + Vibrato)
- Preset-Browser pro Spur mit Kategorien, Klick = Vorhören (kurze Phrase), mehrere Spuren anlegbar.

### Etappe 3 – Drums
- Synthetische Stimmen (Kick, Snare, Clap, Closed/Open Hat mit Choke, 3 Toms, Crash, Ride, Perc).
- 5 Kits als Parametersätze: 808, 909, Akustisch-ähnlich, 8-Bit-Noise, Lo-Fi (BitCrusher + Tiefpass + Sättigung).
- Step-Sequencer: Zeilen = Stimmen, 16 Schritte pro Takt, Anschlagstärke pro Schritt (Ziehen nach oben/unten),
  Swing pro Clip, Länge in Takten, Vorlagen (Four-on-the-Floor, Hip-Hop, Breakbeat, Trap, Rock, Bossa).

### Etappe 4 – Summen → Noten
- Aufnahme-Dialog: Mithören „nur Metronom“ / „Metronom + Spuren“, Ziel-Spur, Kopfhörer-Hinweis, 1 Takt Vorzähler.
- Mikrofon mit `echoCancellation/noiseSuppression/autoGainControl = false`; Rohdaten per AudioWorklet
  mit exakten Sample-Zeitstempeln → Zuordnung zum Transport über `Transport.getTicksAtTime`.
- Live-Anzeige der aktuellen Tonhöhe während der Aufnahme.
- Auswertung nach Stopp (reine Funktionen, mit synthetischen Signalen testbar):
  Frames à 2048 Samples, 10 ms Hop → pitchy → Klarheits-Schwelle + Pegel-Gate → Median-Filter
  → Oktavsprung-Korrektur → Segmentierung (Hysterese, Mindestnotenlänge, Legato-Trennung)
  → Ticks (Latenzausgleich: `baseLatency + outputLatency` + manueller Offset + optionale
  Klick-Kalibrierung) → Quantisierung mit Stärke → optional Einrasten in die Tonart.
- Ergebnis: neuer Clip + gespeicherte Tonhöhenkurve, in der Piano-Roll halbtransparent ein-/ausblendbar.

### Etappe 5 – Bearbeitungsansicht (Playlist)
- Zeitleiste (Canvas) mit Spurköpfen, Taktlineal, Loop-Bereich; Clip-Palette zum Hineinziehen.
- Drag & Drop: platzieren, verschieben, Strg+Ziehen kopiert, Doppelklick öffnet Piano-Roll/Step-Seq.
- Werkzeugleiste: Zeiger · **Strecken/Stauchen** (rechte Kante ziehen, rastet auf ganze Takte, abschaltbar)
  · **Schneiden** (Klick teilt, Ziehen entfernt Bereich) · **Trimmen** (Anfang/Ende) · Löschen.
- Tests: Strecken/Stauchen (Positionen und Längen skaliert, Tonhöhe gleich), Schneiden, Trimmen, Wiederholen.

### Etappe 6 – Effekte und Mixer
- Effekt-Registry mit Parameterbeschreibung (min/max/Einheit/Standard) → UI generiert Regler automatisch;
  neuer Effekt = eine Datei + Registry-Eintrag. Start: Hall, Echo/Delay (tempo-synchron), Tief-/Hochpass.
- Fade-In/Fade-Out als Lautstärke-Automation pro Spur (Griffe in der Zeitleiste).
- Mixer: Fader, Pan, Mute/Solo, Pegelanzeige; Master mit Limiter (−1 dBFS) und Pegelanzeige.

### Etappe 7 – Loopstation
- Umschalter Bearbeitung ↔ Pads; gleiche Clips, gleiches Tempo, durchlaufender globaler Takt.
  In der Pad-Ansicht spielt nur, was auf den Pads aktiv ist (das Arrangement schweigt).
- Pads unabhängig, beliebig viele aktiv; jede Schleife wiederholt sich nach eigener Länge.
- Start/Stopp quantisiert auf den nächsten Taktanfang – Anfrage wird im Scheduler (Audio-Zeit) ausgeführt;
  wartende Pads blinken.
- Startmodus „Von vorn“ / „Synchron“ (Position = globaler Takt mod Clip-Länge): zwei Buttons pro Pad
  wählen den Modus, Klick aufs Pad bzw. Zahlentaste startet/stoppt in diesem Modus.
- Tasten 1–9, 0 (Ziffernreihe + Numpad), Bänke à 10 Pads (Bild↑/↓ bzw. Buttons), ignoriert in Textfeldern.
- Live einsummen: Länge 1/2/4/8 Takte oder frei (auf ganze Takte aufgerundet), Start am nächsten Takt,
  Ergebnis auf freiem Pad, Mithör-Option wie Etappe 4.
- Performance aufnehmen: Pad-Ereignisse mit Tick-Zeit protokollieren → Platzierungen
  (Länge = aktive Dauer, offset je nach Startmodus) im Arrangement.
- Tests: Schleifenlängen, quantisierter Start in beiden Modi, Umwandlung Performance → Arrangement.

### Etappe 8 – Export und Speichern
- WAV: `Tone.Offline` mit derselben Engine + Scheduler, 16/24-bit PCM, Fortschrittsanzeige.
- MP3: gerenderter Puffer → LAME-Encoder im Web Worker (128–320 kbit/s).
- MIDI: eine Spur pro Instrument, Drums auf Kanal 10 mit GM-Nummern, Tempo/Taktart/Tonart-Meta.
- Autosave in IndexedDB (gedrosselt, letzte 10 Stände), Wiederherstellen beim Start.
- Tests: WAV-Header + Samples, MIDI-Rundreise (schreiben → mit @tonejs/midi lesen → vergleichen).

## 6. Qualität und Arbeitsweise
- Pro Etappe: `npm run build`, `npm test`, manueller Check im eingebauten Browser
  (Test-Harness `?test` → `window.__hp` für gezielte Zustände), Fehler beheben, PROGRESS.md, lokaler Commit,
  dann auf Feedback warten.
- Konventionen (kommen in CLAUDE.md): UI-Texte Deutsch, Code/Bezeichner Englisch; Modell bleibt frei von
  React/Tone; jede Mutation über `dispatch`; Ticks als Zeiteinheit; reine Funktionen bekommen Tests.

## 7. Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Latenz (v. a. Bluetooth-Kopfhörer) verschiebt eingesummte Noten | Latenz aus AudioContext + manueller Offset + Klick-Kalibrierung; kabelgebundene Kopfhörer empfehlen |
| Summen ist unsauber (Atem, Vibrato, Gleiten, Oktavfehler) | Klarheits-Schwelle, Median-Filter, Oktavkorrektur, Hysterese; Tonhöhenkurve sichtbar → Fehler schnell korrigierbar; Parameter justierbar |
| Timing-Jitter bei UI-Last | Alles über Look-ahead-Scheduler und Audio-Zeit; Canvas statt vieler DOM-Elemente |
| CPU-Last (viele PolySynths, Hall pro Spur) | Stimmenbegrenzung, Hall-Impulsantwort einmal erzeugen, Engine baut nur Geändertes neu |
| Offline-Rendering weicht von Live ab | Engine kontextunabhängig bauen; WAV-Test vergleicht Pegel/Länge |
| MP3-Encoder: LGPL, ES-Modul-Probleme beim Original | ESM-Fork, lazy geladen im Worker |
| TypeScript 7 noch jung | Bei Tooling-Problemen auf 5.9 zurück |
| Tastaturkürzel kollidieren mit Eingabefeldern | zentrale Tastatur-Verwaltung mit Fokus-Prüfung |
| Mikrofon nur in sicherem Kontext | localhost ist sicher; für Handy/LAN wäre HTTPS nötig (nicht geplant) |
