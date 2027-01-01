'use strict';
const SAVE_KEY = 'hoshikui-save-v2', OLD_SAVE_KEY = 'hoshikui-save-v1';
const MAX_E = 320, MAX_B = 260, MAX_EB = 140, MAX_GEM = 220, MAX_FX = 260, MAX_POP = 46;
const TAU = Math.PI * 2;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* G = 進行状況。P（戦闘力）と T（敵の脅威度）は対数 */
let G = null;
let AL = []; // 味方が出した攻撃（ブラックホール・隕石・回転光線）
let hero, E, B, EB, GEM, FX, POP, ZN, BOLT, PICK;
let view = { w: 390, h: 700, s: 1, dpr: 1 };
let shake = 0, camX = 0, camY = 0, clock = 0, uid = 1;
const input = { x: 0, y: 0 };

function newGame() {
  G = {
    mode: 'title', sector: 0, wave: 0, t: 0, T: 0, P: 0, sx: 0, rb: 0, items: [], gems: 0,
    goals: [], goalN: 0, rec: {}, bossN: 0, hp: 1, kills: 0, time: 0, deaths: 0, queue: [], flags: {},
    pot: { card: .06, up: .03, gacha: 0 }, // まだ取り出していない成長（桁数）
    zone: 0, cage: false, mut: null, bonus: null, mutUp: null, mutDown: null, seen: [0],
    coins: 10, sk: {}, ar: {}, eqS: [], eqA: {}, // スターガチャの持ち物
  };
  G.items.push({ id: 'blaster', r: 0, lv: 1 });
  recompute();
  resetField();
}
function resetField() {
  hero = { x: 0, y: 0, vx: 0, vy: 0, face: 1, inv: 0, lastHurt: -99, bob: 0, cds: {}, ang: 0, r: 11, sk: {}, od: 0, bar: 0, drone: 0, dcd: 0 };
  AL = []; gimReset(); gim.init = false;
  E = []; B = []; EB = []; GEM = []; FX = []; POP = []; ZN = []; BOLT = []; PICK = [];
  syncArena(true);
}

/* ---------- 戦闘力の集計（アイテムが変わったときだけ計算する） ---------- */
const S = { A: 1, form: {}, rate: 1, speed: 150, mag: 60, regen: .004, guard: 0, crit: .05, dmg: 1, cdr: 1, set: null, haste: 1, size: 1 };
function formOf(r, lv) { return Math.min(6, 1 + Math.min(4, rarTier(r)) + Math.floor((lv - 1) / 5)); }
function form(it) { return formOf(it.r, it.lv); }
function item(id) { return G.items.find(i => i.id === id); }
function recompute() {
  const P = G.P;
  // 桁の付け替え：戦闘で使う数がいつも小さくなるように基準をずらす
  const sx = Math.max(0, Math.floor((P - 1) / 4) * 4);
  if (sx !== G.sx) {
    const k = Math.pow(10, G.sx - sx);
    if (E) { for (const e of E) { e.hp *= k; e.mhp *= k; } for (const b of B) b.dmg *= k; }
    G.sx = sx;
  }
  S.A = Math.pow(10, P - sx);
  S.form = {};
  for (const i of G.items) S.form[i.id] = form(i);
  const f = id => S.form[id] || 0;
  const boost = id => { const i = item(id); return i ? boostOf(id, i.r, i.lv) : 0; };
  S.haste = 1 + boost('chrono'); // 武器とスキルの両方に効く
  S.size = 1 + boost('giga');
  S.rate = S.haste;
  S.speed = 150 * (1 + f('boots') * .07);
  S.mag = 62 + f('magnet') * 42;
  S.regen = .004 + f('nano') * .0045;
  S.guard = f('armor') * .075;
  S.crit = .05 + f('lens') * .06;
  // アーマー：戦闘力には含めず、割合で効く
  const sum = { van: 0, gua: 0, sco: 0 }, cnt = { van: 0, gua: 0, sco: 0 };
  for (const part in G.eqA) { const id = G.eqA[part]; if (!G.ar[id]) continue; const sr = ARMORS[id].sr; sum[sr] += armorVal(id, G.ar[id]); cnt[sr]++; }
  S.set = Object.keys(cnt).find(k => cnt[k] === 4) || null;
  S.dmg = 1 + sum.van / 100;
  S.guard = 1 - (1 - S.guard) * (1 - sum.gua / 100);
  S.speed *= 1 + sum.sco / 100;
  S.cdr = 1 - sum.sco / 100;
  if (S.set === 'van') S.rate *= 1.25;
  S.val = {};
  // 戦闘力は全体で1つ。武器はレベルと進化に応じてそれを分け合い、種類が多いと少しだけ得をする
  const ws = G.items.filter(i => ITEMS[i.id].w), wt = i => (1 + (i.lv - 1) * .06) * (i.evo ? 1.4 : 1), sumW = ws.reduce((a, i) => a + wt(i), 0);
  for (const i of ws) S.val[i.id] = S.A * wt(i) / sumW * Math.pow(ws.length, .25);
}
// 強くなると敵もすぐ追いかけてくる（残りはウェーブの切れ目で埋まる）
function gainPower(lg, fn) {
  G.P += lg; if (fn) fn(); recompute();
  G.T += .72 * lg;
  return lg;
}
// ためた成長を取り出す
function draw_(kind, part) { const v = G.pot[kind] * Math.min(1, part); G.pot[kind] -= v; return v; }
const progressU = () => G.sector + G.wave / WAVES; // 進み具合（セクター数）
function difficulty() {
  const u = progressU();
  // 進化・★・レア度は戦闘力の数字に出にくい強さなので、そのぶんの敵の伸びをここで足す（効果より小さめ）
  const ws = G.items.filter(i => ITEMS[i.id].w), evo = ws.filter(i => i.evo).length / Math.max(1, ws.length), tier = ws.reduce((a, i) => a + Math.min(4, rarTier(i.r)), 0) / Math.max(1, ws.length);
  const stars = [G.sk, G.ar].reduce((s, b) => s + Object.values(b).reduce((x, y) => x + y, 0), 0);
  return DIFF.base + DIFF.ramp * (1 - Math.exp(-u / DIFF.len)) + DIFF.evo * evo + DIFF.tier * tier + DIFF.star * Math.min(1, stars / 200);
}
const DIFF = { base: -.35, ramp: .1, len: 3, evo: .08, tier: .03, star: .2 };

/* ---------- 進行 ---------- */
function startWave(retry) {
  syncArena();
  G.t = 0; G.flags = {};
  if (!retry) G.T += .7 * (G.P + difficulty() - G.T);
  if (!isBossWave(G.wave)) {
    const id = headline(G.sector, G.wave), r = G.rec[id];
    G.flags.head = id;
    G.flags.delay = G.sector === 0 && G.wave === 0 ? .5 : 6;
    if (r && r.sector !== G.sector) G.flags.back = { lg: r.first || r.lg };
  } else { Snd.play('warn'); }
  while (G.goals.length < 2) addGoal();
  if (!retry) save();
  UI.wave();
}
function foeGen(id) { return G.rec[id] ? G.rec[id].gen : 0; }
function introduce(id) {
  // 主役の登場。前に倒した敵なら世代を1つ上げて再登場させる
  const back = G.flags.back, seen = !!G.rec[id] && !back, r = G.rec[id] || (G.rec[id] = { gen: 0, sector: G.sector, lg: 0, kills: 0 });
  if (back) { r.gen++; r.sector = G.sector; }
  G.flags.live = true;
  const f = FOES[id], lg = r.first = foeHpLog(f, r.gen);
  UI.banner(back ? 'warn' : 'new', back ? '再来！' : seen ? '群れが接近' : '新種を確認', f.n + genName(r.gen),
    (back ? `HP ${fmtLog(lg)}（前回登場時の ${fmtLog(Math.max(0, lg - back.lg))}倍）` : `HP ${fmtLog(lg)}`), f);
  if (back) Snd.play('warn');
  const n = back ? 14 : 8;
  for (let i = 0; i < n; i++) spawn(id, { a: i / n * TAU });
}
function foeHpLog(f, gen, mul = 1) { return G.T + Math.log10(1.15 * f.hp * mul * (1 + .05 * Math.min(gen, 8))); }

function spawn(id, o = {}) {
  if (E.length >= MAX_E && !o.boss) return null;
  const f = o.mid ? midFoe(id) : o.boss ? BOSSES[id] : FOES[id];
  const gen = o.boss ? o.gen : foeGen(id);
  const R = Math.hypot(view.w, view.h) / 2 + 40 + (o.boss ? 0 : rnd(50));
  const a = o.a === undefined ? rnd(TAU) : o.a;
  const gi = mut('giant') && !o.boss && !o.mini ? 1 : 0, tw = o.boss && mut('twin') ? .62 : 1;
  const big = (o.elite ? 1.9 : 1 + Math.min(.4, gen * .08)) * (gi ? 1.35 : o.mini ? .62 : 1);
  const lg = foeHpLog(f, gen, (o.elite ? 26 : 1) * (gi ? 1.9 : o.mini ? .3 : 1) * tw);
  const hp = Math.pow(10, lg - G.sx);
  if (cageOn()) { const p = o.x !== undefined ? openNear(o.x, o.y) : openSpot(o.boss ? 260 : 185); if (o.x === undefined || wallAt(o.x, o.y)) { o.x = p[0] + rnd(-12, 12); o.y = p[1] + rnd(-12, 12); } o.born = clock + (o.boss ? .1 : .7); }
  const e = {
    id, f, gen, hp, mhp: hp, lg, al: G.T, atk: f.atk * (o.elite ? 1.6 : 1) * (1 + .03 * Math.min(gen, 8)),
    x: o.x !== undefined ? o.x : hero.x + Math.cos(a) * R, y: o.y !== undefined ? o.y : hero.y + Math.sin(a) * R,
    r: f.r * big, h: f.h * big, sp: f.sp * (o.elite ? .85 : 1) * (mut('rush') && !o.boss ? 1.22 : o.mini ? 1.2 : 1) * rnd(.9, 1.1), mini: !!o.mini, born: o.born || 0, sunk: 0, bq: rnd(3, 9), kx: 0, ky: 0, fl: 0, ph: rnd(TAU),
    cd: rnd(1, 3), st: 0, cs: 0, cc: 0, cl: 0, frz: 0, bid: 0, elite: !!o.elite, boss: !!o.boss, mid: !!o.mid, dead: false, slow: 0, face: 1,
  };
  E.push(e);
  return e;
}
// 中ボス：いつもの敵の巨大な個体。ボスと同じ攻撃をしてくる
function midFoe(id) { const f = FOES[id]; return { ...f, n: '巨大' + f.n, hp: 92, atk: .14, sp: 50, r: f.r * 2.5, h: f.h * 2.7, pat: ['charge', 'ring', 'summon'] }; }
function spawnBoss() {
  const twin = (id, o) => { if (mut('twin')) { const b = spawn(id, { ...o, a: Math.PI / 2 }); b.pi = 1; b.cd = 3.6; } };
  if (G.wave === MID) {
    const id = headline(G.sector, MID - 1 - G.sector % 3), e = spawn(id, { boss: true, mid: true, gen: foeGen(id), a: -Math.PI / 2 });
    e.pi = 0; e.cd = 2.4; G.flags.boss = e; Snd.boss = true; twin(id, { boss: true, mid: true, gen: foeGen(id) });
    UI.banner('warn', '中ボス出現', e.f.n + genName(e.gen), 'HP ' + fmtLog(e.lg), e.f); Snd.play('warn');
    return;
  }
  const id = BOSS_IDS[G.bossN % BOSS_IDS.length], gen = Math.floor(G.bossN / BOSS_IDS.length);
  const e = spawn(id, { boss: true, gen, a: -Math.PI / 2 });
  e.pi = 0; e.cd = 2.4;
  G.flags.boss = e; Snd.boss = true; twin(id, { boss: true, gen });
  const r = G.rec[id];
  UI.banner('warn', r ? 'ボス再来！' : 'ボス出現', BOSSES[id].n + genName(gen), 'HP ' + fmtLog(e.lg) + (r ? `（前回の ${fmtLog(Math.max(0, e.lg - r.lg))}倍）` : ''), e.f);
  Snd.play('warn');
}

function director(dt) {
  G.t += dt;
  const w = progressU(), isBoss = isBossWave(G.wave);
  const F = G.flags;
  if (isBoss) {
    if (!F.boss && G.t > 2.5) spawnBoss();
    if (F.midWon) { F.midWon -= dt; if (F.midWon <= 0) { G.wave++; startWave(); return; } }
  } else {
    if (!F.live && G.t >= F.delay) introduce(F.head);
    if (!F.elite && G.t > (mut('hunt') ? 15 + 30 * (F.en || 0) : 45)) {
      F.en = (F.en || 0) + 1; F.elite = F.en >= (mut('hunt') ? 3 : 1);
      spawn(F.head, { elite: true });
      UI.banner('elite', '指名手配', FOES[F.head].n + genName(foeGen(F.head)) + '・大型個体', '倒すとクリスタルの箱とコインを落とす');
    }
    if (G.t >= WAVE_TIME) { G.wave++; startWave(); return; }
  }
  const cap = Math.round((isBoss ? 46 : Math.min(240, 50 + w * 16)) * (G.cage ? .5 : 1)); // 狭い場内では数を減らす
  let rate = isBoss ? 2.2 : Math.min(12, 2.6 + w * .8);
  if (E.length < cap * .3) rate *= 2;
  if (mut('giant')) rate *= .58;
  if (G.cage) rate *= .72;
  F.acc = (F.acc || 0) + rate * dt;
  while (F.acc >= 1) {
    F.acc--;
    if (E.length >= cap) continue;
    const pool = [];
    if (F.live && !isBoss) pool.push(F.head, F.head, F.head);
    // 前座：直前までに登場した敵
    for (let k = 1, s = G.sector, v = G.wave - 1; k <= 2 && s >= 0; v--) {
      if (v < 0) { s--; v = WAVES - 1; continue; }
      if (isBossWave(v)) continue;
      pool.push(headline(s, v)); k++;
    }
    if (pool.length) { const id = pick(pool); spawn(id); F.acc -= Math.max(0, Math.sqrt(FOES[id].hp) - 1); } // 硬い敵ほど数を減らす
  }
}

/* ---------- 目標 ---------- */
const GOAL_TYPES = {
  kill:  { n: g => `敵を${g.need}体倒す`, need: () => goalNeed(1400, 4000) },
  gem:   { n: g => `クリスタルを${g.need}個集める`, need: () => goalNeed(1200, 3600) },
  safe:  { n: g => `${g.need}秒間ダメージを受けない`, need: () => Math.round((100 + 50 * goalK()) * warm()) },
  move:  { n: g => `${g.need}m 探索する`, need: () => goalNeed(2600, 3000) },
  spike: { n: g => `敵をとげに${g.need}回ぶつける`, need: () => Math.max(4, Math.round(goalNeed(25, 60) * (zoneIdx() === 1 ? 5 : 1))) },
  gim:   { n: g => ZONES[g.z].gl.replace('%', g.need), need: () => Math.max(1, Math.round(ZONES[zoneIdx()].gn * (.5 + .5 * goalK()) * warm())) },
  head:  { n: g => `${FOES[g.id].n}を${g.need}体倒す`, need: () => goalNeed(500, 1100) },
};
const goalK = () => Math.min(1, progressU() / 12);
const warm = () => Math.min(1, .07 + G.goalN * .045); // 最初の20個ほどは早く達成できる
const goalNeed = (a, b) => Math.round((a + (b - a) * goalK()) * warm() * rnd(.85, 1.15) / 5) * 5;
function addGoal() {
  const have = G.goals.map(g => g.k);
  let ks = Object.keys(GOAL_TYPES).filter(k => !have.includes(k) && (k !== 'head' || !isBossWave(G.wave)) && (k !== 'spike' || G.cage));
  const k = have.includes('kill') || have.includes('head') ? (ks.includes('gim') && (G.goalN === 1 || rnd() < .5) ? 'gim' : pick(ks.filter(k => k !== 'kill' && k !== 'head'))) : (G.goalN && ks.includes('head') && rnd() < .4 ? 'head' : 'kill');
  const g = { k, need: G.goalN === 0 ? 14 : GOAL_TYPES[k].need(), v: 0 };
  if (k === 'head') g.id = headline(G.sector, G.wave);
  if (k === 'gim') g.z = zoneIdx();
  G.goalN++;
  G.goals.push(g);
}
function progress(k, n, id) {
  for (const g of G.goals) if (g.k === k && !g.done && (k !== 'head' || g.id === id)) {
    g.v = k === 'safe' && n < 0 ? 0 : g.v + n;
    if (g.v >= g.need) { g.done = true; G.coins += COIN.goal; G.queue.push('goal'); }
  }
}

/* ---------- 報酬・強化 ---------- */
function rollCards() {
  const own = G.items.filter(() => true).sort(() => rnd() - .5);
  const fresh = Object.keys(ITEMS).filter(id => !item(id)).sort(() => rnd() - .5);
  const nW = G.items.filter(i => ITEMS[i.id].w).length;
  if (nW < 3) fresh.sort((a, b) => ITEMS[b].w - ITEMS[a].w);
  const room = SLOTS - G.items.length, out = [];
  const nf = room <= 0 ? 0 : Math.min(fresh.length, own.length < 3 ? 2 : (rnd() < .5 ? 2 : 1), 3);
  for (let i = 0; i < nf; i++) out.push({ id: fresh[i], isNew: true });
  for (const i of own) if (out.length < 3) out.push({ id: i.id });
  while (out.length < 3 && room > 0 && fresh[out.length]) out.push({ id: fresh[out.length], isNew: true });
  for (const c of out) c.big = rnd() < .1;
  return out;
}
function cardGain(c) { return G.pot.card * (c.big ? 1 : .6); } // 増える桁数
function takeCard(c) {
  return gainPower(draw_('card', c.big ? 1 : .6), () => {
    const it = item(c.id);
    if (it) it.lv += c.big ? 5 : 3;
    else G.items.push({ id: c.id, r: G.rb, lv: c.big ? 3 : 1 });
  });
}
function upCost(it) { return Math.round((90 + it.lv * 30) * (1 + 1.2 * goalK())); }
// 強化は、使ったクリスタルの割合だけ、たまっている成長を取り出す
function upGain(cost) { return G.gems > 0 ? G.pot.up * Math.min(1, cost / G.gems) : 0; }
function enhance(it) {
  const c = upCost(it); if (G.gems < c) return false;
  const part = c / G.gems; G.gems -= c;
  gainPower(draw_('up', part), () => { it.lv++; });
  return true;
}
function enhanceAll() {
  let n = 0;
  for (;;) {
    const it = G.items.reduce((a, b) => upCost(b) < upCost(a) ? b : a);
    if (!enhance(it)) return n;
    n++;
  }
}
function canEnhance() { return G.items.some(i => G.gems >= upCost(i)); }

/* ---------- 上位武器への進化 ---------- */
const evoReady = it => !!ITEMS[it.id].w && !it.evo && it.lv >= EVO_LV;
function canEvolve(it) { return evoReady(it) && G.gems >= EVO_COST; }
function evolve(it) {
  if (!canEvolve(it)) return false;
  const part = EVO_COST / G.gems; G.gems -= EVO_COST;
  gainPower(draw_('up', part), () => { it.evo = true; });
  return true;
}

/* ---------- スターガチャ ---------- */
function pull(kind, n) { // kind: 'sk' スキル / 'ar' アーマー
  const cost = n === 10 ? PULL10 : PULL1;
  if (G.coins < cost) return null;
  G.coins -= cost;
  const ids = Object.keys(kind === 'sk' ? SKILLS : ARMORS), bag = G[kind], out = [];
  for (let k = 0; k < n; k++) {
    const id = pick(ids);
    let r = rnd(), gr = GRADES[GRADES.length - 1];
    for (const q of GRADES) { r -= q.p; if (r <= 0) { gr = q; break; } }
    if (n === 10 && k === 9 && gr.star === 1 && !out.some(o => o.gr.star > 1)) gr = GRADES[1]; // 10連は銀以上を1つ保証
    const was = bag[id] || 0, now = Math.min(MAX_STAR, was + gr.star), over = was + gr.star - now;
    bag[id] = now;
    const bonus = over ? gainPower(draw_('card', .1 * over)) : 0; // ★10を超えたぶん
    if (!was) { // 空きがあれば自動で装備
      if (kind === 'sk') { if (G.eqS.length < SK_SLOTS) G.eqS.push(id); }
      else if (!G.eqA[ARMORS[id].part]) G.eqA[ARMORS[id].part] = id;
    }
    out.push({ id, gr, was, now, over, bonus });
  }
  recompute(); save();
  return out;
}
function equipSkill(id) {
  if (!G.sk[id]) return;
  const k = G.eqS.indexOf(id);
  if (k >= 0) G.eqS.splice(k, 1); else { if (G.eqS.length >= SK_SLOTS) G.eqS.shift(); G.eqS.push(id); }
}
function equipArmor(id) { if (!G.ar[id]) return; const p = ARMORS[id].part; if (G.eqA[p] === id) delete G.eqA[p]; else G.eqA[p] = id; recompute(); }

/* ---------- 圧縮ガチャ：合計の戦闘力はそのまま、少数の上位アイテムに作り直す ---------- */
// u は、セクター中にためた成長を何倍で取り出すか（平均すると1倍）
const ROLLS = [
  { p: .62, up: 1, u: .7,  n: '圧縮成功' },
  { p: .28, up: 2, u: 1.35, n: '大成功' },
  { p: .10, up: 3, u: 1.9, n: '超圧縮' },
];
function gacha(keepId) {
  const old = G.items, before = G.P, n = Math.min(3, old.length);
  const bag = old.map(i => ({ i, w: (1 + i.lv) * (i.evo ? 2 : 1) }));
  const got = [];
  const take = f => {
    const c = bag.filter(f); if (!c.length) return;
    let r = rnd(c.reduce((s, b) => s + b.w, 0)), b = c[0];
    for (const q of c) { r -= q.w; if (r <= 0) { b = q; break; } }
    bag.splice(bag.indexOf(b), 1); got.push(b.i);
  };
  if (keepId) take(b => b.i.id === keepId);
  while (got.length < n) take(got.filter(i => ITEMS[i.id].w).length < Math.min(2, n) ? b => ITEMS[b.i.id].w : () => true);
  const maxR = Math.max(G.rb, ...old.map(i => i.r));
  const res = got.map(i => {
    let r = rnd(), roll = ROLLS[0];
    for (const q of ROLLS) { r -= q.p; if (r <= 0) { roll = q; break; } }
    return { id: i.id, evo: i.evo, roll, r: G.rb + roll.up };
  });
  const pot = draw_('gacha', 1), lg = pot * res.reduce((a, q) => a + q.roll.u, 0) / res.length;
  gainPower(lg, () => { G.items = res.map(q => ({ id: q.id, evo: q.evo, r: Math.max(q.r, maxR), lv: 1 })); });
  G.rb++;
  return { before, after: G.P, pot, res: G.items.map((it, k) => ({ ...it, roll: res[k].roll })), old };
}
function nextSector(route) {
  G.sector++; G.wave = 0; G.hp = 1; Snd.boss = false;
  for (const g of GEM) G.gems += g.v; for (const p of PICK) if (p.k === 'box') G.queue.push('box'); // 拾い残しは持っていく
  GEM = []; PICK = [];
  G.zone = null; G.cage = false; G.mut = G.bonus = null; if (route) takeRoute(route); G.zone = zoneIdx();
  if (!G.seen.includes(G.zone)) G.seen.push(G.zone);
  gimReset(); gim.init = false; syncArena(true);
  E = []; EB = []; ZN = []; B = []; AL = [];
  startWave();
  G.mode = 'play';
  const z = ZONES[G.zone]; UI.banner('new', z.n + (G.cage ? '・とげの檻' : ''), z.g, z.h); if (G.cage) UI.banner('elite', 'とげの檻', '触れるとダメージ', z.cg);
}

/* ---------- セーブ ---------- */
function save() {
  try {
    const { P, pot, zone, cage, mut, bonus, mutUp, mutDown, seen, sector, wave, T, rb, items, gems, goalN, rec, bossN, kills, time, deaths, coins, sk, ar, eqS, eqA } = G;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ P, pot, zone, cage, mut, bonus, mutUp, mutDown, seen, sector, wave, T, rb, items, gems, goalN, rec, bossN, kills, time, deaths, coins, sk, ar, eqS, eqA }));
  } catch (e) { /* 保存できない環境でも遊べる */ }
}
function hasOldSave() { try { return !!localStorage.getItem(OLD_SAVE_KEY); } catch (e) { return false; } }
function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && Array.isArray(s.items) && s.items.length ? s : null; } catch (e) { return null; }
}
function resume(s) { newGame(); Object.assign(G, s); if (s.zone === undefined) { G.zone = s.sector % ZONES.length; G.seen = ZONES.map((_, i) => i).filter(i => i <= s.sector); } G.goals = []; recompute(); startWave(true); }
function retryWave() {
  // 装備はそのまま。脅威度だけ少し下げて同じウェーブをやり直す
  G.deaths++; G.hp = 1; G.T -= .18; G.queue = []; G.goals = [];
  for (const id in G.rec) if (G.flags.back && id === G.flags.head && G.flags.live) { G.rec[id].gen--; G.rec[id].sector = -1; G.rec[id].first = G.flags.back.lg; }
  resetField(); Snd.boss = false; startWave(true); save(); G.mode = 'play';
}

/* ---------- 近傍探索グリッド ---------- */
const CELL = 44, GN = 64, gHead = new Int32Array(GN * GN), gNext = new Int32Array(MAX_E + 8);
function buildGrid() {
  gHead.fill(-1);
  for (let i = 0; i < E.length; i++) {
    const k = (Math.floor(E[i].x / CELL) & 63) + (Math.floor(E[i].y / CELL) & 63) * GN;
    gNext[i] = gHead[k]; gHead[k] = i;
  }
}
function near(x, y, r, fn) {
  const q = r + 50;
  const x0 = Math.floor((x - q) / CELL), x1 = Math.floor((x + q) / CELL), y0 = Math.floor((y - q) / CELL), y1 = Math.floor((y + q) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++)
    for (let i = gHead[(cx & 63) + (cy & 63) * GN]; i >= 0; i = gNext[i]) {
      const e = E[i];
      if (!e || e.dead) continue;
      const dx = e.x - x, dy = e.y - y, rr = r + e.r;
      if (dx * dx + dy * dy < rr * rr && fn(e, dx, dy) === true) return;
    }
}
function nearest(range, skip) {
  let b = null, bd = range * range;
  for (const e of E) {
    if (e.dead || (skip && skip.includes(e))) continue;
    const d = (e.x - hero.x) ** 2 + (e.y - hero.y) ** 2;
    if (d < bd) { bd = d; b = e; }
  }
  return b;
}

/* ---------- ダメージ ---------- */
function hit(e, dmg, kx = 0, ky = 0, at = null, env = false) { // env = 地形の仕掛けによるダメージ
  if (e.dead) return;
  const af = affinity(e.f, at); dmg *= af * gimDmg(e);
  if (at && G.mut === 'storm') dmg *= at === G.mutUp ? 1.5 : at === G.mutDown ? .6 : 1;
  if (!env && GM.length) gimHit(e.x, e.y, at);
  const cr = rnd() < S.crit;
  dmg *= S.dmg * rnd(.88, 1.12) * (cr ? 2.2 : 1);
  e.hp -= dmg; if (e.fl < (e.boss ? -.3 : -.1)) e.fl = e.boss ? .05 : .08;
  const kb = e.boss ? 0 : e.elite ? .15 : 1;
  e.kx += kx * kb; e.ky += ky * kb;
  if (POP.length < MAX_POP && (cr || e.boss || e.elite || rnd() < (af > 1 ? .6 : .4)))
    POP.push({ x: e.x + rnd(-8, 8), y: e.y - e.h * .5, t: .6, s: fmtLog(Math.log10(dmg) + G.sx) + (af > 1 ? '!' : ''), c: cr, af });
  if (e.hp <= 0) kill(e);
}
function kill(e) {
  e.dead = true; G.kills++;
  progress('kill', 1); progress('head', 1, e.id);
  if (!e.boss) {
    const r = G.rec[e.id] || (G.rec[e.id] = { gen: 0, sector: G.sector, lg: 0, kills: 0 });
    r.kills++; if (!e.elite) r.lg = Math.max(r.lg, e.lg);
  }
  burst(e.x, e.y, e.boss ? 60 : e.elite ? 24 : 5, e.boss ? 260 : 130);
  if (e.sunk > clock && zoneIdx() === 1) progress('gim', 1);
  if (mut('drought')) G.hp = Math.min(1, G.hp + .0022);
  if (e.boss) { const o = E.find(x => x.boss && !x.dead); if (o) { G.flags.boss = o; shake = 9; Snd.play('boom'); return; } } // 双子はもう1体も倒す
  if (e.mid) return midDown(e);
  if (e.boss) return bossDown(e);
  Snd.play('kill');
  if (e.elite) {
    PICK.push({ k: 'crate', x: e.x, y: e.y }); G.coins += COIN.elite;
    for (let i = 0; i < 12; i++) gem(e.x + rnd(-40, 40), e.y + rnd(-40, 40), 1);
    shake = 6; Snd.play('boom');
  } else {
    if (e.mini) { if (rnd() < .3) gem(e.x, e.y, 1); return; }
    if (mut('split')) for (const s of [-1, 1]) { const m = spawn(e.id, { mini: true, x: e.x + s * 14, y: e.y }); if (m) m.kx = s * 160; }
    gem(e.x, e.y, 1);
    const q = rnd();
    if (q < .006) PICK.push({ k: 'heart', x: e.x, y: e.y });
    else if (q < .009) PICK.push({ k: 'magnet', x: e.x, y: e.y });
    else if (q < .012) PICK.push({ k: 'bomb', x: e.x, y: e.y });
  }
}
function midDown(e) {
  G.flags.midWon = 2.5; EB = []; ZN = []; G.coins += COIN.mid; Snd.boss = false;
  PICK.push({ k: 'box', x: e.x, y: e.y }); PICK.push({ k: 'heart', x: e.x + 30, y: e.y });
  for (let i = 0; i < 24; i++) gem(e.x + rnd(-70, 70), e.y + rnd(-70, 70), 1);
  shake = 11; Snd.play('boom'); Snd.play('win');
  UI.banner('new', '中ボス撃破', e.f.n + genName(e.gen), '補給コンテナを落とした');
}
function bossDown(e) {
  G.rec[e.id] = { gen: e.gen, sector: G.sector, lg: e.lg, kills: (G.rec[e.id] ? G.rec[e.id].kills : 0) + 1 };
  G.bossN++; G.flags.won = 2.2; G.coins += COIN.boss; EB = []; ZN = [];
  for (const o of E) if (!o.dead) { o.dead = true; burst(o.x, o.y, 4, 120); gem(o.x, o.y, 1); }
  for (const g of GEM) g.pull = true;
  shake = 14; Snd.play('boom'); Snd.play('win');
  UI.banner('new', 'ボス撃破', e.f.n + genName(e.gen), '装備を圧縮できるようになった');
}
function gem(x, y, v) {
  if (GEM.length >= MAX_GEM) { GEM[Math.floor(rnd(GEM.length))].v += v; return; }
  GEM.push({ x, y, v, pull: false, sp: 0 });
}
function burst(x, y, n, sp) {
  for (let i = 0; i < n && FX.length < MAX_FX; i++) {
    const a = rnd(TAU), v = rnd(.3, 1) * sp;
    FX.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: rnd(.25, .55), c: pick(['#ffe14d', '#ff8a3c', '#f4f7ff', '#7deaf0']) });
  }
}
function hurt(frac, al) {
  if (hero.inv > 0 || hero.bar > clock || G.flags.won) return;
  const d = frac * Math.pow(10, al - G.P) * (1 - S.guard);
  G.hp -= d; hero.inv = S.set === 'sco' ? .9 : .45; hero.lastHurt = clock; shake = Math.max(shake, 5);
  progress('safe', -1); Snd.play('hurt');
  POP.push({ x: hero.x, y: hero.y - 34, t: .8, s: '-' + fmtLog(G.P + 1 + Math.log10(Math.max(d, 1e-9))), c: 2 });
  if (G.hp <= 0 && S.set === 'gua' && !G.flags.saved) {
    G.flags.saved = true; G.hp = .4; hero.bar = clock + 2.5; UI.banner('new', 'ガーディアン発動', '復活', 'このウェーブではもう発動しない'); Snd.play('rare'); return;
  }
  if (G.hp <= 0) { G.hp = 0; G.mode = 'dead'; Snd.play('boom'); UI.dead(); }
}
// 斬撃で敵の弾を消す。紫の重い弾（hv）は消せない
function cutOne(b) { b.t = 0; b.cut = true; G.cut = (G.cut || 0) + 1; if (FX.length < MAX_FX) FX.push({ ring: 16, x: b.x, y: b.y, t: .16, t0: .16, c: '#e8ecff' }); Snd.play('cut'); }
function cutBullets(x, y, r) { for (const b of EB) if (!b.hv && b.t > 0 && (b.x - x) ** 2 + (b.y - y) ** 2 < (r + b.r) ** 2) cutOne(b); }
function explode(x, y, r, dmg, at) {
  FX.push({ ring: r, x, y, t: .28, t0: .28, c: '#ffb35c' });
  near(x, y, r, (e, dx, dy) => { const d = Math.hypot(dx, dy) || 1; hit(e, dmg, dx / d * 90, dy / d * 90, at); });
}

/* ---------- 武器 ---------- */
function weapons(dt) {
  const F = S.form, V = S.val, cd = hero.cds, X = {}, rate = S.rate * (hero.od > clock ? 1.6 : 1), Z = S.size;
  for (const i of G.items) X[i.id] = i.evo;
  const ready = (id, t) => { if (id !== 'hole' && !F[id]) return false; cd[id] = (cd[id] || 0) - dt * rate; if (cd[id] > 0) return false; cd[id] = t; return true; };
  const add = b => { if (B.length < MAX_B) { b.bid = uid++; B.push(b); } };

  if (ready('blaster', .5)) {
    const t = nearest(430);
    if (t) {
      const f = F.blaster, n = [1, 2, 2, 3, 4, 5][f - 1], a0 = Math.atan2(t.y - hero.y, t.x - hero.x);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i - (n - 1) / 2) * .13;
        add({ k: 'shot', x: hero.x, y: hero.y - 6, vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, t: .95, dmg: V.blaster * 1.05, p: (X.blaster ? 4 : f >= 3 ? 2 : 1) + bigPierce(), r: (X.blaster ? 10 : 6) * Z, evo: X.blaster });
      }
      Snd.play('shot');
    } else cd.blaster = .1;
  }
  if (F.saber) {
    hero.ang += dt * 3.3 * Math.sqrt(rate);
    const n = 1 + F.saber, R = bladeR(), gap = .32 / rate;
    for (let i = 0; i < n; i++) {
      const a = hero.ang + i / n * TAU;
      cutBullets(hero.x + Math.cos(a) * R, hero.y + Math.sin(a) * R, 17 * Z);
      near(hero.x + Math.cos(a) * R, hero.y + Math.sin(a) * R, 15 * Z, (e, dx, dy) => {
        if (e.cs > clock) return; e.cs = clock + gap;
        hit(e, V.saber * .8, Math.cos(a) * 110, Math.sin(a) * 110, 'blade');
      });
    }
    if (X.saber) for (let i = 0; i < n; i++) {
      const a = -hero.ang * .8 + i / n * TAU, q = R + 44 * Z;
      near(hero.x + Math.cos(a) * q, hero.y + Math.sin(a) * q, 20 * Z, e => { if (e.cs > clock) return; e.cs = clock + gap; hit(e, V.saber * .8, Math.cos(a) * 60, Math.sin(a) * 60, 'blade'); });
      cutBullets(hero.x + Math.cos(a) * q, hero.y + Math.sin(a) * q, 22 * Z);
    }
  }
  if (ready('missile', 1.7)) {
    const n = Math.min(5, F.missile), seen = [];
    for (let i = 0; i < n; i++) {
      const t = i === 0 ? nearest(420) : pick(E); if (!t || t.dead) continue; seen.push(t);
      const a = rnd(TAU);
      add({ k: 'missile', x: hero.x, y: hero.y - 10, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, t: 2.4, dmg: V.missile * 1.35, p: 1, r: 8 * Z, tg: t, R: (46 + F.missile * 7) * Z, evo: X.missile });
    }
  }
  if (ready('coil', 1.15)) {
    let n = 1 + F.coil;
    const c = []; near(hero.x, hero.y, 270, e => { c.push(e); });
    if (!c.length) cd.coil = .15;
    while (n-- > 0 && c.length) {
      const e = c.splice(Math.floor(rnd(c.length)), 1)[0];
      BOLT.push({ x: e.x, y: e.y, t: .16 });
      hit(e, V.coil * 1.7, 0, 0, 'volt');
      if (Z > 1) near(e.x, e.y, 16 + 75 * (Z - 1), o => { if (o !== e) hit(o, V.coil * .55, 0, 0, 'volt'); }); // 大きくなると着弾点の周りも巻き込む
      if (X.coil) { let from = e, m = 3; near(e.x, e.y, 105 * Z, o => { if (o === e || o.dead) return; BOLT.push({ x: from.x, y: from.y, x2: o.x, y2: o.y, t: .2 }); o.slow = clock + .6; hit(o, V.coil * .8, 0, 0, 'volt'); from = o; return --m <= 0; }); }
    }
  }
  if (ready('field', .4)) near(hero.x, hero.y, fieldR(), (e, dx, dy) => { e.slow = clock + .5; hit(e, V.field * .42, 0, 0, 'grav'); });
  if (X.field && ready('hole', 3.2)) {
    const t = nearest(300);
    if (t) AL.push({ k: 'hole', x: t.x, y: t.y, r: (105 + F.field * 5) * Z, t: 2.2, t0: 2.2, tick: 0, dmg: V.field * .6 }); else cd.hole = .3;
  }
  if (ready('laser', 2.1)) {
    const t = nearest(480);
    if (!t) cd.laser = .2;
    else if (X.laser) { AL.push({ k: 'sweep', a: Math.atan2(t.y - hero.y, t.x - hero.x) - .5, n: F.laser >= 5 ? 4 : F.laser >= 3 ? 3 : 2, w: (13 + F.laser * 3) * Z, t: 1.1, t0: 1.1, tick: 0, dmg: V.laser * 1.15 }); Snd.play('shot'); }
    else {
      const f = F.laser, n = f >= 6 ? 4 : f >= 4 ? 2 : 1, wd = (13 + f * 3) * Z, a0 = Math.atan2(t.y - hero.y, t.x - hero.x);
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * TAU, cx = Math.cos(a), cy = Math.sin(a);
        FX.push({ beam: 640, x: hero.x, y: hero.y - 6, a, w: wd, t: .24, t0: .24 });
        for (const e of E) {
          const dx = e.x - hero.x, dy = e.y - hero.y, l = dx * cx + dy * cy;
          if (l > 0 && l < 640 && Math.abs(dx * cy - dy * cx) < wd + e.r) hit(e, V.laser * 2, cx * 70, cy * 70, 'beam');
        }
      }
      Snd.play('shot');
    }
  }
  if (ready('chakram', 1.6)) {
    const n = Math.min(4, 1 + Math.floor(F.chakram / 2)), t = nearest(400);
    const a0 = t ? Math.atan2(t.y - hero.y, t.x - hero.x) : rnd(TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU;
      add({ k: 'chakram', x: hero.x, y: hero.y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, t: X.chakram ? 3.4 : 1.5, dmg: V.chakram * (X.chakram ? 1.2 : .95), p: 999, r: (16 + F.chakram + (X.chakram ? 5 : 0)) * Z, age: 0, evo: X.chakram, bn: X.chakram ? 6 : 0, tg: X.chakram ? (pick(E) || null) : null });
    }
  }
}
// 弾は大きいほど多くの敵を貫く。端数は確率にして、レベルごとに必ず伸びるようにする
function bigPierce() { const v = (S.size - 1) * 2.6, n = Math.floor(v); return n + (rnd() < v - n ? 1 : 0); }
function bladeR() { return 58 + S.form.saber * 6 + 26 * (S.size - 1); }
function fieldR() { return (58 + S.form.field * 9) * S.size * (item('field').evo ? 1.2 : 1); }

/* 線上の敵すべてに当てる。len は前方、back は後方の長さ */
function beamHit(x, y, a, len, back, w, fn) {
  const ux = Math.cos(a), uy = Math.sin(a);
  for (const e of E) { if (e.dead) continue; const dx = e.x - x, dy = e.y - y, l = dx * ux + dy * uy; if (l > -back && l < len && Math.abs(dx * uy - dy * ux) < w + e.r) fn(e, ux, uy); }
}
function allies(dt) {
  for (const a of AL) {
    a.t -= dt; a.tick -= dt;
    if (a.k === 'hole') {
      near(a.x, a.y, a.r, (e, dx, dy) => { if (e.boss) return; const d = Math.hypot(dx, dy) || 1, p = Math.min(d, (e.elite ? 40 : 190) * dt); e.x -= dx / d * p; e.y -= dy / d * p; });
      if (a.tick <= 0) { a.tick = .25; near(a.x, a.y, a.r, e => { hit(e, a.dmg, 0, 0, 'grav'); }); }
    } else if (a.k === 'sweep') {
      a.a += dt * 2.7;
      if (a.tick <= 0) { a.tick = .08; for (let i = 0; i < a.n; i++) beamHit(hero.x, hero.y, a.a + i / a.n * TAU, 560, 0, a.w, (e, ux, uy) => { if (e.cl > clock) return; e.cl = clock + .3; hit(e, a.dmg, ux * 40, uy * 40, 'beam'); }); }
    } else if (a.k === 'meteor' && a.t <= 0) { explode(a.x, a.y, a.r, a.dmg); Snd.play('kill'); shake = Math.max(shake, 3); }
  }
}

/* ---------- スキル（自動発動） ---------- */
function skills(dt) {
  for (const id of G.eqS) {
    const st = G.sk[id], cd = hero.sk[id] === undefined ? 2 : hero.sk[id] - dt;
    hero.sk[id] = cd;
    if (cd > 0 || !castSkill(id, S.A * (1 + (st - 1) * .25), st)) continue;
    hero.sk[id] = skillCd(id) + skillHold(id, st); // 続くタイプの技は、切れてから待ち時間が始まる
  }
  if (hero.drone > clock) {
    hero.dcd -= dt;
    if (hero.dcd <= 0) {
      hero.dcd = .2 / S.haste; const x = hero.x + Math.cos(clock * 2) * 34, y = hero.y - 34 + Math.sin(clock * 3) * 6, t = nearest(380);
      if (t && B.length < MAX_B) { const a = Math.atan2(t.y - y, t.x - x); B.push({ k: 'shot', x, y, vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, t: .9, dmg: S.A * .4 * (1 + (G.sk.sdrone - 1) * .25), p: 1 + bigPierce(), r: 6 * S.size, bid: uid++ }); }
    }
  }
}
function skillCd(id) { return SKILLS[id].cd * (1 - (G.sk[id] - 1) * .05) * S.cdr / S.haste; }
const skillHold = (id, st) => id === 'freeze' ? 2 + st * .25 : id === 'barrier' ? 2 + st * .3 : id === 'overdrive' ? 5 : id === 'sdrone' ? 8 : 0;
const barR = () => 36 * S.size;
function castSkill(id, P, st) { // 使う場面でなければ false を返して待つ
  const t = nearest(330);
  if (id === 'heal') { if (G.hp > .7) return false; G.hp = Math.min(1, G.hp + .2 + st * .04); burst(hero.x, hero.y, 14, 90); }
  else if (!t) return false;
  else if (id === 'barrier') { if (Math.hypot(t.x - hero.x, t.y - hero.y) > 95 && !EB.length) return false; hero.bar = clock + skillHold(id, st); }
  else if (id === 'nova') { FX.push({ ring: 210 * S.size, x: hero.x, y: hero.y, t: .45, t0: .45, c: '#ffe14d' }); explode(hero.x, hero.y, 200 * S.size, P * 4); shake = Math.max(shake, 5); Snd.play('boom'); }
  else if (id === 'freeze') { const R = 250 * S.size, to = clock + skillHold(id, st); for (const e of E) if (!e.boss && Math.hypot(e.x - hero.x, e.y - hero.y) < R) e.frz = to; FX.push({ ring: R, x: hero.x, y: hero.y, t: .5, t0: .5, c: '#7deaf0' }); }
  else if (id === 'meteor') for (let i = 0; i < 6 + st; i++) { const e = pick(E); AL.push({ k: 'meteor', x: e.x + rnd(-20, 20), y: e.y + rnd(-20, 20), r: 62 * S.size, t: .5 + i * .12, tick: 0, dmg: P * 2.2 }); }
  else if (id === 'overdrive') hero.od = clock + 5;
  else if (id === 'sdrone') hero.drone = clock + 8;
  else if (id === 'slash') {
    const a = Math.atan2(t.y - hero.y, t.x - hero.x);
    for (const q of [a, a + Math.PI]) FX.push({ beam: 700, x: hero.x, y: hero.y, a: q, w: 26 * S.size, t: .32, t0: .32, c: '#b57bff' });
    beamHit(hero.x, hero.y, a, 700, 700, 34 * S.size, (e, ux, uy) => hit(e, P * 4.5, ux * 80, uy * 80, 'blade'));
    for (const b of EB) if (!b.hv && Math.abs((b.x - hero.x) * Math.sin(a) - (b.y - hero.y) * Math.cos(a)) < 40 * S.size) cutOne(b);
    shake = Math.max(shake, 5); Snd.play('boom');
  }
  return true;
}

function bullets(dt) {
  for (const b of B) {
    b.t -= dt;
    if (b.k === 'missile') {
      if (!b.tg || b.tg.dead) b.tg = nearest(420);
      if (b.tg) {
        const dx = b.tg.x - b.x, dy = b.tg.y - b.y, d = Math.hypot(dx, dy) || 1, q = Math.min(1, dt * 6);
        b.vx += (dx / d * 400 - b.vx) * q; b.vy += (dy / d * 400 - b.vy) * q;
      }
    } else if (b.bn > 0) { // ブラッドムーン：敵から敵へ
      if (!b.tg || b.tg.dead) b.tg = nearest(420);
      if (!b.tg) b.bn = 0;
      else {
        const dx = b.tg.x - b.x, dy = b.tg.y - b.y, d = Math.hypot(dx, dy) || 1, q = Math.min(1, dt * 12);
        b.vx += (dx / d * 520 - b.vx) * q; b.vy += (dy / d * 520 - b.vy) * q;
        if (d < b.r + b.tg.r) { b.bn--; const was = b.tg; b.tg = null; near(b.x, b.y, 170, e => { if (e !== was) { b.tg = e; return rnd() < .4; } }); }
      }
    } else if (b.k === 'chakram') {
      b.age += dt;
      if (b.age > .5) {
        const dx = hero.x - b.x, dy = hero.y - b.y, d = Math.hypot(dx, dy) || 1, q = Math.min(1, dt * 7);
        b.vx += (dx / d * 460 - b.vx) * q; b.vy += (dy / d * 460 - b.vy) * q;
        if (b.age > .8 && d < 22) b.t = 0;
      }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.k === 'chakram') cutBullets(b.x, b.y, b.r + 4);
    near(b.x, b.y, b.r, e => {
      if (b.k === 'shard') { if (e.bid === b.bid) return; e.bid = b.bid; hit(e, b.dmg, b.vx * .1, b.vy * .1, null, true); if (--b.p <= 0) { b.t = 0; return true; } return; }
      if (b.k === 'chakram') { if (e.cc > clock) return; e.cc = clock + .25; hit(e, b.dmg, b.vx * .15, b.vy * .15, 'blade'); return; }
      if (e.bid === b.bid) return;
      e.bid = b.bid;
      if (b.k === 'missile') { 
        explode(b.x, b.y, b.R, b.dmg, 'shot'); b.t = 0;
        if (b.evo) for (let i = 0; i < 3 && B.length < MAX_B; i++) { const a = rnd(TAU); B.push({ k: 'missile', mini: true, x: b.x, y: b.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, t: 1.2, dmg: b.dmg * .4, p: 1, r: 7, tg: pick(E), R: b.R * .7, bid: uid++ }); }
        return true;
      }
      hit(e, b.dmg, b.vx * .16, b.vy * .16, 'shot');
      if (b.evo && b.k === 'shot') explode(b.x, b.y, 40 * S.size, b.dmg * .4, 'shot');
      if (--b.p <= 0) { b.t = 0; return true; }
    });
  }
  if (hero.bar > clock) near(hero.x, hero.y, barR(), (e, dx, dy) => { if (e.boss) return; const d = Math.hypot(dx, dy) || 1, p = (e.elite ? 60 : 230) * dt; e.x += dx / d * p; e.y += dy / d * p; }); // バリアは触れた敵を押し返す
  for (const b of EB) {
    b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.cut) continue;
    if (ARENA && wallAt(b.x, b.y)) { b.t = 0; continue; } // とげブロックは敵の弾を防ぐ
    if ((b.x - hero.x) ** 2 + (b.y - hero.y) ** 2 < (b.r + (hero.bar > clock ? barR() : hero.r)) ** 2) { hurt(b.atk, b.al); b.t = 0; }
  }
}

/* ---------- 敵AI ---------- */
function shoot(e, a, sp, r = 6, m = 1, hv = false) { if (EB.length < MAX_EB) EB.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, t: 4, atk: e.atk * m, al: e.al, hv }); }
function foes(dt) {
  const far = Math.hypot(view.w, view.h) / 2 + 220, cage = cageOn();
  if (cage) flow(dt);
  for (let i = 0; i < E.length; i++) {
    const e = E[i]; if (e.dead) continue;
    let dx = hero.x - e.x, dy = hero.y - e.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    if (cage) cageFoe(e);
    if (e.dead) continue;
    if (d > far && !cage) { // 置き去りにした敵は進行方向側へ回す
      const a = Math.atan2(input.y, input.x) + rnd(-1.1, 1.1), R = far - 150;
      if (e.boss || input.x || input.y) { e.x = hero.x + Math.cos(a) * R; e.y = hero.y + Math.sin(a) * R; }
    }
    e.fl -= dt;
    if (e.frz > clock || e.born > clock) continue;
    const fd = cage && !e.boss ? flowDir(e.x, e.y) : null; if (fd) { dx = fd[0]; dy = fd[1]; } // 壁ごしのときは回り込む
    e.cd -= dt;
    let mx = dx, my = dy, sp = e.sp;
    if (e.boss) { const m = bossAI(e, dt, dx, dy, d); mx = m[0]; my = m[1]; sp = m[2]; }
    else switch (e.f.ai) {
      case 'wave': { const s = Math.sin(clock * 4 + e.ph) * .8; mx = dx - dy * s; my = dy + dx * s; break; }
      case 'zig': { const s = Math.sin(clock * 1.6 + e.ph) > 0 ? .9 : -.9; mx = dx - dy * s; my = dy + dx * s; break; }
      case 'shoot':
        if (d < 190) sp *= -.35;
        if (e.cd < 0 && d < 330 && !fd) { e.cd = rnd(2.4, 3.8); const a = Math.atan2(dy, dx), n = e.elite ? 2 : e.gen >= 2 && rnd() < .35 ? 1 : 0; for (let q = -n; q <= n; q++) shoot(e, a + q * .24, 135); }
        break;
      case 'dash':
        if (e.st > 0) { e.st -= dt; mx = e.dx; my = e.dy; sp *= 4.2; }
        else if (e.cd < 0 && d > 240 && d < 400) { e.cd = rnd(2.8, 4.4); shoot(e, Math.atan2(dy, dx), 165, 5, .8); } // 遠いと撃ち、近いと突進
        else if (e.cd < 0 && d < 240) { e.cd = rnd(2.4, 3.6); e.st = .45; e.dx = dx; e.dy = dy; }
        break;
      case 'bomb':
        if (e.st > 0) { e.st -= dt; sp = 0; e.fl = Math.sin(e.st * 40) > 0 ? .05 : 0; if (e.st <= 0) { ZN.push({ x: e.x, y: e.y, r: 62, t: .01, t0: 1, atk: e.atk, al: e.al }); e.dead = true; burst(e.x, e.y, 10, 170); continue; } }
        else if (d < 48) e.st = .75;
        break;
      case 'blink':
        if (e.cd < 0) { e.cd = rnd(3, 5); if (d < 320 && d > 90) { const a = rnd(TAU); if (cage && wallAt(hero.x + Math.cos(a) * 130, hero.y + Math.sin(a) * 130)) break; burst(e.x, e.y, 3, 60); e.x = hero.x + Math.cos(a) * 130; e.y = hero.y + Math.sin(a) * 130; } }
        break;
    }
    if (mut('barrage') && !e.boss && !e.mini && (e.bq -= dt) < 0) { e.bq = rnd(6, 11); if (d < 340 && d > 90) shoot(e, Math.atan2(dy, dx), 130, 5, .7); }
    if (e.slow > clock && !e.boss) sp *= .68;
    if (e.sunk > clock) sp *= .35;
    e.x += (mx * sp + e.kx) * dt; e.y += (my * sp + e.ky) * dt;
    const fr = Math.max(0, 1 - dt * 8); e.kx *= fr; e.ky *= fr;
    e.face = dx < 0 ? -1 : 1;
    // 重なり防止（2フレームに1回、数体だけ見る）
    if (!e.boss && (i + frameN) % 2 === 0) {
      const k = (Math.floor(e.x / CELL) & 63) + (Math.floor(e.y / CELL) & 63) * GN;
      let n = 0;
      for (let j = gHead[k]; j >= 0 && n < 5; j = gNext[j], n++) {
        const o = E[j]; if (!o || o === e || o.dead) continue;
        const ox = e.x - o.x, oy = e.y - o.y, q = Math.hypot(ox, oy) || .5, mind = (e.r + o.r) * .85;
        if (q < mind) { const p = (mind - q) * .35; e.x += ox / q * p; e.y += oy / q * p; }
      }
    }
    if (d < e.r + hero.r - 3 && (e.f.ai !== 'bomb')) hurt(e.atk, e.al);
    if (G.mode !== 'play') return;
  }
}
function bossAI(e, dt, dx, dy, d) {
  if (e.st > 0) {
    e.st -= dt;
    if (e.act === 'tele') { if (e.st <= 0) { e.act = 'rush'; e.st = .75; e.dx = dx; e.dy = dy; } e.fl = Math.sin(e.st * 50) > .4 ? .05 : 0; return [0, 0, 0]; }
    if (e.act === 'rush') return [e.dx, e.dy, 430];
  }
  if (e.cd < 0 && !G.flags.won) {
    const p = e.f.pat[e.pi++ % e.f.pat.length], g = Math.min(e.gen, 4), rage = e.hp < e.mhp * .4;
    e.cd = (rage ? 1.9 : 2.7) - g * .15;
    const a = Math.atan2(dy, dx);
    if (p === 'ring') { const n = 12 + g * 3 + (rage ? 4 : 0); for (let i = 0; i < n; i++) shoot(e, i / n * TAU + e.pi, 125, 7, .75); }
    if (p === 'fan') for (let i = -2 - g; i <= 2 + g; i++) shoot(e, a + i * .2, 175, 9, .8, true);
    if (p === 'charge') { e.act = 'tele'; e.st = .7; }
    if (p === 'summon') { const id = headline(G.sector, pick([0, 1, 2, 3])); for (let i = 0; i < 6 + g * 2; i++) spawn(id, { x: e.x + Math.cos(i) * 70, y: e.y + Math.sin(i) * 70 }); }
    if (p === 'slam') for (let i = 0; i < 3 + g; i++) ZN.push({ x: hero.x + (i ? rnd(-130, 130) : 0), y: hero.y + (i ? rnd(-130, 130) : 0), r: 66, t: 1, t0: 1, atk: e.atk * 1.2, al: e.al });
  }
  return [dx, dy, d < 40 ? 0 : e.sp];
}

/* ---------- 1フレーム ---------- */
let frameN = 0;
function compact(a, f) { let j = 0; for (let i = 0; i < a.length; i++) if (f(a[i])) a[j++] = a[i]; a.length = j; }
function update(dt) {
  clock += dt; frameN++; G.time += dt;
  hero.inv -= dt;
  const l = Math.hypot(input.x, input.y), m = l > 1 ? 1 / l : 1;
  gimMove(dt, input.x * m * S.speed, input.y * m * S.speed);
  if (l > .1) { hero.bob += dt * 11; if (Math.abs(input.x) > .1) hero.face = input.x < 0 ? -1 : 1; progress('move', Math.hypot(hero.vx, hero.vy) * dt / 20); }
  if (cageOn()) cageHero();
  if (G.mode !== 'play') return;
  G.hp = Math.min(1, G.hp + (mut('drought') ? 0 : S.regen * dt));
  progress('safe', dt);
  const grow = paceRate(G.P) * dt; for (const k in SHARE) G.pot[k] += grow * SHARE[k];

  if (G.flags.won) { G.flags.won -= dt; if (G.flags.won <= 0) { G.flags.won = 0; G.mode = 'gacha'; UI.gacha(); return; } }
  else director(dt);

  buildGrid();
  gimUpdate(dt);
  foes(dt);
  if (G.mode !== 'play') return;
  if (!G.flags.won) { weapons(dt); skills(dt); allies(dt); }
  bullets(dt);
  if (G.mode !== 'play') return;

  for (const z of ZN) { z.t -= dt; if (z.t <= 0) { FX.push({ ring: z.r, x: z.x, y: z.y, t: .3, t0: .3, c: '#ff5d57' }); Snd.play('boom'); if (Math.hypot(z.x - hero.x, z.y - hero.y) < z.r + 4) hurt(z.atk, z.al); } }
  for (const g of GEM) {
    const dx = hero.x - g.x, dy = hero.y - g.y, d = Math.hypot(dx, dy) || 1;
    if (d < S.mag) g.pull = true;
    if (g.pull) { g.sp = Math.min(720, g.sp + 1100 * dt); g.x += dx / d * g.sp * dt; g.y += dy / d * g.sp * dt; }
    if (d < 16) { const v = g.v * (G.bonus === 'gem' ? (rnd() < .5 ? 2 : 1) : 1); G.gems += v; progress('gem', v); g.got = true; Snd.play('gem'); }
  }
  for (const p of PICK) if (Math.hypot(p.x - hero.x, p.y - hero.y) < 26) {
    p.got = true; Snd.play('ui');
    if (p.k === 'heart') G.hp = Math.min(1, G.hp + .3);
    if (p.k === 'magnet') for (const g of GEM) g.pull = true;
    if (p.k === 'box') G.queue.push('box');
    if (p.k === 'crate') { const n = Math.round(180 * (1 + 1.2 * goalK())); G.gems += n; progress('gem', n); Snd.play('item'); POP.push({ x: p.x, y: p.y - 20, t: 1.2, s: 'クリスタル +' + n, c: true }); }
    if (p.k === 'bomb') { shake = 10; Snd.play('boom'); FX.push({ ring: 420, x: hero.x, y: hero.y, t: .4, t0: .4, c: '#fff' }); for (const e of E) if (Math.hypot(e.x - hero.x, e.y - hero.y) < 420) hit(e, S.A * 8); }
  }
  for (const f of FX) { f.t -= dt; if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= .94; f.vy *= .94; } }
  for (const p of POP) { p.t -= dt; p.y -= 34 * dt; }
  for (const b of BOLT) b.t -= dt;

  compact(E, e => !e.dead); compact(B, b => b.t > 0); compact(EB, b => b.t > 0); compact(ZN, z => z.t > 0);
  compact(GEM, g => !g.got); compact(PICK, p => !p.got); compact(FX, f => f.t > 0); compact(POP, p => p.t > 0); compact(BOLT, b => b.t > 0); compact(AL, a => a.t > 0);
  if (G.goals.some(g => g.done)) { G.goals = G.goals.filter(g => !g.done); while (G.goals.length < 2) addGoal(); }
  if (G.mode === 'play' && G.queue.length && !G.flags.won) { const why = G.queue.shift(); G.mode = 'reward'; UI.reward(why); }
}

/* ---------- 描画 ---------- */
let cv, cx, tiles = {};
function groundTile(z) {
  if (tiles[z.n]) return tiles[z.n];
  const N = 96, t = newCanvas(N, N), c = t.getContext('2d');
  let s = z.n.charCodeAt(0); const r = n => { s = (s * 16807 + 11) % 2147483647; return s % n; };
  c.fillStyle = z.a; c.fillRect(0, 0, N, N);
  for (let i = 0; i < 46; i++) { c.fillStyle = i % 2 ? z.b : z.c; const x = r(N), y = r(N), w = 2 + r(6); c.fillRect(x, y, w, 1 + r(2)); }
  for (let i = 0; i < 4; i++) { const x = 8 + r(N - 24), y = 8 + r(N - 20), w = 7 + r(6); c.fillStyle = z.c; c.fillRect(x, y, w, 4); c.fillRect(x + 1, y - 1, w - 2, 6); c.fillStyle = z.b; c.fillRect(x + 1, y + 5, w - 2, 1); }
  for (let i = 0; i < 5; i++) { const x = r(N - 4), y = r(N - 4) + 2; c.fillStyle = z.p; c.globalAlpha = .55; c.fillRect(x, y, 1, 2); c.fillRect(x + 2, y - 1, 1, 3); c.globalAlpha = 1; }
  const o = newCanvas(N * 3, N * 3), q = o.getContext('2d'); q.imageSmoothingEnabled = false; q.drawImage(t, 0, 0, N * 3, N * 3);
  return tiles[z.n] = o;
}
function put(img, x, y, h, sx = 1, sy = 1) { const w = h * img.width / img.height * sx; h *= sy; cx.drawImage(img, x - w / 2, y - h, w, h); }
function draw() {
  const { w, h, s, dpr } = view, z = ZONES[zoneIdx()];
  camX = hero.x; camY = hero.y;
  let ox = w / 2 - camX, oy = h * .48 - camY;
  if (shake > .3) { if (!reduceMotion) { ox += rnd(-shake, shake); oy += rnd(-shake, shake); } shake *= .86; }
  const k = s * dpr;
  cx.setTransform(k, 0, 0, k, 0, 0);
  cx.imageSmoothingEnabled = false;
  const t = groundTile(z), N = 288;
  for (let x = Math.floor(-ox / N) * N; x < -ox + w; x += N) for (let y = Math.floor(-oy / N) * N; y < -oy + h; y += N)
    cx.drawImage(t, Math.round((x + ox) * k) / k, Math.round((y + oy) * k) / k, N + .6, N + .6);
  cx.setTransform(k, 0, 0, k, ox * k, oy * k);
  const L = -ox - 70, R = -ox + w + 70, U = -oy - 70, D = -oy + h + 130;
  if (cageOn()) drawArena(L, R, U, D);
  gimUnder(L, R, U, D);

  for (const q of ZN) { cx.fillStyle = 'rgba(255,70,70,.18)'; cx.strokeStyle = '#ff5d57'; cx.lineWidth = 2; cx.beginPath(); cx.arc(q.x, q.y, q.r, 0, TAU); cx.fill(); cx.stroke(); cx.fillStyle = 'rgba(255,70,70,.35)'; cx.beginPath(); cx.arc(q.x, q.y, q.r * clamp(1 - q.t / q.t0, 0, 1), 0, TAU); cx.fill(); }
  if (S.form.field) { const r = fieldR(); cx.fillStyle = 'rgba(181,123,255,.13)'; cx.strokeStyle = 'rgba(181,123,255,.6)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(hero.x, hero.y, r + Math.sin(clock * 6) * 3, 0, TAU); cx.fill(); cx.stroke(); }

  for (const a of AL) if (a.k === 'hole') {
    const q = Math.min(1, (a.t0 - a.t) * 5, a.t * 4), R0 = a.r * q;
    cx.fillStyle = 'rgba(20,6,34,.55)'; dot(a.x, a.y, R0); cx.lineWidth = 4;
    for (let i = 0; i < 3; i++) { cx.strokeStyle = ['#ff8a3c', '#b57bff', '#ff5d57'][i]; const s0 = clock * (5 + i) + i * 2; cx.beginPath(); cx.arc(a.x, a.y, R0 * (.45 + i * .25), s0, s0 + 3.6); cx.stroke(); }
    cx.fillStyle = '#08030f'; dot(a.x, a.y, R0 * .34);
  }
  for (const g of GEM) { if (g.x < L || g.x > R || g.y < U || g.y > D) continue; cx.fillStyle = '#140c22'; cx.fillRect(g.x - 4, g.y - 6, 8, 12); cx.fillStyle = g.v > 3 ? '#ffe14d' : '#7deaf0'; cx.fillRect(g.x - 2.5, g.y - 4.5, 5, 9); cx.fillStyle = '#fff'; cx.fillRect(g.x - 2.5, g.y - 4.5, 2, 3); }
  for (const p of PICK) pickup(p);

  gimSprites();
  const vis = []; for (const e of E) if (e.x > L && e.x < R && e.y > U && e.y < D) vis.push(e);
  vis.sort((a, b) => a.y - b.y);
  cx.fillStyle = 'rgba(10,5,20,.35)';
  for (const e of vis) { cx.beginPath(); cx.ellipse(e.x, e.y + e.r * .75, e.r * .95, e.r * .34, 0, 0, TAU); cx.fill(); }
  cx.beginPath(); cx.ellipse(hero.x, hero.y + 16, 13, 5, 0, 0, TAU); cx.fill();
  let drawn = false;
  for (const e of vis) {
    if (!drawn && e.y > hero.y) { drawHero(); drawn = true; }
    const b = Math.sin(clock * 9 + e.ph) * .06;
    if (e.elite) { cx.strokeStyle = '#ffe14d'; cx.lineWidth = 2; cx.setLineDash([6, 5]); cx.lineDashOffset = -clock * 20; cx.beginPath(); cx.ellipse(e.x, e.y + e.r * .75, e.r * 1.2, e.r * .5, 0, 0, TAU); cx.stroke(); cx.setLineDash([]); }
    const bo = e.born > clock ? clamp(1 - (e.born - clock) / .7, .05, 1) : 1;
    put(sprite(e.id, e.gen, e.fl > 0, e.face < 0), e.x, e.y + e.r * .9, e.h * bo, 1 - b, 1 + b);
    if (e.elite) { cx.fillStyle = '#140c22'; cx.fillRect(e.x - 26, e.y - e.h * .6 - 8, 52, 6); cx.fillStyle = '#ff5d57'; cx.fillRect(e.x - 25, e.y - e.h * .6 - 7, 50 * clamp(e.hp / e.mhp, 0, 1), 4); }
  }
  if (!drawn) drawHero();
  cx.fillStyle = 'rgba(125,234,240,.42)'; for (const e of vis) if (e.frz > clock) { cx.fillRect(e.x - e.r * 1.1, e.y + e.r * .9 - e.h * .9, e.r * 2.2, e.h * .92); }
  const ico = {}; for (const i of G.items) ico[i.id] = iicon(i);

  if (S.form.saber) { const n = 1 + S.form.saber, r = bladeR(), Z = S.size; for (let i = 0; i < n; i++) { const a = hero.ang + i / n * TAU; cx.save(); cx.translate(hero.x + Math.cos(a) * r, hero.y + Math.sin(a) * r); cx.rotate(a + Math.PI * .75 + .5); cx.drawImage(_spr[ico.saber], -15 * Z, -15 * Z, 30 * Z, 30 * Z); cx.restore(); }
    if (ico.saber === 'saberX') for (let i = 0; i < n; i++) { const a = -hero.ang * .8 + i / n * TAU; cx.save(); cx.translate(hero.x + Math.cos(a) * (r + 44 * Z), hero.y + Math.sin(a) * (r + 44 * Z)); cx.rotate(a - Math.PI * .25); cx.drawImage(_spr.saberX, -20 * Z, -20 * Z, 40 * Z, 40 * Z); cx.restore(); } }
  for (const b of B) {
    if (b.k === 'shard') { cx.save(); cx.translate(b.x, b.y); cx.rotate(Math.atan2(b.vy, b.vx)); cx.fillStyle = '#eaffff'; cx.beginPath(); cx.moveTo(11, 0); cx.lineTo(-7, -4); cx.lineTo(-7, 4); cx.fill(); cx.restore(); }
    else if (b.k === 'shot' && b.evo) { const ux = b.vx / 540, uy = b.vy / 540; cx.strokeStyle = '#ff6b3c'; cx.lineWidth = 15 * S.size; line(b.x - ux * 24, b.y - uy * 24, b.x, b.y); cx.strokeStyle = '#ffcf4d'; cx.lineWidth = 9 * S.size; line(b.x - ux * 18, b.y - uy * 18, b.x, b.y); cx.fillStyle = '#fff'; dot(b.x, b.y, 5 * S.size); }
    else if (b.k === 'shot') { const l = 540, ux = b.vx / l, uy = b.vy / l; cx.strokeStyle = '#38a8c8'; cx.lineWidth = 7 * S.size; line(b.x - ux * 14, b.y - uy * 14, b.x, b.y); cx.strokeStyle = '#eaffff'; cx.lineWidth = 3 * S.size; line(b.x - ux * 11, b.y - uy * 11, b.x, b.y); }
    else { cx.save(); cx.translate(b.x, b.y); const m = b.k === 'missile'; cx.rotate(m ? Math.atan2(b.vy, b.vx) + Math.PI / 4 : clock * 16); const q = m ? (b.mini ? 8 : b.evo ? 15 : 11) * S.size : b.r + 3; cx.drawImage(_spr[b.k + (b.evo || b.mini ? 'X' : '')], -q, -q, q * 2, q * 2); cx.restore(); }
  }
  cx.lineJoin = 'bevel';
  for (const a of AL) {
    if (a.k === 'sweep') { const q = Math.min(1, a.t * 5, (a.t0 - a.t) * 8); cx.globalAlpha = .72; for (let i = 0; i < a.n; i++) { const g = a.a + i / a.n * TAU; for (const [c, m] of [['rgba(255,93,87,.4)', 2.1], ['#ff8a3c', 1.2], ['#fff', .5]]) { cx.strokeStyle = c; cx.lineWidth = a.w * m * q + .5; line(hero.x, hero.y - 6, hero.x + Math.cos(g) * 560, hero.y - 6 + Math.sin(g) * 560); } } cx.globalAlpha = 1; }
    else if (a.k === 'meteor' && a.t < .5) { cx.strokeStyle = 'rgba(255,138,60,.7)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(a.x, a.y, a.r * .6, 0, TAU); cx.stroke(); { const q = 38 * S.size; cx.drawImage(_spr.meteor, a.x - q * .42 + a.t * 260, a.y - q * .68 - a.t * 620, q, q); } }
  }
  if (hero.bar > clock) { cx.fillStyle = 'rgba(125,234,240,.2)'; cx.strokeStyle = '#7deaf0'; cx.lineWidth = 3; cx.beginPath(); cx.arc(hero.x, hero.y, barR() + Math.sin(clock * 9) * 2, 0, TAU); cx.fill(); cx.stroke(); }
  if (hero.od > clock) { cx.strokeStyle = '#ffe14d'; cx.lineWidth = 3; cx.beginPath(); cx.arc(hero.x, hero.y + 4, 24, clock * 12, clock * 12 + 4); cx.stroke(); }
  if (hero.drone > clock) put(_spr.sdrone, hero.x + Math.cos(clock * 2) * 34, hero.y - 22 + Math.sin(clock * 3) * 6, 26);
  for (const b of BOLT) { if (b.x2 !== undefined) { const mx = (b.x + b.x2) / 2 + rnd(-14, 14), my = (b.y + b.y2) / 2 + rnd(-14, 14); for (const [c, lw] of [['#b57bff', 6], ['#fff', 2]]) { cx.strokeStyle = c; cx.lineWidth = lw; cx.beginPath(); cx.moveTo(b.x, b.y); cx.lineTo(mx, my); cx.lineTo(b.x2, b.y2); cx.stroke(); } continue; } for (const [c, lw] of [['#ffe14d', 6 * S.size], ['#fff', 2 * S.size]]) { cx.strokeStyle = c; cx.lineWidth = lw; cx.beginPath(); let x = b.x, y = b.y; cx.moveTo(x, y); for (let i = 1; i < 7; i++) cx.lineTo(b.x + ((i * 37 + Math.floor(b.x)) % 23 - 11), y -= 44); cx.stroke(); } }
  for (const f of FX) {
    if (f.ring) { const q = 1 - f.t / f.t0; cx.globalAlpha = 1 - q; cx.strokeStyle = f.c; cx.lineWidth = 7 * (1 - q) + 1; cx.beginPath(); cx.arc(f.x, f.y, f.ring * (.4 + q * .6), 0, TAU); cx.stroke(); cx.globalAlpha = 1; }
    else if (f.beam) { const q = f.t / f.t0; for (const [c, m] of [[f.c ? 'rgba(123,63,209,.5)' : 'rgba(56,168,200,.55)', 2], [f.c || '#7deaf0', 1.2], ['#fff', .5]]) { cx.strokeStyle = c; cx.lineWidth = f.w * m * q + .5; line(f.x, f.y, f.x + Math.cos(f.a) * f.beam, f.y + Math.sin(f.a) * f.beam); } }
    else { cx.fillStyle = f.c; cx.fillRect(f.x - 2, f.y - 2, 4, 4); }
  }
  gimOver(w, h, ox, oy);
  // 大きな光線や爆発に隠れないよう、自機と敵の弾は手前に描く
  if (S.size > 1.15 || zoneIdx() === 5 || AL.some(a => a.k === 'sweep')) drawHero();
  for (const b of EB) { cx.fillStyle = '#140c22'; dot(b.x, b.y, b.r + 2); cx.fillStyle = b.hv ? '#9a4dff' : '#ff5d57'; dot(b.x, b.y, b.r); cx.fillStyle = b.hv ? '#e9d4ff' : '#ffe9c0'; dot(b.x, b.y, b.r * .45); }
  cx.textAlign = 'center'; cx.lineWidth = 3; cx.strokeStyle = '#140c22';
  for (const p of POP) { cx.font = (p.c === true ? '900 17px' : p.af > 1 ? '900 14px' : p.af < 1 ? '700 10px' : '800 12px') + ' system-ui,sans-serif'; cx.globalAlpha = Math.min(1, p.t * 4); cx.fillStyle = p.c === 2 ? '#ff5d57' : p.af > 1 ? '#ff9a3c' : p.af < 1 ? '#9a93b3' : p.c ? '#ffe14d' : '#fff'; cx.strokeText(p.s, p.x, p.y); cx.fillText(p.s, p.x, p.y); }
  cx.globalAlpha = 1;
  arrow(w, h, ox, oy);
}
function line(a, b, c, d) { cx.beginPath(); cx.moveTo(a, b); cx.lineTo(c, d); cx.stroke(); }
function dot(x, y, r) { cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill(); }
function drawHero() {
  if (hero.inv > 0 && G.mode === 'play' && Math.floor(clock * 20) % 2) return;
  const mv = input.x || input.y, b = mv ? Math.abs(Math.sin(hero.bob)) * 3 : Math.sin(clock * 3);
  put(sprite('hero', 0, false, hero.face < 0), hero.x, hero.y + 18 - b, 42);
  cx.fillStyle = '#140c22'; cx.fillRect(hero.x - 17, hero.y + 22, 34, 5);
  cx.fillStyle = G.hp > .35 ? '#74e36a' : '#ff5d57'; cx.fillRect(hero.x - 16, hero.y + 23, 32 * G.hp, 3);
}
function pickup(p) {
  const y = p.y + Math.sin(clock * 4) * 3; cx.fillStyle = 'rgba(255,225,77,.22)'; dot(p.x, y, 20);
  if (p.k === 'crate') { cx.fillStyle = '#140c22'; cx.fillRect(p.x - 13, y - 11, 26, 22); cx.fillStyle = '#1783ab'; cx.fillRect(p.x - 11, y - 9, 22, 18); cx.fillStyle = '#7deaf0'; cx.fillRect(p.x - 11, y - 9, 22, 6); cx.fillStyle = '#fff'; cx.fillRect(p.x - 3, y - 5, 6, 9); }
  else if (p.k === 'box') { cx.fillStyle = '#140c22'; cx.fillRect(p.x - 15, y - 12, 30, 24); cx.fillStyle = '#d99a1c'; cx.fillRect(p.x - 13, y - 10, 26, 20); cx.fillStyle = '#ffe14d'; cx.fillRect(p.x - 13, y - 10, 26, 7); cx.fillStyle = '#f4f7ff'; cx.fillRect(p.x - 3, y - 5, 6, 7); }
  else if (p.k === 'magnet') cx.drawImage(_spr.magnet, p.x - 11, y - 11, 22, 22);
  else if (p.k === 'bomb') { cx.fillStyle = '#140c22'; dot(p.x, y, 11); cx.fillStyle = '#ff8a3c'; dot(p.x, y, 8); cx.fillStyle = '#fff'; cx.fillRect(p.x - 4, y - 5, 3, 3); }
  else { cx.fillStyle = '#fff'; cx.fillRect(p.x - 11, y - 11, 22, 22); cx.fillStyle = '#ff5d57'; cx.fillRect(p.x - 3, y - 8, 6, 16); cx.fillRect(p.x - 8, y - 3, 16, 6); }
}
function arrow(w, h, ox, oy) { // 画面外のボス・大型・コンテナの方向
  const L = [...E.filter(e => e.boss || e.elite).map(e => [e, '#ff5d57']), ...PICK.filter(p => p.k === 'box' || p.k === 'crate').map(p => [p, '#ffe14d'])];
  for (const [o, c] of L) {
    const x = o.x + ox, y = o.y + oy; if (x > 0 && x < w && y > 60 && y < h) continue;
    const a = Math.atan2(o.y - hero.y, o.x - hero.x), r = Math.min(w / 2 - 26, h * .33);
    cx.save(); cx.translate(hero.x + Math.cos(a) * r, hero.y + Math.sin(a) * r); cx.rotate(a); cx.fillStyle = '#140c22'; tri(13); cx.fillStyle = c; tri(9); cx.restore();
  }
}
function tri(s) { cx.beginPath(); cx.moveTo(s, 0); cx.lineTo(-s * .8, -s * .8); cx.lineTo(-s * .8, s * .8); cx.fill(); }

/* ---------- 画面サイズと負荷の自動調整 ---------- */
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let quality = 1, slowT = 0, last = 0, avgF = 0, wasF = 0, qLock = false;
function resize() {
  const W = innerWidth || 390, H = innerHeight || 700;
  view.dpr = Math.min(devicePixelRatio || 1, 2) * quality;
  view.s = Math.max(.6, Math.min(W / 390, H / 640));
  if (W / view.s > 1150) view.s = W / 1150;
  view.w = W / view.s; view.h = H / view.s;
  cv.width = Math.round(W * view.dpr); cv.height = Math.round(H * view.dpr);
}
function loop(ts) {
  requestAnimationFrame(loop);
  const raw = (ts - last) / 1000; last = ts;
  const dt = clamp(raw, 0, 1 / 25);
  if (G.mode === 'play') {
    update(dt);
    // 重い端末では解像度を段階的に下げる
    if (raw < .2 && !qLock) {
      avgF = avgF ? avgF * .96 + raw * .04 : raw;
      slowT = clamp(slowT + (raw > 1 / 42 ? raw : -raw), 0, 3);
      if (slowT >= 3) {
        slowT = 0;
        // 下げても速くならないなら、端末側で30fpsなどに制限されている。画質を戻して調整をやめる
        if (wasF && avgF > wasF * .9) { quality = 1; qLock = true; } else if (quality > .55) { wasF = avgF; quality *= .8; }
        resize();
      }
    }
  }
  draw(); UI.hud(ts);
}
