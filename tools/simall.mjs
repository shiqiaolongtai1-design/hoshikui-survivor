// 進行段階ごとの難度と収入を並列に測る: node tools/simall.mjs <分> <種の数>
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const sim = fileURLToPath(new URL('sim.mjs', import.meta.url)), min = process.argv[2] || '40', n = +(process.argv[3] || 1);
const jobs = [];
for (const L of [0, 2, 5, 12, 25, 45, 64]) for (let s = 1; s <= n; s++) jobs.push([s, L]);
const run = ([s, L]) => new Promise(ok => execFile(process.execPath, [sim, s, L, min].map(String), { timeout: 100000 }, (e, o, err) => ok(e ? 'L' + L + ' ' + (err || e.message).slice(0, 700) : o.trim())));
const out = []; let k = 0;
await Promise.all(Array.from({ length: 7 }, async () => { while (k < jobs.length) { const i = k++; out[i] = await run(jobs[i]); } }));
const rows = out.map(o => { try { return JSON.parse(o.split('\n')[0]); } catch { console.log(o); return null; } }).filter(Boolean);
for (const key of Object.keys(rows[0] || {})) console.log(key.padEnd(12), rows.map(r => String(r[key] ?? '-').padEnd(13)).join(' '));
