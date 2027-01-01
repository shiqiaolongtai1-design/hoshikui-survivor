'use strict';
/* 地形ごとのギミックと、行き先の選択肢。
 * 仕掛けは GM に入り、自機のまわりに置かれて、離れると作り直される。 */
let GM = [];
const gim = { wind: 0, wa: 0, wt: 12, light: null, hot: 0 };
const zoneIdx = () => G.zone === undefined || G.zone === null ? G.sector % ZONES.length : G.zone;
const mut = id => G.mut === id;

function gimReset() { GM = []; gim.wind = 0; gim.wt = 12; gim.light = null; }

const GIM_SET = [
  { k: 'mush', n: 8, lo: 120, hi: 430, hp: 5 },
  { k: 'sand', n: 4, lo: 190, hi: 430, hp: 1 },
  { k: 'ice', n: 9, lo: 110, hi: 400, hp: 7 },
  { k: 'gas', n: 5, lo: 190, hi: 430, hp: 12 },
  { k: 'tower', n: 2, lo: 230, hi: 360, hp: 1 },
  null,
];
function gimPlace(c, first) {
  if (cageOn()) {
    const q = openSpot(first ? 90 : 130, c.k !== 'mush' && c.k !== 'ice'), gap = { mush: 62, ice: 84, sand: 200, gas: 200, tower: 260 }[c.k];
    if (!GM.some(g => Math.hypot(g.x - q[0], g.y - q[1]) < gap)) GM.push(gimNew(c, q[0], q[1]));
    return;
  }
  const a = rnd(TAU), d = first ? rnd(c.lo, c.hi) : rnd(Math.max(c.lo, 300), c.hi + 60);
  const x = hero.x + Math.cos(a) * d, y = hero.y + Math.sin(a) * d;
  const gap = c.k === 'mush' ? 70 : c.k === 'ice' ? 90 : 210;
  if (GM.some(g => Math.hypot(g.x - x, g.y - y) < gap)) return;
  GM.push(gimNew(c, x, y));
}
const gimNew = (c, x, y) => ({ k: c.k, x, y, hp: c.hp, t: 0, fuse: 0, r: { mush: 16, sand: 88, ice: 18, gas: 58, tower: 72 }[c.k] * (c.k === 'sand' && G.cage ? .8 : 1), burn: 0, own: 0, hack: 0, cd: rnd(1, 2), fl: 0 });

/* 自機の動き。氷の上では滑り、砂嵐では流され、流砂では足が鈍る */
function gimMove(dt, tx, ty) {
  const z = zoneIdx();
  if (z === 2) { const q = Math.min(1, dt * 4.2); hero.vx += (tx * 1.18 - hero.vx) * q; hero.vy += (ty * 1.18 - hero.vy) * q; }
  else { hero.vx = tx; hero.vy = ty; }
  let px = 0, py = 0, slow = 1;
  if (z === 1) {
    if (gim.wind > 0) { px = Math.cos(gim.wa) * 58; py = Math.sin(gim.wa) * 58; }
    for (const g of GM) { const dx = g.x - hero.x, dy = g.y - hero.y, d = Math.hypot(dx, dy); if (d < g.r) { slow = .6; px += dx / (d || 1) * 26; py += dy / (d || 1) * 26; } }
  }
  hero.vx *= slow; hero.vy *= slow;
  hero.x += (hero.vx + px) * dt; hero.y += (hero.vy + py) * dt;
}

/* 敵に当たった攻撃の近くにある仕掛けが反応する */
const IGNITE = { shot: 5, beam: 5, volt: 5 };
function gimHit(x, y, at, pad = 30) {
  for (const g of GM) {
    if (g.k === 'sand' || g.k === 'tower' || g.dead) continue;
    const r = g.r + pad; if ((g.x - x) ** 2 + (g.y - y) ** 2 > r * r) continue;
    g.fl = .08;
    if (g.k === 'mush') { if (!g.fuse && --g.hp <= 0) g.fuse = .35; }
    else if (g.k === 'ice') { if (--g.hp <= 0) iceBreak(g); }
    else if (g.k === 'gas' && !g.burn) { g.hp -= IGNITE[at] || .5; if (g.hp <= 0) { g.burn = 3.2; g.cd = 0; progress('gim', 1); Snd.play('boom'); } }
  }
}
function iceBreak(g) {
  g.dead = true; progress('gim', 1); burst(g.x, g.y, 12, 190); Snd.play('cut');
  FX.push({ ring: 150, x: g.x, y: g.y, t: .4, t0: .4, c: '#7deaf0' });
  near(g.x, g.y, 150, e => { if (!e.boss) e.frz = Math.max(e.frz, clock + (e.elite ? 1 : 2.4)); hit(e, S.A * 2, 0, 0, null, true); });
  for (let i = 0; i < 8 && B.length < MAX_B; i++) { const a = i / 8 * TAU; B.push({ k: 'shard', x: g.x, y: g.y, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, t: .8, dmg: S.A * 1.2, p: 3, r: 9, bid: uid++ }); }
}
function mushBoom(g) {
  g.dead = true; shake = Math.max(shake, 4); Snd.play('boom');
  FX.push({ ring: 125, x: g.x, y: g.y, t: .35, t0: .35, c: '#7de0a8' }); burst(g.x, g.y, 10, 200);
  let n = 0; near(g.x, g.y, 118, (e, dx, dy) => { const d = Math.hypot(dx, dy) || 1; n++; const kb = G.cage ? 460 : 120; hit(e, S.A * 6, dx / d * kb, dy / d * kb, null, true); });
  if (n) progress('gim', n);
  for (const o of GM) if (o !== g && o.k === 'mush' && !o.dead && !o.fuse && Math.hypot(o.x - g.x, o.y - g.y) < 165) o.fuse = .22;
}
// 敵が受けるダメージの補正
function gimDmg(e) {
  const z = zoneIdx();
  if (z === 1) return e.sunk > clock ? 1.6 : 1;
  if (z === 5) return gim.hot ? 1.35 : 1;
  return 1;
}
// 仕掛けによる継続ダメージ。これだけでは力尽きない
function drain(v) { if (G.flags.won || hero.bar > clock) return; G.hp = Math.max(Math.min(G.hp, .04), G.hp - v * (1 - S.guard)); gim.pain = .15; }

function gimUpdate(dt) {
  const z = zoneIdx(), c = GIM_SET[z];
  gim.pain = (gim.pain || 0) - dt;
  if (c) {
    const first = !GM.length && !gim.init; gim.init = true;
    if (first) for (let i = 0; i < 40 && GM.length < c.n; i++) gimPlace(c, true);
    else if (GM.length < c.n && rnd() < dt * 1.5) gimPlace(c, false);
  }
  if (z === 1) { // 砂嵐：凪 → 予告 → 嵐
    gim.wt -= dt;
    if (gim.wind > 0) {
      gim.wind -= dt; const wx = Math.cos(gim.wa), wy = Math.sin(gim.wa);
      for (const e of E) if (!e.boss) { e.x += wx * 74 * dt; e.y += wy * 74 * dt; }
      for (const b of EB) { b.x += wx * 55 * dt; b.y += wy * 55 * dt; }
      for (const g of GEM) if (!g.pull) { g.x += wx * 40 * dt; g.y += wy * 40 * dt; }
    } else if (gim.wt <= 0) { gim.wind = 9; gim.wt = 9 + rnd(13, 18); }
    else if (gim.wt < 2 && !gim.told) { gim.told = true; gim.wa = rnd(TAU); UI.banner('elite', '砂嵐', '風が強まる', '矢印の方向へ全員が流される'); }
    if (gim.wind > 0) gim.told = false;
  }
  if (z === 5) { // 動く光
    let l = gim.light;
    if (!l) l = gim.light = { x: hero.x, y: hero.y, a: rnd(TAU), r: 175, n: 4 };
    l.n -= dt; if (l.n <= 0) { l.n = rnd(4, 8); l.a += rnd(-1.5, 1.5); }
    l.x += Math.cos(l.a) * 40 * dt; l.y += Math.sin(l.a) * 40 * dt; l.r = 172 + Math.sin(clock * .7) * 22;
    if (cageOn()) { const mx = (AW / 2 - 3) * TILE, my = (AH / 2 - 3) * TILE; if (Math.abs(l.x) > mx || Math.abs(l.y) > my) { l.a = Math.atan2(-l.y, -l.x) + rnd(-.5, .5); l.x = clamp(l.x, -mx, mx); l.y = clamp(l.y, -my, my); } }
    const d = Math.hypot(l.x - hero.x, l.y - hero.y);
    if (d > 520 && !G.cage) { const a = Math.atan2(l.y - hero.y, l.x - hero.x); l.x = hero.x + Math.cos(a) * 330; l.y = hero.y + Math.sin(a) * 330; }
    gim.hot = d < l.r;
    if (gim.hot) progress('gim', dt); else drain(.014 * dt);
  } else gim.hot = false;

  for (const g of GM) {
    g.t += dt; g.fl -= dt;
    const d = Math.hypot(g.x - hero.x, g.y - hero.y);
    if (d > 760 && !G.cage) { g.dead = true; continue; }
    if (g.k === 'mush') {
      if (d < g.r + 12 && !g.fuse) g.fuse = .6;
      if (g.fuse) { g.fuse -= dt; if (g.fuse <= 0) mushBoom(g); }
    } else if (g.k === 'sand') {
      near(g.x, g.y, g.r - 14, (e, dx, dy) => { if (e.boss) return; e.sunk = clock + .15; const q = Math.hypot(dx, dy) || 1, p = Math.min(q, 34 * dt); e.x -= dx / q * p; e.y -= dy / q * p; });
    } else if (g.k === 'gas') {
      if (g.burn) {
        g.burn -= dt; g.cd -= dt;
        if (g.cd <= 0) { g.cd = .25; near(g.x, g.y, g.r, e => { hit(e, S.A * 1.3, 0, 0, null, true); }); }
        if (d < g.r) drain(.07 * dt);
        if (g.burn <= 0) g.dead = true;
      } else { g.r = Math.min(112, g.r + dt * 3.2); if (d < g.r - 6) drain(.04 * dt); }
    } else if (g.k === 'tower') {
      g.cd -= dt;
      if (g.own > 0) {
        g.own -= dt;
        if (g.cd <= 0) { g.cd = .2; let t = null, bd = 380 * 380; for (const e of E) { const q = (e.x - g.x) ** 2 + (e.y - g.y) ** 2; if (!e.dead && q < bd) { bd = q; t = e; } } if (t && B.length < MAX_B) { const a = Math.atan2(t.y - g.y + 22, t.x - g.x); B.push({ k: 'shot', x: g.x, y: g.y - 22, vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, t: .8, dmg: S.A * 1, p: 2, r: 7, bid: uid++ }); } }
        if (g.own <= 0) { g.dead = true; FX.push({ ring: 150, x: g.x, y: g.y, t: .4, t0: .4, c: '#ffb35c' }); explode(g.x, g.y, 150, S.A * 6); shake = Math.max(shake, 5); Snd.play('boom'); }
      } else {
        if (d < g.r) { g.hack += dt / 3; if (g.hack >= 1) { g.own = 25; g.cd = 0; progress('gim', 1); Snd.play('item'); FX.push({ ring: 90, x: g.x, y: g.y, t: .4, t0: .4, c: '#c8f048' }); } }
        else g.hack = Math.max(0, g.hack - dt / 4);
        if (g.cd <= 0 && d < 400 && d > g.r * .7) { g.cd = 1.7; const a = Math.atan2(hero.y - g.y + 22, hero.x - g.x); shoot({ x: g.x, y: g.y - 22, atk: .06, al: G.T }, a, 150, 6); }
      }
    }
  }
  compact(GM, g => !g.dead);
}

/* ---------- 描画 ---------- */
function gimUnder(L, Rt, U, D) {
  for (const g of GM) {
    if (g.x < L - 100 || g.x > Rt + 100 || g.y < U - 100 || g.y > D + 100) continue;
    if (g.k === 'sand') {
      cx.fillStyle = 'rgba(40,16,20,.5)'; dot(g.x, g.y, g.r); cx.lineWidth = 4;
      for (let i = 0; i < 3; i++) { const s0 = clock * (1.2 + i * .4) + i * 2; cx.strokeStyle = i % 2 ? '#8a4a44' : '#b8735a'; cx.beginPath(); cx.arc(g.x, g.y, g.r * (.3 + i * .28), s0, s0 + 4.2); cx.stroke(); }
    } else if (g.k === 'gas') {
      cx.fillStyle = g.burn ? 'rgba(255,120,40,.45)' : 'rgba(190,210,50,.32)'; dot(g.x, g.y, g.r);
      cx.strokeStyle = g.burn ? '#ffcf4d' : '#d8ea5a'; cx.lineWidth = 2; cx.setLineDash([7, 6]); cx.beginPath(); cx.arc(g.x, g.y, g.r, 0, TAU); cx.stroke(); cx.setLineDash([]);
      for (let i = 0; i < 7; i++) { const a = i * 2.4 + g.x, q = g.r * (.25 + (i * 37 % 60) / 100), y = g.y + Math.sin(a) * q - ((clock * (g.burn ? 60 : 14) + i * 9) % 22); cx.fillStyle = g.burn ? (i % 2 ? '#ff8a3c' : '#ffe14d') : '#eaff8a'; const w = g.burn ? 7 : 4; cx.fillRect(g.x + Math.cos(a) * q, y, w, w); }
    } else if (g.k === 'tower') {
      const c = g.own > 0 ? '#c8f048' : '#ff5d57';
      cx.strokeStyle = c; cx.lineWidth = 2; cx.setLineDash([8, 6]); cx.beginPath(); cx.arc(g.x, g.y, g.r, 0, TAU); cx.stroke(); cx.setLineDash([]);
      const v = g.own > 0 ? g.own / 25 : g.hack; if (v > 0) { cx.strokeStyle = '#c8f048'; cx.lineWidth = 6; cx.beginPath(); cx.arc(g.x, g.y, g.r, -Math.PI / 2, -Math.PI / 2 + v * TAU); cx.stroke(); }
    }
  }
}
function gimSprites() {
  for (const g of GM) {
    const s = g.k === 'mush' ? _spr.mush : g.k === 'ice' ? _spr.icecry : g.k === 'tower' ? _spr[g.own > 0 ? 'towerOn' : 'tower'] : null; if (!s) continue;
    const h = g.k === 'mush' ? 34 : g.k === 'ice' ? 46 : 58, p = g.fuse ? 1 + Math.sin(clock * 40) * .12 : 1;
    cx.fillStyle = 'rgba(10,5,20,.35)'; cx.beginPath(); cx.ellipse(g.x, g.y + 3, h * .36, h * .13, 0, 0, TAU); cx.fill();
    put(g.fl > 0 || (g.fuse && Math.sin(clock * 40) > .3) ? sprite(g.k === 'ice' ? 'icecry' : g.k, 0, true) : s, g.x, g.y + 5, h * p);
  }
}
function gimOver(w, h, ox, oy) {
  const z = zoneIdx();
  if (z === 1 && (gim.wind > 0 || gim.wt < 2)) {
    const a = gim.wa, c = Math.cos(a), q = Math.sin(a), on = gim.wind > 0;
    if (on) { cx.fillStyle = 'rgba(200,120,80,.13)'; cx.fillRect(-ox, -oy, w, h); cx.strokeStyle = 'rgba(255,210,170,.5)'; cx.lineWidth = 2; for (let i = 0; i < 26; i++) { const t = (clock * 420 + i * 97) % (w + h), b = (i * 61) % (w + h) - (w + h) / 2, x = hero.x + c * (t - (w + h) / 2) - q * b, y = hero.y + q * (t - (w + h) / 2) + c * b; line(x, y, x + c * 26, y + q * 26); } }
    cx.save(); cx.translate(hero.x + c * 62, hero.y + q * 62); cx.rotate(a); cx.fillStyle = '#140c22'; tri(15); cx.fillStyle = on || Math.sin(clock * 14) > 0 ? '#ffb35c' : '#8a4a44'; tri(11); cx.restore();
  }
  if (z === 5 && gim.light) {
    const l = gim.light; cx.fillStyle = gim.hot ? 'rgba(6,2,14,.55)' : 'rgba(6,2,14,.66)';
    cx.beginPath(); cx.rect(-ox - 20, -oy - 20, w + 40, h + 40); cx.arc(l.x, l.y, l.r, 0, TAU, true); cx.fill();
    cx.strokeStyle = '#ffe9a8'; cx.lineWidth = 3; cx.beginPath(); cx.arc(l.x, l.y, l.r, 0, TAU); cx.stroke();
    if (!gim.hot) { const a = Math.atan2(l.y - hero.y, l.x - hero.x); cx.save(); cx.translate(hero.x + Math.cos(a) * 54, hero.y + Math.sin(a) * 54); cx.rotate(a); cx.fillStyle = '#140c22'; tri(15); cx.fillStyle = '#ffe14d'; tri(11); cx.restore(); }
  }
  if (gim.pain > 0) { cx.strokeStyle = 'rgba(255,93,87,.75)'; cx.lineWidth = 10; cx.strokeRect(-ox + 2, -oy + 2, w - 4, h - 4); }
}

/* ---------- 行き先の選択 ---------- */
function rollRoutes() {
  // まだ行っていない地形を先に出す。2周目からは直前と同じ地形だけ避ける
  const all = ZONES.map((_, i) => i).filter(i => i !== zoneIdx()).sort(() => rnd() - .5), seen = G.seen || [];
  const zs = [...all.filter(i => !seen.includes(i) && i !== zoneIdx()), ...all.filter(i => seen.includes(i))].slice(0, 3);
  const ms = Object.keys(MUTS).sort(() => rnd() - .5), bs = Object.keys(BONUS).sort(() => rnd() - .5);
  const cages = [true, false, rnd() < .5].sort(() => rnd() - .5); // 無限に動ける版と、とげに囲まれた版を必ず1つずつ出す
  return zs.map((z, k) => {
    const m = k === 0 || G.sector < 1 ? null : ms[k], r = { zone: z, cage: cages[k], mut: m, bonus: k === 0 && G.sector >= 1 ? null : bs[k] };
    if (m === 'storm') { const at = Object.keys(ATTRS).sort(() => rnd() - .5); r.up = at[0]; r.down = at[1]; }
    return r;
  });
}
function takeRoute(r) {
  Object.assign(G, { zone: r.zone, cage: !!r.cage, mut: r.mut || null, bonus: r.bonus || null, mutUp: r.up || null, mutDown: r.down || null });
  if (r.bonus === 'coin') G.coins += 15;
  if (r.bonus === 'rank') { for (const i of G.items) i.r++; recompute(); }
  if (r.bonus === 'card') G.queue.push('bonus', 'bonus');
  G.goals = G.goals.filter(g => g.k !== 'gim' && g.k !== 'spike');
}
const mutText = (m, up, down) => m === 'storm' ? `${ATTRS[up].n}の威力が1.5倍、${ATTRS[down].n}は0.6倍` : MUTS[m].d;
