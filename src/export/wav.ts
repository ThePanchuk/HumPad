// WAV-Datei (PCM, Little Endian) aus Float-Kanälen. Rein, ohne Browser-APIs.

export type BitDepth = 16 | 24;

export function encodeWav(channels: Float32Array[], sampleRate: number, bits: BitDepth = 16): ArrayBuffer {
  const numCh = channels.length;
  const frames = channels[0]?.length ?? 0;
  const bytesPerSample = bits / 8;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = frames * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const v = new DataView(buf);
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));

  text(0, 'RIFF');
  v.setUint32(4, 36 + dataSize, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true); // Länge des fmt-Blocks
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, numCh, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * blockAlign, true);
  v.setUint16(32, blockAlign, true);
  v.setUint16(34, bits, true);
  text(36, 'data');
  v.setUint32(40, dataSize, true);

  let o = 44;
  const max = bits === 16 ? 0x7fff : 0x7fffff;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i] || 0)); // Übersteuerung wird begrenzt
      const q = Math.round(s * max);
      if (bits === 16) {
        v.setInt16(o, q, true);
      } else {
        v.setUint8(o, q & 0xff);
        v.setUint8(o + 1, (q >> 8) & 0xff);
        v.setUint8(o + 2, (q >> 16) & 0xff);
      }
      o += bytesPerSample;
    }
  }
  return buf;
}

/** Stille am Ende abschneiden (unter `threshold`), mindestens `keep` Sekunden Ausklang stehen lassen. */
export function trimTrailingSilence(channels: Float32Array[], sampleRate: number, minLength: number, threshold = 0.0003, keep = 0.25): Float32Array[] {
  let last = 0;
  for (const ch of channels) {
    for (let i = ch.length - 1; i > last; i--) {
      if (Math.abs(ch[i]) > threshold) {
        last = i;
        break;
      }
    }
  }
  const end = Math.min(channels[0].length, Math.max(minLength, last + Math.round(keep * sampleRate)));
  return channels.map((ch) => ch.slice(0, end));
}

/** Float → 16-bit für den MP3-Encoder. */
export function toInt16(ch: Float32Array): Int16Array {
  const out = new Int16Array(ch.length);
  for (let i = 0; i < ch.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, ch[i])) * 0x7fff);
  return out;
}
