# HumPad – Notizen für den Betreiber (ThePanchuk)

Gilt nur für das Original-Repo `ThePanchuk/HumPad` auf dem Rechner des Betreibers. In Forks und fremden
Kopien gibt es keine Secrets und keine Webseite – dort nichts davon ausführen.

## Arbeitsweise

- Nach jeder Änderung: Tests, Typprüfung, Build, Browser-Check, `docs/PROGRESS.md`, lokaler Commit.
- **Pushen nur auf Wunsch** – jeder Push auf `main` geht sofort live.
- `gh` immer mit leerem `GITHUB_TOKEN` aufrufen (`GITHUB_TOKEN= gh …`); das Token in der Umgebung ist ungültig,
  der Keyring-Login `ThePanchuk` funktioniert.
- Das Repo ist seit 2026-12-20 **öffentlich** (GPL-3.0). Nichts Vertrauliches committen.

## Node-Falle auf diesem Rechner

Das System-Node unter `C:\Program Files\nodejs` ist 18.15 – `npm run …`/`npx` greifen darauf zurück und scheitern
(Vite 8 braucht ≥ 20.19). Deshalb direkt mit dem fnm-Node aufrufen:

```bash
node node_modules/vitest/vitest.mjs run          # Unit-Tests
node node_modules/typescript/bin/tsc --noEmit    # Typprüfung
node node_modules/vite/bin/vite.js build         # Build
```

`npm install` braucht `--legacy-peer-deps` (npm-Bug „edgesOut“). Dev-Server `humpad-dev` steht in der lokalen
`.claude/launch.json` (nicht im Repo; Port 3050, fnm-Node mit absolutem Pfad).

## Handy-Artefakt

`vite build --mode artifact` (ein Bundle, Beispielprojekt) + `node scripts/build-artifact.mjs` → `artifact/humpad.html`,
veröffentlicht unter https://claude.ai/artifact/53vv7k8VNFWZhvrQceXzaE (gleiche Datei neu veröffentlichen, URL bleibt).
Im Artefakt sind `confirm/alert`, Datei-Dialoge und Download-Links gesperrt → `ui/common/dialog.tsx`,
Speichern über `window.claude.use('downloads')`.

## Deployment

Läuft als Unterprojekt der Portfolio-Seite (Repo `ThePanchuk/PanchukPort`) auf IONOS Shared Hosting
(nur statische Dateien, kein Node zur Laufzeit).

| | |
|---|---|
| Slug | `humpad` |
| Live-URL | https://thepanchuk.com/humpad/ |
| Vite-`base` | `/humpad/` nur für `vite build` und `vite preview` (`vite.config.ts`); Dev-Server und Artefakt bleiben bei `/` |
| Workflow | `.github/workflows/deploy.yml`, startet bei jedem Push auf `main` – jeder Push geht live |
| `remote_path` | `/dist/humpad/` – niemals `/dist/`, `/` oder `.` (würde die Portfolio-Seite überschreiben); `delete_remote_files: false` nie ändern |
| Secrets | `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (gleiche Werte wie in `ThePanchuk/PanchukPort`), GitHub → Repo → Settings → Secrets and variables → Actions |
| Screenshots | `portfolio/previews/humpad1.png` … `humpad5.png` (PNG, 1600 × 1000, 16:10; Bild 1 = Startansicht beim ersten Öffnen und Kartenbild). Der Schritt „Replace portfolio screenshots“ lädt sie nach `/dist/images/previews/` und löscht dort `humpad<Ziffer>.png`, die es im Repo nicht mehr gibt |

- Nichts außerhalb von `/humpad/` beanspruchen: kein Service Worker, kein Manifest, kein `robots.txt` oder
  `.well-known` für die Domain. Das Portfolio ist selbst eine PWA und öffnet Unterprojekte im selben Fenster.
- Keine absoluten Pfade im Code (`/assets/…`, `fetch('/…')`); Worklets weiter als Blob-URL laden.
- Kein Client-Routing, deshalb keine `.htaccess`.
- `/dist/humpad/download/` gehört dem Desktop-Workflow (Installer + `latest.json`); der Deploy löscht dort nichts.
- `localStorage` und IndexedDB teilt sich die Domain mit allen anderen Unterprojekten: Schlüssel bleiben mit
  `humpad.` präfixiert, die Datenbank heißt `humpad`.
- **Commit-Titel sind öffentlich:** Der Schritt „Export patch notes“ schreibt bei jedem Deploy die letzten
  5 Commit-Titel nach `dist/patchnotes.json` (→ https://thepanchuk.com/humpad/patchnotes.json); die
  Portfolio-Seite zeigt sie als Patch Notes und im Ticker. Erste Zeile daher auf Englisch, kurz (< 80 Zeichen),
  für Nutzer verständlich und ohne Vertrauliches. Merges und Commits, die mit `docs`, `readme`, `chore` oder
  `wip` beginnen oder `docs/…`, `CLAUDE` bzw. `AGENTS.md` erwähnen, werden ausgefiltert – „Doku:“ dagegen nicht,
  reine Doku-Commits deshalb mit `docs:` beginnen. `fetch-depth: 100` beim Checkout nicht entfernen.

## Desktop-Downloads

`.github/workflows/desktop.yml` (nur Knopfdruck: Actions → „Desktop installers“ bzw.
`GITHUB_TOKEN= gh workflow run desktop.yml --ref main`) baut Windows + Mac, testet die gepackte App
(`HUMPAD_FAKE_AUDIO=1`, `desktop/scripts/check-selftest.cjs`) und lädt per SFTP nach `/dist/humpad/download/`
(Installer, dann `latest.json`, dann alte Versionen löschen).

Seit 2026-12-20 bietet **die Portfolio-Seite** (thepanchuk.com, Knopf „Download“ bei HumPad) die Installer an –
sie liest dafür `/humpad/download/latest.json`. Die Web-App selbst hat keinen Download-Knopf mehr.
Neue Version = `version` in `desktop/package.json` erhöhen, pushen, Workflow starten. Seit das Repo öffentlich ist,
kosten die macOS-Minuten nichts mehr.

Bauen für den Mac nur in der CI (kein Mac vorhanden).

## Windows-Signatur (SignPath Foundation) – vorbereitet, noch aus

Stand 2026-12-20: Bewerbung bei https://signpath.org/apply steht aus (Online-Formular, SignPath prüft von Hand,
Dauer unbekannt). Voraussetzungen erfüllt bzw. erledigt: GPL-3.0, öffentliches Repo, Build in GitHub Actions,
Abschnitt „Code signing policy“ + „Privacy“ in `README.md`, Link „Code signing policy“ im Download-Fenster der
Portfolio-Seite. Pflicht laut SignPath: Zwei-Faktor-Anmeldung bei GitHub **und** SignPath für alle Beteiligten.

Einschalten nach der Zusage:
1. In SignPath: Projekt anlegen (Slug = `humpad`), vordefiniertes Trusted Build System „GitHub.com“ mit dem Projekt
   verknüpfen, Artifact Configuration aus einer Beispieldatei erzeugen (hochgeladenes GitHub-Artefakt = ZIP mit
   genau einer `.exe` darin), Signing Policy (Standard-Slug `release-signing`), API-Token eines Nutzers mit
   Submitter-Recht erzeugen.
2. In GitHub (Repo → Settings → Secrets and variables → Actions): Secret `SIGNPATH_API_TOKEN`, Variable
   `SIGNPATH_ORGANIZATION_ID`; nur falls abweichend: Variablen `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`.
3. `desktop.yml` starten. Der Windows-Lauf wartet bis zu 1 h, bis die Signatur in SignPath von Hand freigegeben ist,
   und ersetzt dann den Installer durch den signierten (`Get-AuthenticodeSignature` im Log).

Signiert wird nur der Installer, nicht die App-Datei darin. SmartScreen warnt anfangs trotzdem, bis der Herausgeber
„SignPath Foundation“ genug Downloads gesammelt hat – die Meldung nennt dann aber einen Herausgeber.

## itch.io

Seit 2026-12-20 auch auf https://thepanchuk.itch.io/humpad (Nutzer `ThePanchuk`, Klassifizierung „Tools“), Aufbau wie
ZombieDoc/Kugelblitz: Browser-Version plus Downloads. Alle Feldwerte, Beschreibung und Theme in `itch/PAGE.md`,
erster Devlog in `itch/DEVLOG.md`, Bilder in `itch/images/` und `itch/screenshots/` (Quelle: `itch/art/compose.html`).

- Browser-Build: `node scripts/build-itch.mjs` → `dist-itch/` (Vite-Modus `itch`, relative Pfade) und
  `itch-build/humpad-html.zip` für den Upload von Hand. Beide Ordner sind git-ignoriert.
- `.github/workflows/itch.yml` läuft nur bei Versions-Tags `v*` oder per Knopfdruck
  (`GITHUB_TOKEN= gh workflow run itch.yml -R ThePanchuk/HumPad --ref main`): baut die Browser-Version und schiebt sie
  per butler in den Kanal `html5`, holt die Installer laut `latest.json` von thepanchuk.com/humpad/download/ und schiebt
  sie in die Kanäle `windows` und `mac`. Bei neuer Desktop-Version also erst `desktop.yml`, dann `itch.yml`.
- Secret `BUTLER_API_KEY` (itch.io → Settings → API keys) muss im Repo gesetzt sein.
- Release: `version` in `package.json` erhöhen, pushen, dann `git tag vX.Y.Z && git push origin vX.Y.Z`
  (erstes Release: v0.2.0). Tags nur auf Wunsch des Nutzers pushen.
- Jedes itch.io-Release bekommt einen englischen Devlog (Stil wie `itch/DEVLOG.md`), gepostet erst nach Freigabe des
  Textes durch den Nutzer. itch.io hat dafür keine API: im Browser über die Projektseite → Devlog.
