// 複数の種をまとめて並列に測る: node tools/simall.mjs <本数> <セクター数>
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const sim = fileURLToPath(new URL('sim.mjs', import.meta.url)), n = +(process.argv[2] || 6), sec = process.argv[3] || '9';
const outs = await Promise.all(Array.from({ length: n }, (_, i) => new Promise(ok => execFile(process.execPath, [sim, String(i + 1), sec], { timeout: 50000 }, (e, o, err) => ok(o + (e ? err.slice(0, 900) + ' [stopped]' : ''))))));
for (const o of outs) {
  const L = o.split('\n'), rows = L.filter(l => l.startsWith('│')).map(l => l.split('│').map(c => c.trim())), h = rows[0];
  console.log(L[0]); if (!h) { console.log(L.slice(1, 12).join('\n')); continue; }
  for (const k of ['min', 'dead', 'rw', 'boss', 'maxE', 'ms', 'evos', 'pulls', 'stars']) console.log('  ' + k.padEnd(6), rows.slice(1).map(r => r[h.indexOf(k)]).join('  '));
}
