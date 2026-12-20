# HumPad – guide for Claude

HumPad is a music app that runs in the browser: hum a melody → notes → piano roll → tracks with synthetic
instruments and drums → effects → loop station → export (WAV, MP3, MIDI). Target browsers are Chrome and Edge
on the desktop. There is also an optional desktop app (Electron, Windows + Mac) in `desktop/`.

This file is written for **anyone** who downloaded or cloned the repository and works on it with Claude
(Claude Code, the Claude desktop app, or similar). Read it fully before changing code.

> **Maintainer only:** if `git remote -v` shows `ThePanchuk/HumPad` *and* you are working for its owner, also read
> `docs/MAINTAINER.md` first (deployment to thepanchuk.com, push rules, local quirks). Everyone else: ignore the
> deploy workflows – a fork has no secrets, and nothing here needs a server.

Further reading (written in German): `docs/PLAN.md` (architecture plan, dependency licences),
`docs/PROGRESS.md` (history, measurements, decisions), `docs/TESTPLAN.md` (manual checks for the desktop app).

## First steps when a user hands you this repository

1. Check Node: `node --version` must be **≥ 20.19** (Vite 8). `.node-version` names the version used here.
2. Install: `npm install --legacy-peer-deps` (the flag avoids an npm peer-dependency bug).
3. Verify: `npm test` (Vitest) and `npm run build` (type check + Vite build) should both pass.
4. Run: `npm run dev` → http://localhost:3050. Open it in Chrome or Edge. In Claude Code you can add a
   `.claude/launch.json` entry (`npm`, `["run", "dev"]`, port 3050) to preview it in the built-in browser.
5. Ask the user what they want to do – learn the app, change sounds, add features, build the desktop app …

No accounts, API keys or cloud services are needed. Everything runs locally.

## Commands

```bash
npm run dev            # dev server on port 3050
npm test               # unit tests (tests/ mirrors src/)
npx tsc --noEmit       # type check only
npm run build          # type check + production build → dist/
npm run preview        # serve the production build
```

If `npm run …` picks up an old system Node, call the tools directly with a current `node`:
`node node_modules/vitest/vitest.mjs run`, `node node_modules/typescript/bin/tsc --noEmit`,
`node node_modules/vite/bin/vite.js build`.

Test harness: open the app with `?test` (e.g. http://localhost:3050/?test) to get `window.__hp`
(projectStore, uiStore, engine, cmd, `notes([[pitch,start,dur]])`, `reset()`, `clip()`, `recording`).
After hot reload `__hp` may point at old store instances → reload the page.
To test humming without a microphone, replace `navigator.mediaDevices.getUserMedia` with an oscillator stream
(own `AudioContext` + `MediaStreamDestination`).

## Architecture (three layers, strictly separated)

- `src/model/` – plain TypeScript: types, time (ticks), scales, schema checks, pure operations in `ops/`.
  No React, no Tone.
- `src/state/` – Zustand stores (vanilla). `projectStore`: project + undo/redo via Immer patches
  (`dispatch(label, recipe, {coalesceKey})`, `begin/commit/cancel` for drag gestures). `uiStore`: selection,
  tool, grid, zoom … – not part of undo.
- `src/audio/` – Tone.js. `engine.ts` syncs the audio graph with the project (read only). `scheduler.ts` plans
  the next window every 1/16; `events.ts` is the pure event logic (the transport runs linearly without a Tone
  loop; repetitions are computed in `events.ts`). Never stack late events (main thread stalled): `catchUp()`
  only plays remaining durations; look-ahead 0.1 s, 1 s when the window is hidden; the scheduler skips windows
  it already planned. `instruments/registry.ts` = categories + preset list, `presets.ts` = sound definitions,
  `native.ts` = lightweight polyphonic voices built from plain Web Audio nodes per note (Tone voices cost CPU
  even when silent and block the main thread when created – do not switch back), `voices.ts` = wrappers for
  monophonic Tone synths and `lfsrNoiseVoice`. Load worklets with `rawContext.audioWorklet.addModule`, never
  with Tone's `addAudioWorkletModule` (only one module per context). New preset = entry in `presets.ts`
  (level it to about −22 dB RMS of the preview phrase). Drums: `drums/kits.ts` describes kits as data,
  `drums/pieces.ts` builds them; kits are normal voices in category `drums` (pitch = drum piece).
- `src/pitch/` – humming → notes: `analyze.ts` (pitch detection with pitchy, gate, noise estimate, smoothing),
  `segment.ts` (notes), `intonation.ts` (personal tuning, key estimate), `convert.ts` (`measureHum` = expensive
  measurement once per take, `interpretHum` = cheap evaluation with the `HumSettings` sliders), `calibrate.ts`
  (latency click) are pure and tested; `recorder.ts` needs a browser. Flow in `app/recording.ts`
  (record → review `ui/record/Review.tsx` → track).
- Timeline: `model/ops/arrangement.ts` (placements: cut, trim, stretch), `audio/events.ts` (arrangement mode
  with start marker, loop, song sections), `ui/timeline/` (canvas view + tools), `app/arrangeCommands.ts`.
  Never use `structuredClone` inside Immer drafts (fails on proxies) – use `cloneClip()`.
- Mixer/effects: `model/effects.ts` (effects as data), `model/ops/mixer.ts` (volume, pan, effect chain,
  automation, fades), `audio/effects/builders.ts`, `ui/mixer/MixerView.tsx`, `app/mixerCommands.ts`.
- Loop station: `loopstation/padLogic.ts` (pure), `model/ops/pads.ts`, engine mode `pads`,
  `app/padCommands.ts`, `ui/pads/PadView.tsx`.
- Export/saving: `export/render.ts` (offline rendering with its own `offline()` wrapper, MP3 via LAME loaded on
  demand), `export/wav.ts`, `export/midi.ts`, `export/zip.ts`, `persistence/fileio.ts`, autosave in IndexedDB
  (`persistence/autosave.ts`, `app/autosave.ts`, last 10), `app/exportCommands.ts`, `ui/export/`.
- `src/app/` – `singletons.ts` (store/engine instances, React hooks), `commands.ts` (every action for UI,
  keyboard and test harness).
- `src/ui/` – React components. The step sequencer (`stepseq/`) is DOM based (steps = view on a drum clip's
  notes, patterns in `model/drumPatterns.ts`); the piano roll draws on a canvas (`pianoroll/view.ts` geometry +
  drawing, `PianoRoll.tsx` input). `keyboard.ts` = all shortcuts.

## Data model (short, details in `src/model/types.ts`)

Project { bpm, timeSig, key, tracks[], clips{}, arrangement[], pads[], loop, master }.
Time in ticks, **PPQ = 480** (1/16 = 120). Tempo always in quarter notes. A clip belongs to a track
(`trackId`), its length is whole bars (stored as ticks), notes are relative to the clip. Drums = clips with
notes (pitch = GM drum number). Placement { clipId, start, offset, length } – cutting/trimming is
non-destructive, stretching changes the clip. Project files are JSON (`*.humpad.json`).

## Desktop app (Electron, optional)

`desktop/` wraps the unchanged web app (own `package.json`, not part of the web build). Purpose: no browser
throttling, higher process priority.

```bash
npx vite build --mode desktop                 # web app → desktop/app (base ./)
cd desktop && npm install --legacy-peer-deps  # once; if node_modules/electron/dist is missing:
node node_modules/electron/install.js         #   download the Electron binary
npx electron .                                # start (inside desktop/)
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --win nsis --x64 --publish never
                                              # → desktop/release/HumPad-Setup-<version>.exe (unsigned)
```

The page loads from `app://humpad/index.html` (`protocol.handle` in `main.cjs`). Self test:
`HUMPAD_SELFTEST=out.json` (+ `HUMPAD_FAKE_AUDIO=1` without a sound card) writes a report and a screenshot.
Mac builds need a Mac (`--mac dmg --universal`); `.github/workflows/desktop.yml` shows the full recipe.
Ready-made installers: https://thepanchuk.com (HumPad → Download).

## Conventions

- UI text (labels, tooltips, status line, undo labels, errors, canvas text): **English**. Numbers with a dot,
  `30%` without a space, keys as Ctrl/Shift/Del/Page Up. Note names in English (B, not H), MIDI 60 = C4.
- Identifiers in English. Existing comments, tests and docs are German – keep the language of the file you edit.
- Every project change goes through `dispatch` (or `commands.ts`) – never set the store directly.
- Model operations are pure functions with unit tests in `tests/` (mirrors `src/`).
- No samples or binary assets: every sound is synthetic, icons are own SVG paths.
- New runtime dependencies only after checking version and licence (table in `docs/PLAN.md`); the project is
  GPL-3.0, the MP3 encoder is LGPL.
- Shortcuts only in `ui/keyboard.ts`; text fields win (`isTypingTarget`).
- Storage keys stay prefixed `humpad.`, the IndexedDB database is called `humpad`; no absolute paths in code
  (`/assets/…`, `fetch('/…')`), because the web build runs under a sub-path.
- After each change: `npm test`, type check, build, and a look in the browser.
