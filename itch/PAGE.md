# itch.io-Seite: HumPad

Alle Werte für „Create new project“ / „Edit project“ auf itch.io. Aufbau wie bei
[ZombieDoc](https://thepanchuk.itch.io/zombiedoc) und [Kugelblitz](https://thepanchuk.itch.io/kugelblitz), dazu
Downloads für Windows und macOS. Texte für Nutzer auf Englisch.

## Grunddaten

| Feld | Wert |
|---|---|
| Title | `HumPad` |
| Project URL | `https://thepanchuk.itch.io/humpad` |
| Short description or tagline | `Hum a melody, get a song. A free, open-source music studio.` |
| Classification | Tools |
| Kind of project | HTML (spielbar im Browser), Downloads kommen zusätzlich als eigene Uploads dazu |
| Release status | Released |
| Pricing | No payments |
| Uploads | `html5`: `itch-build/humpad-html.zip` (aus `node scripts/build-itch.mjs`), Haken „This file will be played in the browser“. `windows` + `mac`: Installer von thepanchuk.com, per butler über `.github/workflows/itch.yml` (siehe unten) |
| Tags (max. 10) | `music`, `music-maker`, `daw`, `piano-roll`, `sequencer`, `synthesizer`, `chiptune`, `loops`, `open-source`, `audio` |
| AI generation disclosure | Yes. Bereiche: Code, Graphics, Sounds, Text (wie bei ZombieDoc/Kugelblitz). Begleitsatz: `Claude has served as a dedicated and reliable employee, whose close collaboration was instrumental in the development of the tool.` |
| Community | Comments |
| Visibility & access | zuerst **Draft**; öffentlich erst nach Freigabe durch den Nutzer |

## Embed options (HTML5)

| Option | Wert |
|---|---|
| Embed in page | Manually set size: **1280 × 800** (wie ZombieDoc/Kugelblitz) |
| Mobile friendly | aus (HumPad ist für Chrome/Edge am Computer gebaut) |
| Automatically start on page load | aus (Klick startet; nötig, damit der Browser Ton erlaubt) |
| Fullscreen button | an |
| Enable scrollbars | aus |
| SharedArrayBuffer support | aus |

Mikrofon: itch.io erlaubt es im Spielrahmen (`allow="… microphone …"`), Summen funktioniert also auch dort.

## Uploads (Downloads)

| Kanal | Datei | Plattform-Haken |
|---|---|---|
| `html5` | Browser-Version | „This file will be played in the browser“ |
| `windows` | `HumPad-Setup-<version>.exe` | Windows (setzt butler aus dem Kanalnamen) |
| `mac` | `HumPad-<version>-universal.dmg` | macOS |

Der Mac-Build ist nur notsigniert: beim ersten Start Rechtsklick → Öffnen (steht in der Beschreibung).

## Details (More information)

| Feld | Wert |
|---|---|
| Platforms | HTML5, Windows, macOS (ergibt sich aus den Uploads) |
| Languages | English |
| Inputs | Keyboard, Mouse, Microphone (falls angeboten) |
| Links (falls angeboten) | Source code: https://github.com/ThePanchuk/HumPad |

## Bilder

| Feld | Datei |
|---|---|
| Cover image (630 × 500) | `itch/images/cover-630x500.png` |
| Screenshots (in dieser Reihenfolge) | `itch/screenshots/1-piano-roll.png` … `5-loop-pads.png` |
| Gameplay video or trailer | keins |
| Theme → Banner (Header) | `itch/images/logo-banner.png` (transparentes PNG, mittig) |
| Theme → Background | `itch/images/page-background.jpg` (2560 × 1440; Repeat: None, Align: Center, Fixed) |
| Theme → Embed BG | `itch/images/embed-bg.png` (1280 × 800) |
| Devlog-Bild oben | `itch/images/devlog-header.png` |

Bilder neu erzeugen: `itch/art/compose.html?img=banner|cover|embed|background|devlog` headless in genau der
Größe aus dem Kommentar oben in der Datei aufnehmen (Banner mit transparentem Hintergrund), Hintergrund danach als
JPG speichern. Screenshots 1–3 und 5 sind die Portfolio-Bilder, 4 (Mixer) stammt aus dem Artefakt-Build.

## Theme (Edit theme)

| Einstellung | Wert |
|---|---|
| Layout | Screenshots in der rechten Spalte (wie ZombieDoc/Kugelblitz) |
| Background | `#101216` |
| Background 2 (Panel) | `#181b21` |
| Text | `#e6e9ef` |
| Link | `#f5a524` |
| Button | `#f5a524`, Button-Text `#14161b` |
| Border | `#2a2f39` |
| Font | Lato (Standard), Überschriften fett |

## Description (Editor, Modus HTML)

```html
<p><strong>Hum a melody. Get a song.</strong></p>
<p>HumPad is a small, free music studio. Hum into your microphone and your melody turns into notes. Then add drums, bass and chords, mix it, play it live on loop pads and export a finished track. No sign-up, no cloud: everything runs on your computer.</p>
<h4>What's inside</h4>
<ul>
<li><strong>Hum to notes:</strong> pitch detection that learns how you hum, a review screen with sliders before anything lands in your track, and a key suggestion.</li>
<li><strong>Piano roll</strong> with scales, quantize and snapping, and a <strong>drum step sequencer</strong> with ready-made patterns.</li>
<li><strong>Instruments</strong> in three flavours: 8-Bit (pulse, triangle, noise), Electronic and Classical, plus drum kits from 808 to lo-fi.</li>
<li><strong>Mixer</strong> with reverb, echo, filter and distortion per track, fades and volume curves.</li>
<li><strong>Loop station:</strong> launch clips on pads, record a performance, hum a loop on the fly.</li>
<li><strong>Timeline</strong> to arrange your clips into a song: cut, trim, stretch, song sections.</li>
<li><strong>Export</strong> to WAV, MP3 and MIDI. Projects save as small JSON files, with automatic backups.</li>
</ul>
<h4>Browser or download</h4>
<ul>
<li><strong>Use it right here in the browser.</strong> Best in Chrome or Edge on a desktop computer. Allow the microphone if you want to hum.</li>
<li><strong>Desktop app for Windows and macOS</strong> (downloads below). Same app, but without browser throttling and with higher priority, so it stays smooth with many tracks.</li>
<li>macOS: the app isn't notarized yet. On first start, right-click HumPad and choose <em>Open</em>.</li>
</ul>
<h4>Open source, and made to work with Claude</h4>
<p>HumPad is open source (GPL-3.0). The full code is on GitHub: <a href="https://github.com/ThePanchuk/HumPad">github.com/ThePanchuk/HumPad</a></p>
<p>The repository comes with a guide for <a href="https://claude.ai">Claude</a> (<code>CLAUDE.md</code>), so you can drive HumPad from Claude without reading any code: download or clone the repo, open the folder in Claude Code or the Claude desktop app and tell it what you want, for example <em>“Set up HumPad and start it”</em>, <em>“Add a new synth preset”</em> or <em>“Build the Windows installer”</em>. Projects are plain JSON, so Claude can even write songs for you: the whole 8-bit soundtrack of my pinball game <a href="https://thepanchuk.itch.io/kugelblitz">Kugelblitz</a> was made that way.</p>
<h4>Keyboard</h4>
<table><thead><tr><th></th><th>Key</th></tr></thead><tbody>
<tr><td>Play / stop</td><td>Space</td></tr>
<tr><td>Hum a melody</td><td>R</td></tr>
<tr><td>Timeline / Clip / Mixer / Pads</td><td>Z / E / X / P</td></tr>
<tr><td>Loop / Metronome / Follow</td><td>L / M / F</td></tr>
<tr><td>Undo / redo</td><td>Ctrl+Z / Ctrl+Y</td></tr>
<tr><td>Save / open</td><td>Ctrl+S / Ctrl+O</td></tr>
</tbody></table>
<h4>Saving</h4>
<p>In the browser your work is kept automatically (the last 10 backups). Use <em>Save</em> to download a project file you can open again anywhere, in the browser or in the desktop app.</p>
<h4>Credits</h4>
<p>© 2026 ThePanchuk. Licensed under GPL-3.0.<br>
Built with React, Tone.js and pitchy. MP3 export with LAME (LGPL).</p>
```

Tastenbelegung geprüft gegen `src/ui/keyboard.ts` (2026-12-20).

## Veröffentlichung (Ablauf)

1. Projekt als Draft anlegen (Felder oben), `itch-build/humpad-html.zip` als HTML hochladen, Embed-Optionen setzen.
2. Theme und Bilder eintragen.
3. Installer: Secret `BUTLER_API_KEY` im Repo setzen (itch.io → Settings → API keys), dann
   `git tag v0.2.0 && git push origin v0.2.0` oder `GITHUB_TOKEN= gh workflow run itch.yml -R ThePanchuk/HumPad --ref main`.
   Der Workflow schiebt Browser-Version (`html5`) und beide Installer (`windows`, `mac`).
   Danach im Edit-Fenster den hochgeladenen ZIP von Hand löschen, falls butler einen eigenen html5-Upload angelegt
   hat, und beim butler-Upload „This file will be played in the browser“ anhaken.
4. Seite prüfen (Browser-Version starten, Downloads sichtbar), dann öffentlich schalten.
5. Devlog aus `itch/DEVLOG.md` posten.
