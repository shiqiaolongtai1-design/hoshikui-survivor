'use strict';
/* とげブロックで囲まれた場内マップ。
 * G.cage が true のセクターだけ有効で、false なら今までどおり無限に動ける。
 * マスは TILE 四方。地形ごとに間取りが違う（LAYOUT）。 */
const TILE = 44, AW = 19, AH = 25;
let ARENA = null;
const cageOn = () => !!(G && G.cage && ARENA);

// true を返したマスがとげブロック。外周は必ずとげ
const LAYOUT = [
  (x, y) => [5, 9, 13].includes(x) && (y === 6 || y === 18) || (x === 3 || x === 15) && y === 12,                     // 菌糸：柱が並ぶ
  (x, y) => (x <= 3 || x >= 15) && (y === 7 || y === 12 || y === 17),                                                 // 紅砂：左右から歯が突き出す
  (x, y) => (x === 5 || x === 13) && (y === 7 || y === 8 || y === 16 || y === 17) || x === 9 && (y === 4 || y === 20), // 氷晶：滑ると刺さる柱
  (x, y) => x >= 7 && x <= 11 && y >= 8 && y <= 16,                                                                   // 硫黄：中央が塊の回廊
  (x, y) => x === 9 && !(y >= 5 && y <= 8) && !(y >= 16 && y <= 19) || y === 12 && !(x >= 3 && x <= 6) && !(x >= 12 && x <= 15), // 機械：4部屋
  (x, y) => [[4, 5], [14, 5], [9, 7], [4, 12], [14, 12], [9, 17], [4, 19], [14, 19]].some(p => p[0] === x && p[1] === y), // 大穴：まばらな柱
];
const START = [[9, 12], [9, 12], [9, 12], [9, 20], [5, 7], [9, 12]];
const layoutSolid = (z, x, y) => x <= 0 || y <= 0 || x >= AW - 1 || y >= AH - 1 || LAYOUT[z](x, y);

// 場内を作り直す。force なら同じ地形でも自機を開始位置へ戻す
function syncArena(force) {
  const z = zoneIdx(), key = G.cage ? z : -1;
  if (ARENA && ARENA.key === key && !force) return;
  if (key < 0) { const was = ARENA; ARENA = null; if (was && hero) { hero.x = hero.y = 0; } return; }
  const n = AW * AH, a = { key, solid: new Uint8Array(n), dist: new Int16Array(n), dx: new Float32Array(n), dy: new Float32Array(n), t: 0, open: [], memo: {} };
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) { const s = layoutSolid(z, x, y); a.solid[y * AW + x] = s ? 1 : 0; if (!s) a.open.push([(x - AW / 2 + .5) * TILE, (y - AH / 2 + .5) * TILE]); }
  ARENA = a;
  if (hero) { hero.x = (START[z][0] - AW / 2 + .5) * TILE; hero.y = (START[z][1] - AH / 2 + .5) * TILE; hero.vx = hero.vy = 0; }
}
const tileX = x => Math.floor(x / TILE + AW / 2), tileY = y => Math.floor(y / TILE + AH / 2);
const solidAt = (tx, ty) => tx < 0 || ty < 0 || tx >= AW || ty >= AH || ARENA.solid[ty * AW + tx] === 1;
const wallAt = (x, y) => solidAt(tileX(x), tileY(y));

// 円をとげの外へ押し戻す。当たっていれば押し戻した向きを返す
function pushOut(o, r) {
  let hx = 0, hy = 0, hitWall = false;
  for (let pass = 0; pass < 2; pass++) {
    const x0 = tileX(o.x - r), x1 = tileX(o.x + r), y0 = tileY(o.y - r), y1 = tileY(o.y + r);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (!solidAt(tx, ty)) continue;
      const L = (tx - AW / 2) * TILE, T = (ty - AH / 2) * TILE, px = clamp(o.x, L, L + TILE), py = clamp(o.y, T, T + TILE);
      let dx = o.x - px, dy = o.y - py, d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d < .01) { // 中心がブロックの中：近い空きマスの方へ出す
        const s = openNear(o.x, o.y); dx = s[0] - o.x; dy = s[1] - o.y; d = Math.hypot(dx, dy) || 1; o.x += dx / d * 6; o.y += dy / d * 6;
      } else { o.x = px + dx / d * r; o.y = py + dy / d * r; }
      hx += dx / d; hy += dy / d; hitWall = true;
    }
  }
  if (!hitWall) return null;
  const q = Math.hypot(hx, hy) || 1; return [hx / q, hy / q];
}
function openNear(x, y) { let b = ARENA.open[0], bd = 1e9; for (const o of ARENA.open) { const d = (o[0] - x) ** 2 + (o[1] - y) ** 2; if (d < bd) { bd = d; b = o; } } return b; }
// 自機から lo 以上離れた空きマス。壁から1マス離したいときは roomy
function openSpot(lo, roomy) {
  for (let i = 0; i < 24; i++) {
    const o = ARENA.open[Math.floor(rnd(ARENA.open.length))]; if (Math.hypot(o[0] - hero.x, o[1] - hero.y) < lo) continue;
    if (roomy && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(q => wallAt(o[0] + q[0] * TILE, o[1] + q[1] * TILE))) continue;
    return o;
  }
  return ARENA.open.reduce((a, o) => Math.hypot(o[0] - hero.x, o[1] - hero.y) > Math.hypot(a[0] - hero.x, a[1] - hero.y) ? o : a);
}

/* 敵の回り込み。自機からの距離を全マスぶん求め、見通せないマスでは近い方のマスへ向かわせる */
const _bq = new Int32Array(AW * AH);
function sees(tx, ty, hx, hy) { // 太さを持たせた見通し判定
  const n = Math.max(Math.abs(hx - tx), Math.abs(hy - ty)) * 2;
  for (let i = 1; i < n; i++) { const x = tx + .5 + (hx - tx) * i / n, y = ty + .5 + (hy - ty) * i / n; if (solidAt(Math.floor(x - .3), Math.floor(y - .3)) || solidAt(Math.floor(x + .3), Math.floor(y + .3)) || solidAt(Math.floor(x - .3), Math.floor(y + .3)) || solidAt(Math.floor(x + .3), Math.floor(y - .3))) return false; }
  return true;
}
function flow(dt) {
  const a = ARENA; a.t -= dt; if (a.t > 0) return; a.t = .1;
  const s = openNear(hero.x, hero.y), hx = tileX(s[0]), hy = tileY(s[1]), key = hy * AW + hx;
  if (a.memo[key]) { a.dx = a.memo[key][0]; a.dy = a.memo[key][1]; return; } // 自機のいるマスごとに1回だけ計算する
  a.dx = new Float32Array(AW * AH); a.dy = new Float32Array(AW * AH); a.memo[key] = [a.dx, a.dy];
  a.dist.fill(-1); let h = 0, t = 0; _bq[t++] = hy * AW + hx; a.dist[_bq[0]] = 0;
  while (h < t) { const c = _bq[h++], x = c % AW, y = (c - x) / AW; for (const [qx, qy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + qx, ny = y + qy, k = ny * AW + nx; if (solidAt(nx, ny) || a.dist[k] >= 0) continue; a.dist[k] = a.dist[c] + 1; _bq[t++] = k; } }
  for (let i = 0; i < t; i++) {
    const c = _bq[i], x = c % AW, y = (c - x) / AW; a.dx[c] = a.dy[c] = 0;
    if (i === 0 || sees(x, y, hx, hy)) continue;
    let bx = 0, by = 0, bd = a.dist[c];
    for (let qy = -1; qy <= 1; qy++) for (let qx = -1; qx <= 1; qx++) { if (!qx && !qy || solidAt(x + qx, y + qy) || solidAt(x + qx, y) || solidAt(x, y + qy)) continue; const d = a.dist[c + qy * AW + qx]; if (d >= 0 && d < bd) { bd = d; bx = qx; by = qy; } }
    const q = Math.hypot(bx, by) || 1; a.dx[c] = bx / q; a.dy[c] = by / q;
  }
}
// 敵の進む向き。見通せるなら null（まっすぐ自機へ）
function flowDir(x, y) { const tx = tileX(x), ty = tileY(y); if (tx < 0 || ty < 0 || tx >= AW || ty >= AH) return null; const c = ty * AW + tx; return ARENA.dx[c] || ARENA.dy[c] ? [ARENA.dx[c], ARENA.dy[c]] : null; }

function cageHero() {
  const n = pushOut(hero, hero.r - 1); if (!n) return;
  if (hero.inv <= 0 && hero.bar <= clock && !G.flags.won) { hurt(.07, G.T); hero.inv = Math.max(hero.inv, .9); burst(hero.x - n[0] * 10, hero.y - n[1] * 10, 6, 120); }
  hero.x += n[0] * 5; hero.y += n[1] * 5; hero.vx = n[0] * 90; hero.vy = n[1] * 90;
}
// 敵は、弾き飛ばされたり風で流されたりしてぶつかったときだけ傷つく
function cageFoe(e) {
  const fast = Math.hypot(e.kx, e.ky) > 45 || gim.wind > 0;
  if (e.boss) { const mx = (AW / 2 - 1) * TILE - e.r * .7, my = (AH / 2 - 1) * TILE - e.r * .7; e.x = clamp(e.x, -mx, mx); e.y = clamp(e.y, -my, my); return; } // ボスは場内のブロックを踏み越える
  if (!pushOut(e, Math.min(e.r * .8, 30)) || !fast || (e.spk || 0) > clock) return;
  e.spk = clock + .5; e.kx *= -.4; e.ky *= -.4; burst(e.x, e.y, 3, 110); progress('spike', 1); hit(e, S.A * 2.2, 0, 0, null, true);
}

/* ---------- 描画 ---------- */
const _blk = {};
function blockTile(z) {
  if (_blk[z]) return _blk[z];
  const c = newCanvas(20, 20), g = c.getContext('2d'), Z = ZONES[z], px = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const W = [1, 1, 3, 3, 5, 5]; // とげの幅（先端 → 根元）
  const spikes = (grow, a, b, cc) => { for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) { const w = W[k] + grow * 2, o = 2 + i * 6 + Math.floor((5 - W[k]) / 2) - grow, col = k < 2 ? a : k < 4 ? b : cc; px(col, o, k, w, 1); px(col, o, 19 - k, w, 1); px(col, k, o, 1, w); px(col, 19 - k, o, 1, w); } };
  spikes(1, '#140c22', '#140c22', '#140c22'); spikes(0, '#ffffff', '#d5deee', '#8f9dbb');
  px('#140c22', 5, 5, 10, 10); px('#48557a', 6, 6, 8, 8); px(Z.p, 7, 7, 6, 1); px('#5f6a8c', 7, 8, 6, 5); px('#ff5d57', 9, 9, 2, 2);
  return _blk[z] = c;
}
function drawArena(L, R, U, D) {
  const im = blockTile(ARENA.key), x0 = tileX(L), x1 = tileX(R), y0 = tileY(U), y1 = tileY(D);
  cx.fillStyle = '#0b0614';
  const W = AW / 2 * TILE, H = AH / 2 * TILE;
  if (L < -W) cx.fillRect(L - 80, U - 80, -W - L + 80, D - U + 160); if (R > W) cx.fillRect(W, U - 80, R - W + 80, D - U + 160);
  if (U < -H) cx.fillRect(L - 80, U - 80, R - L + 160, -H - U + 80); if (D > H) cx.fillRect(L - 80, H, R - L + 160, D - H + 80);
  for (let y = Math.max(0, y0); y <= Math.min(AH - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(AW - 1, x1); x++)
    if (ARENA.solid[y * AW + x]) cx.drawImage(im, (x - AW / 2) * TILE - 3, (y - AH / 2) * TILE - 3, TILE + 6, TILE + 6);
}
const _map = {};
function arenaMap(z) { // 行き先カードに出す間取り図
  if (_map[z]) return _map[z];
  const c = newCanvas(AW, AH), g = c.getContext('2d');
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) { g.fillStyle = layoutSolid(z, x, y) ? '#f4f7ff' : ZONES[z].c; g.fillRect(x, y, 1, 1); }
  g.fillStyle = '#c8f048'; g.fillRect(START[z][0], START[z][1], 1, 1);
  return _map[z] = c.toDataURL();
}
