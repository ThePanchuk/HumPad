# HumPad

Hum a melody and it turns into notes. HumPad is a small music studio that runs in your browser: piano roll,
drum step sequencer, synthetic instruments, mixer with effects, loop pads, an arrangement timeline and export to
WAV, MP3 and MIDI. No sign-up, no cloud – everything runs on your computer.

- **Try it in the browser:** https://thepanchuk.com/humpad/ (Chrome or Edge on a desktop computer)
- **Desktop app for Windows and macOS:** https://thepanchuk.com → HumPad → **Download**
- **Source code:** this repository

## Work on HumPad with Claude

The repository is prepared for [Claude](https://claude.ai): [`CLAUDE.md`](CLAUDE.md) explains setup, commands,
architecture and conventions, so Claude can start right away.

1. Download the repository (**Code → Download ZIP** and unpack it) or clone it:
   `git clone https://github.com/ThePanchuk/HumPad.git`
2. Open the folder with Claude – for example in the Claude desktop app (Code tab) or with Claude Code in a
   terminal (`cd HumPad`, then `claude`).
3. Tell Claude what you want, e.g. *“Set up the project and start HumPad”*, *“Add a new synth preset”* or
   *“Build the Windows installer”*. Claude reads `CLAUDE.md` on its own.

## Run it yourself

Requires [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install --legacy-peer-deps
npm run dev        # http://localhost:3050
npm test           # unit tests
npm run build      # production build → dist/
```

Desktop app (Electron): see the section “Desktop app” in [`CLAUDE.md`](CLAUDE.md).

## Tech

React 19, TypeScript, Vite, Tone.js, Zustand + Immer, pitchy (pitch detection), LAME (MP3, loaded on demand).
Project notes and history are in `docs/` (German).

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by
[SignPath Foundation](https://signpath.org/) – the Windows installer is being set up for signing.

- Only installers built by the GitHub Actions workflow `.github/workflows/desktop.yml` from this repository's source
  code are signed. Nothing built elsewhere and no third-party program is signed.
- **Committers and reviewers:** [ThePanchuk](https://github.com/ThePanchuk)
- **Approvers:** [ThePanchuk](https://github.com/ThePanchuk) – every release is approved by hand before it is signed.

### Privacy

This program will not transfer any information to other networked systems unless specifically requested by the
user or the person installing or operating it. HumPad has no accounts, no telemetry and no online services; projects
and settings stay on your computer.

## Licence

[GPL-3.0](LICENSE). The bundled MP3 encoder (`@breezystack/lamejs`) is LGPL-3.0.
