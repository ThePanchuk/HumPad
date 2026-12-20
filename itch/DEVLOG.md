# Erster Devlog-Eintrag

Aufbau wie die Launch-Posts von ZombieDoc und Kugelblitz
(https://thepanchuk.itch.io/kugelblitz/devlog/1806950/kugelblitz-is-out-roguelike-pinball-that-fights-back):
Bild oben, fette Einleitung, kurze Abschnitte mit fetten Zwischenzeilen, zwei Screenshots im Text, „What's next“,
Aufruf zum Kommentieren, fetter Schlusssatz. Zusätzlich: GitHub-Link und der Hinweis auf die Claude-Anleitung.

| Feld | Wert |
|---|---|
| Title | `HumPad is out: hum a melody, get a song` |
| Type | Release (bzw. „Major Update“, je nachdem, was itch.io anbietet) |
| Tags | `launch`, `music`, `open-source` |
| Bilder im Text | oben `itch/images/devlog-header.png`; im Abschnitt „What it does“ `itch/screenshots/1-piano-roll.png` und `itch/screenshots/5-loop-pads.png` |
| Anhang | keiner nötig; der Post verlinkt automatisch die Seite |
| Veröffentlichen | erst nach Freigabe durch den Nutzer und nachdem die Seite öffentlich ist |

Vom Nutzer zu prüfen: „Where it came from“ ist in der Ich-Form geschrieben. Bitte lesen, ob es stimmt.

## Text (HTML)

```html
<p><img src="DEVLOG-HEADER"></p>
<p><strong>Hum a melody. Get a song.</strong></p>
<p>HumPad is out on itch.io. It's a small, free music studio: you hum into your microphone, and your melody turns into notes you can edit, arrange and export. You can use it right here in your browser, or download the desktop app for Windows and macOS.</p>
<p><strong>Where it came from</strong></p>
<p>I always have melodies in my head, but I can't play an instrument well enough to get them out. Most music software assumes you can. So I wanted something where the first step is just humming, and everything after that is a few clicks: pick a sound, add a beat, done. HumPad started as an experiment in October and slowly grew into a real little studio. It also made the soundtrack for my pinball game <a href="https://thepanchuk.itch.io/kugelblitz">Kugelblitz</a>.</p>
<p><strong>What it does</strong></p>
<p><img src="SCREENSHOT-PIANO-ROLL"></p>
<p><strong>Hum, check, keep.</strong> After you hum, HumPad shows you what it heard before anything lands in your track. A few sliders fix the usual problems (too many short notes, a voice that drifts), and it suggests a key. Then the notes sit in a piano roll where you can move, stretch and quantize them.</p>
<p><strong>Build a song around it.</strong> Drum step sequencer with ready-made patterns, 8-bit, electronic and classical instruments, a mixer with reverb and echo, and a timeline to arrange it all. Export as WAV, MP3 or MIDI.</p>
<p><img src="SCREENSHOT-PADS"></p>
<p><strong>Play it live.</strong> The loop station puts your clips on pads. Launch them in sync, record a performance, or hum a new loop while the others keep playing.</p>
<p><strong>Open source, and built to work with Claude</strong></p>
<p>HumPad is open source under GPL-3.0, and the code is on GitHub: <a href="https://github.com/ThePanchuk/HumPad">github.com/ThePanchuk/HumPad</a>. The repository comes with a guide for <a href="https://claude.ai">Claude</a> (<code>CLAUDE.md</code>). Open the folder in Claude Code or the Claude desktop app and just say what you want: <em>“start HumPad”</em>, <em>“add a warmer pad sound”</em>, <em>“build me the Windows installer”</em>. Since projects are plain JSON files, Claude can also write songs straight into HumPad, which is exactly how the Kugelblitz soundtrack began.</p>
<p><strong>What's next</strong></p>
<p>Better humming detection, tested with lots of real voices (maybe yours?)</p>
<p>More instruments and drum patterns</p>
<p>Regular updates, which I'll post here</p>
<p>HumPad is free. No account, no cloud, nothing leaves your computer.</p>
<p><strong>Tell me what you think</strong></p>
<p>Did it understand your humming? What did you make? What's missing? Leave a comment, and follow HumPad if you want to see where it goes next.</p>
<p><strong>Thanks for trying it. Now go hum something.</strong></p>
```

Platzhalter `DEVLOG-HEADER`, `SCREENSHOT-PIANO-ROLL`, `SCREENSHOT-PADS` beim Anlegen durch hochgeladene Bilder
ersetzen (im itch.io-Editor über „Insert image“).
