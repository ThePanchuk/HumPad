// Packt den Build (vite build --mode artifact) in eine einzige HTML-Datei zum
// Veröffentlichen als claude.ai-Artefakt. Ohne <html>/<head>/<body>: das Gerüst
// ergänzt der Artefakt-Host.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist-artifact';
const assets = readdirSync(join(dist, 'assets'));
const read = (ext) =>
  assets
    .filter((f) => f.endsWith(ext))
    .map((f) => readFileSync(join(dist, 'assets', f), 'utf8'))
    .join('\n');
const js = read('.js');
const css = read('.css');
if (assets.filter((f) => f.endsWith('.js')).length !== 1) {
  throw new Error('Erwartet genau ein JS-Bundle – codeSplitting im Artefakt-Modus prüfen.');
}

const html = `<title>Summwerk</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<style>${css}</style>
<div id="root"></div>
<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>
`;

mkdirSync('artifact', { recursive: true });
writeFileSync(join('artifact', 'summwerk.html'), html);
console.log(`artifact/summwerk.html geschrieben (${(html.length / 1024).toFixed(0)} KB)`);
