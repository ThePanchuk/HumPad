'use strict';
// Wertet das Ergebnis des Selbsttests (HUMPAD_SELFTEST, siehe main.cjs) aus.
// Aufruf: node scripts/check-selftest.cjs <ergebnis.json>
// Scheitert bei Absturz, Konsolenfehlern oder stehender Wiedergabe. Verspätete Fenster werden nur berichtet:
// CI-Rechner sind geteilt und laut, dort sind die Zahlen ein Hinweis, kein Urteil.
const fs = require('node:fs');

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error(`Kein Ergebnis gefunden: ${file} – App ist vermutlich abgestürzt.`);
  process.exit(1);
}
const r = JSON.parse(fs.readFileSync(file, 'utf8'));
const rows = Object.entries(r.phases || {}).map(
  ([name, p]) => `| ${name} | ${p.callbacks} | ${p.late} | ${p.minLeadMs} ms | ${p.maxGapMs} ms |`,
);
const report = [
  `### HumPad-Selbsttest (Electron ${r.electron}, ${process.platform})`,
  '',
  `Priorität erhöht: ${(r.priority || []).join(', ') || 'nein'} · Ausgabelatenz: ${r.start ? r.start.outputLatencyMs : '?'} ms`,
  '',
  '| Phase | Fenster | zu spät | kleinster Vorlauf | größte Lücke |',
  '|---|---|---|---|---|',
  ...rows,
  '',
  r.errors && r.errors.length ? `Konsolenfehler:\n${r.errors.map((e) => `- ${e}`).join('\n')}` : 'Keine Konsolenfehler.',
].join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');

const problems = [];
if (r.failure) problems.push(`Abbruch: ${r.failure}`);
if (r.errors && r.errors.length) problems.push(`${r.errors.length} Konsolenfehler`);
if (!r.start || !r.start.playing) problems.push('Wiedergabe startete nicht');
if (!r.end || !r.end.playing) problems.push('Wiedergabe lief am Ende nicht mehr');
if (Object.values(r.phases || {}).some((p) => p.callbacks === 0)) problems.push('eine Phase ohne Scheduler-Aufrufe');
if (problems.length) {
  console.error('FEHLER: ' + problems.join('; '));
  process.exit(1);
}
console.log('Selbsttest bestanden.');
