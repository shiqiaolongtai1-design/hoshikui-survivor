// ヒーローのドット絵からアプリアイコンを作る: node tools/make-icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import vm from 'node:vm';
const root = new URL('..', import.meta.url);
const { ART, PAL } = vm.runInNewContext(readFileSync(new URL('js/sprites.js', root), 'utf8') + ';({ART,PAL})', {});
const a = ART.hero, g = a.rows.map(r => [...r, ...[...r].reverse()]);
for (const [x, y, c] of a.spots) g[y][x] = c;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); };
for (const N of [192, 512]) {
  const k = Math.floor(N * .66 / 18), ox = Math.round((N - 16 * k) / 2), oy = Math.round((N - 18 * k) / 2), raw = Buffer.alloc(N * (N * 3 + 1));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = Math.floor((x - ox) / k), gy = Math.floor((y - oy) / k), c = g[gy]?.[gx];
    const d = Math.hypot(x - N / 2, y - N * .55) / N;
    const p = c && c !== '.' ? hex(PAL[c]) : hex(d < .4 ? '#d0542f' : d < .43 ? '#ffe14d' : '#1e102a');
    raw.set(p, y * (N * 3 + 1) + 1 + x * 3);
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(N, 0); h.writeUInt32BE(N, 4); h.set([8, 2, 0, 0, 0], 8);
  writeFileSync(new URL(`icons/icon-${N}.png`, root), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
