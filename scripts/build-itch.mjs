// Baut die Browser-Version für itch.io: relative Pfade (Vite-Modus `itch`) nach dist-itch/ und packt sie als
// itch-build/humpad-html.zip (index.html liegt im ZIP ganz oben, wie itch.io es verlangt).
//   node scripts/build-itch.mjs            Build + ZIP (für den Upload von Hand)
//   node scripts/build-itch.mjs --no-zip   nur Build (die CI schiebt dist-itch/ per butler)
// Eigener kleiner ZIP-Schreiber (Deflate aus node:zlib), damit es auch ohne zip-Programm (Windows) läuft.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const SLUG = 'humpad';
const SRC = 'dist-itch';
const OUT = `itch-build/${SLUG}-html.zip`;

execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'itch'], { stdio: 'inherit' });
// Lizenz gehört in jede weitergegebene Kopie (GPL-3.0)
copyFileSync('LICENSE', join(SRC, 'LICENSE.txt'));
if (process.argv.includes('--no-zip')) process.exit(0);

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function walk(dir) {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(SRC);
if (!files.some((f) => relative(SRC, f) === 'index.html')) throw new Error('index.html fehlt in ' + SRC);
const local = [], central = [];
let offset = 0;
const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1; // feste Zeit → gleiches ZIP bei gleichem Inhalt
for (const f of files) {
  const name = Buffer.from(relative(SRC, f).split(sep).join('/'), 'utf8');
  const data = readFileSync(f);
  const comp = deflateRawSync(data, { level: 9 });
  const useDeflate = comp.length < data.length;
  const body = useDeflate ? comp : data;
  const crc = crc32(data);
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6);
  h.writeUInt16LE(useDeflate ? 8 : 0, 8); h.writeUInt16LE(dosTime, 10); h.writeUInt16LE(dosDate, 12);
  h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(data.length, 22);
  h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
  local.push(h, name, body);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
  c.writeUInt16LE(useDeflate ? 8 : 0, 10); c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14);
  c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24);
  c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
  central.push(c, name);
  offset += h.length + name.length + body.length;
}
const cdSize = central.reduce((s, b) => s + b.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(offset, 16);
mkdirSync('itch-build', { recursive: true });
writeFileSync(OUT, Buffer.concat([...local, ...central, end]));
console.log(`${OUT}: ${files.length} Dateien, ${(statSync(OUT).size / 1e6).toFixed(2)} MB`);
