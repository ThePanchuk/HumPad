# Testplan – Punkte, die nur du prüfen kannst

Alles Automatisierbare prüft Claude selbst (siehe docs/PROGRESS.md). Hier stehen nur Hör- und Bedienprüfungen.
Abhaken mit `[x]`, Fehler direkt darunter notieren – die nächste Sitzung übernimmt sie.

## Desktop-App für Windows (10.11.2026)

Installer: `desktop/release/HumPad-Setup-0.1.0.exe`

- [ ] **Installieren:** Datei doppelklicken. Windows zeigt „Der Computer wurde durch Windows geschützt“
      (SmartScreen, weil unsigniert) → „Weitere Informationen“ → „Trotzdem ausführen“. Ordner wählbar,
      danach Verknüpfung auf dem Desktop und im Startmenü („HumPad“, oranges Wellen-Icon).
- [ ] **Start:** HumPad öffnet ohne Browserleiste und ohne Menü. Ein Klick irgendwo, dann Play: Ton kommt.
- [ ] **Im Hintergrund:** ein Projekt mit Drums + Melodie in Schleife abspielen, dann ein anderes Programm in den
      Vordergrund holen (z. B. Browser mit YouTube) und HumPad minimieren. 2–3 Minuten hören: kein Verzerren, keine
      gestapelten Töne, Drums bleiben im Takt.
- [ ] **Stopp aus dem Hintergrund:** HumPad wieder öffnen und sofort Stopp – es dürfen keine Schläge mehr nachkommen.
- [ ] **Unter Last:** während der Wiedergabe etwas Rechenintensives starten (z. B. ein Spiel oder einen Export in
      einem anderen Programm): achte auf Knackser oder Aussetzer.
- [ ] **Summen:** Hum-Aufnahme starten – Mikrofon funktioniert ohne Nachfrage, Noten erscheinen wie im Browser.
- [ ] **Speichern/Öffnen:** Save → Windows-Dateidialog, Datei landet am gewählten Ort. Open → eine
      `.humpad.json` (z. B. aus `Projects/`) öffnen. Ein zweites Save speichert ohne Dialog in dieselbe Datei.
- [ ] **Export:** WAV und MP3 exportieren, Datei öffnen und anhören.
- [ ] **Autosave:** etwas ändern, App über das X schließen → Rückfrage „The project has unsaved changes“.
      „Close without saving“ schließt. Neu starten → Verlauf (Uhr-Symbol) enthält die letzte Version.
- [ ] **Ungespeichert, Abbrechen:** wie oben, aber „Cancel“ → App bleibt offen, nichts geht verloren.
- [ ] **Nur einmal:** HumPad ein zweites Mal über die Verknüpfung starten → das vorhandene Fenster kommt nach vorn.
- [ ] **Deinstallieren:** Windows-Einstellungen → Apps → HumPad → Deinstallieren funktioniert.

## Downloads auf der Webseite + Mac (10.11.2026)

- [ ] **Webseite:** thepanchuk.com/humpad/ am PC öffnen → oben rechts „Desktop app“. Dialog zeigt Windows zuerst,
      Version und Datum stimmen, beide Downloads starten. Auf dem Handy ist der Knopf ausgeblendet.
- [ ] **Windows aus dem Netz:** den Installer von der Webseite (nicht aus dem Ordner) installieren – SmartScreen-Ablauf
      wie im Dialog beschrieben.
- [ ] **Mac (sobald du einen hast):** DMG öffnen, HumPad nach „Programme“ ziehen, starten → Meldung, dann
      Systemeinstellungen → Datenschutz & Sicherheit → „Trotzdem öffnen“. Stimmt der Wortlaut im Dialog noch?
- [ ] **Mac – Hören:** Projekt mit Drums + Melodie in Schleife, App in den Hintergrund (anderes Programm vorn), ein
      paar Minuten: kein Verzerren, Drums im Takt.
- [ ] **Mac – Summen:** erste Aufnahme fragt nach dem Mikrofon („HumPad listens to your humming …“), danach klappt es.
- [ ] **Mac – Tasten:** Cmd+Z/Cmd+Shift+Z (Undo/Redo in HumPad), Cmd+C/V im Projektnamen, Cmd+Q beendet.
- [ ] **Mac – Speichern/Öffnen/Export** über die Finder-Dialoge.
