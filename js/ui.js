'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (id, c = '') => `<img class="ic ${c}" src="${iconUrl(id)}" alt="">`;

// 属性の小さな札と、敵の弱点・耐性
const chip = (at, cls = '') => at ? `<b class="at ${cls}" style="--a:${ATTRS[at].c}" title="${ATTRS[at].n}">${ATTRS[at].k}</b>` : '';
const affText = f => `<span class="aff">弱点${chip(f.weak)} 耐性${chip(f.res, 'rs')}</span>`;
const nowFoe = () => G.flags.boss && !G.flags.boss.dead ? G.flags.boss.f : FOES[G.flags.head];
const affTag = (at, f = nowFoe()) => !at || !f ? '' : f.weak === at ? '<u class="good">いまの敵に有効</u>' : f.res === at ? '<u class="poor">いまの敵に効きにくい</u>' : '';

// クロノチップとギガントコアの効果。to を渡すと「いま → つぎ」を出す
const boostLine = (id, r, lv, to) => !BOOST[id] ? '' : `<span class="up">${lv ? boostText(id, boostOf(id, r, lv)) + (to ? ' → ' : '') : ''}${to ? boostText(id, boostOf(id, r, to)).replace(/^\S+ /, lv ? '' : '$&') : ''}</span>`;

const UI = {
  hudT: 0, tab: 'item', sel: null, bq: [], bt: 0,
  show(html, cls = '') { const o = $('modal'); o.className = 'on ' + cls; o.innerHTML = `<div class="panel">${html}</div>`; const f = o.querySelector('[data-focus]'); if (f) f.focus({ preventScroll: true }); },
  hide() { $('modal').className = ''; $('modal').innerHTML = ''; },

  hud(ts) {
    if (ts - this.hudT < 90) return; this.hudT = ts;
    const playing = G.mode !== 'title';
    $('hud').hidden = !playing; if (!playing) return;
    const boss = isBossWave(G.wave);
    $('time').textContent = boss ? 'BOSS' : String(Math.max(0, Math.ceil(WAVE_TIME - G.t)));
    $('pw').textContent = fmtLog(G.P);
    $('th').textContent = fmtLog(G.T);
    $('gems').textContent = G.gems;
    const ev = G.items.some(canEvolve);
    $('gear').classList.toggle('ready', ev || canEnhance());
    $('gearl').textContent = ev ? '進化できる！' : '装備を強化';
    $('coins').textContent = G.coins;
    $('star').classList.toggle('ready', G.coins >= PULL1);
    const key = G.eqS.join();
    if (this.skKey !== key) { this.skKey = key; $('skills').innerHTML = G.eqS.map(id => `<i>${icon(id)}<s></s></i>`).join(''); }
    G.eqS.forEach((id, k) => { const c = hero.sk[id] || 0, s = $('skills').children[k].lastChild; s.style.height = clamp(c / skillCd(id), 0, 1) * 100 + '%'; });
    $('goals').innerHTML = G.goals.map(g => {
      const v = Math.min(g.v, g.need);
      return `<li><span>${GOAL_TYPES[g.k].n(g)}</span><b>${Math.floor(v)}/${g.need}</b><i style="width:${v / g.need * 100}%"></i></li>`;
    }).join('');
    const nf = !boss && G.flags.live ? nowFoe() : null, fk = nf ? nf.n : '';
    if (this.fk !== fk) { this.fk = fk; $('foe').innerHTML = nf ? `<span>${nf.n}</span>${affText(nf)}` : ''; }
    const b = G.flags.boss;
    $('boss').hidden = !(b && !b.dead);
    if (b && !b.dead) { const bk = b.f.n + b.gen; if (this.bk !== bk) { this.bk = bk; $('bossn').innerHTML = b.f.n + genName(b.gen) + affText(b.f); } $('bosshp').textContent = fmtLog(Math.log10(Math.max(b.hp, 1e-9)) + G.sx); $('bossbar').style.width = clamp(b.hp / b.mhp, 0, 1) * 100 + '%'; }
  },
  wave() {
    const z = ZONES[zoneIdx()];
    $('zone').innerHTML = `セクター${G.sector + 1}<br>${z.n}${G.cage ? '<br><em>とげの檻</em>' : ''}${G.mut ? `<br><em>異変：${MUTS[G.mut].n}</em>` : ''}`;
    $('steps').innerHTML = Array.from({ length: WAVES }, (_, i) => `<i class="${isBossWave(i) ? 'b ' : ''}${i < G.wave ? 'done' : i === G.wave ? 'now' : ''}"></i>`).join('');
  },
  banner(kind, top, name, sub, foe) {
    if (kind === 'warn') this.bq = []; // 大事な告知を優先する
    this.bq.push({ kind, top, name, sub, foe });
    if (this.bq.length > 3) this.bq.splice(1, 1);
    if (!this.bt) this.nextBanner();
  },
  nextBanner() {
    const b = this.bq.shift(), el = $('banner');
    if (!b) { this.bt = 0; el.className = ''; return; }
    el.innerHTML = `<small>${esc(b.top)}</small><strong>${esc(b.name)}</strong><span>${esc(b.sub || '')}</span>${b.foe ? affText(b.foe) : ''}`;
    el.className = ''; void el.offsetWidth; el.className = 'on ' + b.kind;
    const ms = (b.sub || '').length > 28 && !b.foe ? 5000 : 2200; el.style.animationDuration = ms - 100 + 'ms'; // 長い説明はゆっくり見せる
    this.bt = setTimeout(() => this.nextBanner(), ms);
  },

  title() {
    const s = loadSave();
    this.show(`
      <h1>星喰い<br>サバイバー</h1>
      <p class="lead">宇宙戦士、未知の惑星の攻略</p>
      ${s ? `<button class="big" data-a="cont" data-focus>つづきから<small>セクター${s.sector + 1}・戦闘力 ${fmtLog(s.P)}</small></button><button data-a="new">はじめから</button>`
          : `<button class="big" data-a="new" data-focus>降下開始</button>`}
      ${!s && hasOldSave() ? '<p class="hint">成長のペースを作り直したため、戦闘力1から新しく始まります。以前の記録は消さずに残してあります。</p>' : ''}
      <p class="hint">画面をドラッグ、または WASD・矢印キーで移動。攻撃は自動。</p>`, 'title');
  },

  reward(why) {
    const cards = this.cards = rollCards();
    Snd.play('item');
    this.show(`
      <h2>${why === 'box' ? '補給コンテナ' : why === 'bonus' ? '降下地点の報酬' : '目標達成'}</h2><p>アイテムを1つ選ぶ</p>
      <div class="cards">${cards.map((c, i) => {
        const it = item(c.id), D = it ? { n: iname(it), d: idesc(it) } : ITEMS[c.id], r = it ? it.r : G.rb;
        const cur = it ? form(it) : 0, nx = formOf(r, it ? it.lv + (c.big ? 5 : 3) : c.big ? 3 : 1);
        return `<button class="card" data-a="card" data-i="${i}" style="--c:${rarColor(r)}" ${i ? '' : 'data-focus'}>
          ${icon(it ? iicon(it) : c.id, 'lg')}<span class="ct"><em>${c.big ? '<u>特大</u> ' : ''}${it ? `強化 Lv${it.lv}→${it.lv + (c.big ? 5 : 3)}` : '新規入手'}</em>
          <b>${chip(ITEMS[c.id].at)}${D.n}</b><span>${D.d}</span>${affTag(ITEMS[c.id].at)}${boostLine(c.id, r, it ? it.lv : 0, it ? it.lv + (c.big ? 5 : 3) : c.big ? 3 : 1)}${nx > cur && it && !BOOST[c.id] ? `<span class="up">性能段階 ${cur}→${nx}</span>` : ''}${it && ITEMS[c.id].w && !it.evo && it.lv < EVO_LV && it.lv + (c.big ? 5 : 3) >= EVO_LV ? '<span class="up">上位武器に進化できるようになる</span>' : ''}</span>
          <span class="mul">${gainText(cardGain(c))}<small>戦闘力</small></span></button>`;
      }).join('')}</div>
      <p class="now">いまの戦闘力 ${fmtLog(G.P)}</p>`);
  },

  inv(tab) {
    if (G.mode !== 'play' || G.flags.won) return;
    G.mode = 'inv'; if (tab) this.tab = tab; else if (this.tab === 'gacha') this.tab = 'item';
    this.sel = this.sel && item(this.sel) ? this.sel : (G.items.find(canEvolve) || G.items[0]).id; this.drawInv();
  },
  drawInv(focus) {
    const T = [['item', '装備'], ['skill', 'スキル'], ['armor', 'アーマー'], ['gacha', 'ガチャ']];
    const y = $('modal').scrollTop;
    this.show(`<div class="tabs" role="tablist">${T.map(([k, n]) => `<button role="tab" aria-selected="${k === this.tab}" data-a="tab" data-id="${k}">${n}</button>`).join('')}</div>
      ${{ item: () => this.tabItem(), skill: () => this.tabSkill(), armor: () => this.tabArmor(), gacha: () => this.tabGacha() }[this.tab]()}
      <button data-a="close" data-focus>戦場に戻る</button>`);
    if (!focus) $('modal').scrollTop = y;
  },
  tabItem() {
    const it = item(this.sel), c = upCost(it), w = ITEMS[it.id].w;
    const gain = upGain(c);
    return `
      <dl class="stat"><div><dt>戦闘力</dt><dd>${fmtLog(G.P)}</dd></div><div><dt>敵の脅威度</dt><dd class="bad">${fmtLog(G.T)}</dd></div><div><dt>最大HP</dt><dd>${fmtLog(G.P + 1)}</dd></div></dl>
      <div class="slots">${Array.from({ length: SLOTS }, (_, k) => {
        const i = G.items[k]; if (!i) return '<span class="slot empty"></span>';
        return `<button class="slot ${i.id === it.id ? 'sel' : ''} ${i.evo ? 'evo' : ''}" data-a="slot" data-id="${i.id}" style="--c:${rarColor(i.r)}" aria-label="${iname(i)}">${icon(iicon(i))}${chip(ITEMS[i.id].at, 'cn')}<em>${rarName(i.r)}</em><b>Lv${i.lv}</b>${evoReady(i) ? '<u>進化</u>' : ''}</button>`;
      }).join('')}</div>
      <div class="detail" style="--c:${rarColor(it.r)}">${icon(iicon(it), 'lg')}<div><b>${chip(ITEMS[it.id].at)}${iname(it)}</b><span>${idesc(it)}</span>${affTag(ITEMS[it.id].at)}${BOOST[it.id] ? boostLine(it.id, it.r, it.lv) + '<span>装備中の武器とスキルすべてに効く。レベルごとに伸びる</span>' : ''}<span>${rarName(it.r)}${BOOST[it.id] ? '' : `・性能段階 ${form(it)}/6`}${w ? `・攻撃の分担 ${Math.round(S.val[it.id] / Object.values(S.val).reduce((a, b) => a + b, 0) * 100)}%` : ''}</span></div></div>
      ${w && !it.evo ? `<button class="evob" data-a="evolve" ${canEvolve(it) ? '' : 'disabled'}>${icon(it.id + 'X', 'lg')}<span><b>上位武器「${EVO[it.id].n}」に進化</b><span>${EVO[it.id].d}</span><span>${it.lv < EVO_LV ? `Lv${EVO_LV}で解放（いまLv${it.lv}）` : `クリスタル ${EVO_COST}（所持 ${G.gems}）`}</span></span></button>` : ''}
      <button class="big" data-a="enh" ${G.gems < c ? 'disabled' : ''}>強化する（クリスタル ${c}）<small>${G.gems < c ? `所持 ${G.gems}` : `${BOOST[it.id] ? boostText(it.id, boostOf(it.id, it.r, it.lv)) + '→' + boostText(it.id, boostOf(it.id, it.r, it.lv + 1)).replace(/^\S+ /, '') : `レベル ${it.lv}→${it.lv + 1}`}・戦闘力 ${gainText(gain)}`}</small></button>
      <button data-a="enhall" ${canEnhance() ? '' : 'disabled'}>まとめて強化（所持 ${G.gems}）</button>`;
  },
  stars(n) { const hi = Math.max(0, n - 5), lo = Math.min(5, n) - hi; return `<span class="stars" role="img" aria-label="星${n}"><u>${'★'.repeat(hi)}</u>${'★'.repeat(lo)}<i>${'★'.repeat(5 - hi - lo)}</i></span>`; }, // 6個目からは色が変わる
  tabSkill() {
    return `<p>${SK_SLOTS}つまで装備でき、戦闘中に自動で発動する。</p>
      <p class="hint">${['chrono', 'giga'].map(id => { const i = item(id); return `${ITEMS[id].n}：${i ? `<b class="num2">${boostText(id, boostOf(id, i.r, i.lv))}</b>` : 'なし'}`; }).join('<br>')}</p>
      <div class="rows">${Object.keys(SKILLS).map(id => { const st = G.sk[id] || 0, on = G.eqS.includes(id), D = SKILLS[id];
        return `<button class="row ${on ? 'on' : ''}" data-a="eqs" data-id="${id}" aria-pressed="${on}" ${st ? '' : 'disabled'}>${icon(id)}<span><b>${D.n}</b><span>${D.d}</span></span><em>${st ? `${this.stars(st)}<small>${on ? '装備中 ' : ''}待ち${skillCd(id).toFixed(1)}秒</small>` : '未入手'}</em></button>`; }).join('')}</div>`;
  },
  tabArmor() {
    const tot = Object.keys(SERIES).map(sr => { const v = Object.values(G.eqA).filter(id => ARMORS[id].sr === sr).reduce((a, id) => a + armorVal(id, G.ar[id]), 0); return v ? SERIES[sr].t(v) : ''; }).filter(Boolean);
    return `<p>部位ごとに1つ装備できる。${tot.length ? `<br><b class="num2">${tot.join('・')}</b>` : ''}</p>
      <div class="arm"><span></span>${Object.values(SERIES).map(q => `<b style="color:${q.c}">${q.n}</b>`).join('')}
      ${Object.keys(PARTS).map(p => `<b>${PARTS[p]}</b>` + Object.keys(SERIES).map(sr => { const id = p + '_' + sr, st = G.ar[id] || 0, on = G.eqA[p] === id;
        return `<button class="acell ${on ? 'on' : ''}" style="--c:${SERIES[sr].c}" data-a="eqa" data-id="${id}" aria-pressed="${on}" aria-label="${ARMORS[id].n}" ${st ? '' : 'disabled'}>${icon(id)}${st ? this.stars(st) + `<small>${on ? '装備中' : armorVal(id, st) + '%'}</small>` : '<small>未入手</small>'}</button>`; }).join('')).join('')}</div>
      <ul class="sets">${Object.keys(SERIES).map(sr => `<li class="${S.set === sr ? 'on' : ''}"><b style="color:${SERIES[sr].c}">${SERIES[sr].n}</b><span>${SERIES[sr].d}<br>${SERIES[sr].set}</span></li>`).join('')}</ul>`;
  },
  tabGacha() {
    const box = (k, n, d, ics) => `<section class="mach"><div>${ics.map(i => icon(i)).join('')}</div><h3>${n}</h3><p>${d}</p>
      <div class="two"><button data-a="buy" data-k="${k}" data-n="1" ${G.coins < PULL1 ? 'disabled' : ''}>1回<small>コイン ${PULL1}</small></button><button class="hot" data-a="buy" data-k="${k}" data-n="10" ${G.coins < PULL10 ? 'disabled' : ''}>10回<small>コイン ${PULL10}・銀以上1つ確定</small></button></div></section>`;
    return `<p class="coinl">スターコイン <b>${G.coins}</b></p>
      ${box('sk', 'スキルガチャ', '全8種。自動で発動する技', ['nova', 'meteor', 'freeze', 'slash'])}
      ${box('ar', 'アーマーガチャ', '全12種。割合で効く防具', ['head_van', 'body_gua', 'arm_sco', 'leg_van'])}
      <ul class="odds">${GRADES.map(g => `<li><span style="color:${g.c}">${g.n}</span><b>${Math.round(g.p * 100)}%</b><span>★+${g.star}</span></li>`).join('')}</ul>
      <p class="hint">種類の出やすさはすべて同じ。同じものを引くと★が上がり、★10を超えたぶんは戦闘力に変わる。コインは目標達成で${COIN.goal}、大型個体で${COIN.elite}、中ボスで${COIN.mid}、ボスで${COIN.boss}もらえる（課金はありません）。</p>`;
  },
  buy(k, n) {
    const R = pull(k, n); if (!R) return;
    Snd.play('spin'); this.lastK = k;
    const best = R.reduce((a, b) => b.gr.star > a.gr.star ? b : a).gr;
    this.show(`<h2>${k === 'sk' ? 'スキルガチャ' : 'アーマーガチャ'}</h2><div class="press cap" style="--g:${best.c}"><span></span></div>`);
    setTimeout(() => {
      Snd.play(best.star > 1 ? 'rare' : 'item');
      const nm = id => (SKILLS[id] || ARMORS[id]).n;
      this.show(`<h2>結果</h2><div class="res ${n === 1 ? 'one' : ''}">${R.map((o, i) => `<div style="--c:${o.gr.c};animation-delay:${i * 60}ms">${icon(o.id, n === 1 ? 'lg' : '')}<b>${nm(o.id)}</b>${this.stars(o.now)}<em>${!o.was ? '新入手' : o.now > o.was ? `★${o.was}→${o.now}` : ''}${o.over ? ` 戦闘力 ${gainText(o.bonus)}` : ''}</em></div>`).join('')}</div>
        <button class="big" data-a="buy" data-k="${k}" data-n="${n}" ${G.coins < (n === 10 ? PULL10 : PULL1) ? 'disabled' : ''}>もう一度（所持コイン ${G.coins}）</button>
        <button data-a="tab" data-id="${k === 'sk' ? 'skill' : 'armor'}">装備を見る</button><button data-a="tab" data-id="gacha" data-focus>ガチャに戻る</button>`);
    }, 950);
  },
  evolve(it) {
    if (!evolve(it)) return;
    save(); Snd.play('win');
    this.show(`<h2>武器進化</h2><div class="evoshow">${icon(it.id, 'lg')}<span>→</span>${icon(it.id + 'X', 'xl')}</div>
      <p><b class="ename">${EVO[it.id].n}</b><br>${EVO[it.id].d}</p><p class="hint">圧縮ガチャで残れば、進化した姿のまま引き継がれる。</p>
      <button class="big" data-a="close" data-focus>戦場に戻る</button><button data-a="tab" data-id="item">装備を見る</button>`);
  },

  pause() {
    if (G.mode !== 'play') return;
    G.mode = 'pause';
    if (!G.flags.won) save(); // 1ウェーブが長いので、中断したときにも保存する
    const ids = [...FOE_IDS, ...BOSS_IDS].filter(id => G.rec[id] && G.rec[id].lg);
    this.show(`
      <h2>一時停止</h2>
      <button class="big" data-a="close" data-focus>つづける</button>
      ${this.here()}
      <button data-a="snd">サウンド：${Snd.on ? 'オン' : 'オフ'}</button>
      <button data-a="quit">タイトルへ<small>このウェーブの最初から再開できる</small></button>
      <p class="hint">プレイ時間 ${Math.floor(G.time / 3600)}時間${Math.floor(G.time / 60) % 60}分・戦闘力 ${fmtLog(G.P)}</p>
      <p class="hint">${Object.values(ATTRS).map(a => `<b class="at" style="--a:${a.c}">${a.k}</b>${a.n}`).join(' ')}<br>弱点は${WEAK}倍、耐性は${RESIST}倍。斬撃は赤い弾を消せる（紫の弾は消せない）。</p>
      <h3>撃破した敵</h3>
      <ul class="dex">${ids.map(id => { const r = G.rec[id], f = FOES[id] || BOSSES[id]; return `<li><img src="${this.foeImg(id, r.gen)}" alt=""><span><b>${f.n}${genName(r.gen)}</b>最大HP ${fmtLog(r.lg)}${affText(f)}</span><em>${r.kills}体</em></li>`; }).join('') || '<li><span>まだいない</span></li>'}</ul>`);
  },
  foeImg(id, g) { try { return sprite(id, g).toDataURL(); } catch (e) { return 'sprites/' + id + '.png'; } },

  dead() {
    this.show(`<h2 class="bad">戦闘不能</h2><p>装備と強化は失われません。<br>脅威度が少し下がった状態で、このウェーブの最初から再挑戦できます。</p>
      <button class="big" data-a="retry" data-focus>再挑戦する</button><button data-a="quit">タイトルへ</button>`);
  },

  gacha() {
    this.keep = null; this.bq = []; Snd.boss = false; this.drawGacha();
  },
  nextFoes() { // 次のセクターの敵と弱点。残す武器を選ぶ手がかりにする
    const ids = [...new Set([0, 1, 2, 3, 5, 6, 7, 8].map(w => headline(G.sector + 1, w)))], boss = BOSS_IDS[G.bossN % BOSS_IDS.length];
    return `<div class="nextf"><small>次のセクターの敵と弱点</small><div>${[...ids, boss].map(id => `<span title="${(FOES[id] || BOSSES[id]).n}"><img src="${this.foeImg(id, 0)}" alt="${(FOES[id] || BOSSES[id]).n}">${chip((FOES[id] || BOSSES[id]).weak)}</span>`).join('')}</div></div>`;
  },
  drawGacha() {
    this.show(`
      <h2>装備圧縮ガチャ</h2>
      <p>${G.items.length}個の装備を${Math.min(3, G.items.length)}個の上位装備に圧縮する。いまの戦闘力 <b class="num">${fmtLog(G.P)}</b> は必ず引き継がれ、このセクターでためた成長のぶんだけさらに上がる。</p>
      <div class="slots">${G.items.map(i => `<button class="slot ${this.keep === i.id ? 'sel' : ''}" data-a="keep" data-id="${i.id}" style="--c:${rarColor(i.r)}" aria-label="${iname(i)}">${icon(iicon(i))}${chip(ITEMS[i.id].at, 'cn')}<em>${this.keep === i.id ? '確定' : rarName(i.r)}</em><b>Lv${i.lv}</b></button>`).join('')}</div>
      <p class="hint">タップした1種類は必ず残る。ほかはレベルが高い武器と上位武器ほど残りやすい。スキルとアーマーは対象外で、必ず残る。</p>
      ${this.nextFoes()}
      <ul class="odds">${ROLLS.map(r => `<li><span>${r.n}</span><b>${Math.round(r.p * 100)}%</b><span>戦闘力 ${gainText(G.pot.gacha * r.u)}・ランク +${r.up}</span></li>`).join('')}</ul>
      <button class="big" data-a="pull" data-focus>圧縮する</button>`);
  },
  pull() {
    const R = gacha(this.keep); Snd.play('spin');
    this.show(`<h2>圧縮中</h2><div class="press">${R.old.map((i, k) => `<i style="--a:${k / R.old.length * 360}deg">${icon(iicon(i))}</i>`).join('')}<span></span></div>`);
    const step = k => {
      if (k < R.res.length) Snd.play(R.res[k].roll.u > 1 ? 'rare' : 'item');
      const done = k >= R.res.length;
      this.show(`<h2>圧縮結果</h2><div class="cards">${R.res.map((i, j) => j <= k ? `<div class="card ${j === k ? 'pop' : ''}" style="--c:${rarColor(i.r)}">${icon(iicon(i), 'lg')}<span class="ct"><em>${i.roll.n}</em><b>${chip(ITEMS[i.id].at)}${iname(i)}</b><span>レア度 ${rarName(i.r)}${BOOST[i.id] ? '・' + boostText(i.id, boostOf(i.id, i.r, i.lv)) : `・性能段階 ${form(i)}`}</span></span><span class="mul">${gainText(R.pot * i.roll.u)}<small>成長</small></span></div>` : '<div class="card hid">?</div>').join('')}</div>
        ${done ? `<p class="jump"><span>${fmtLog(R.before)}</span>→<b>${fmtLog(R.after)}</b></p><p class="hint">3つの平均で、戦闘力 ${gainText(R.after - R.before)}</p><p>戦闘力の上昇に反応して、惑星の生物も強くなった。</p><button class="big" data-a="next" data-focus>次の行き先を選ぶ</button>` : ''}`);
      if (!done) setTimeout(() => step(k + 1), 650); else Snd.play('win');
    };
    setTimeout(() => step(0), 1100);
  },

  route() {
    const R = this.routes = rollRoutes();
    this.show(`<h2>セクター${G.sector + 2}の降下地点</h2><p>地形と異変を見て、行き先を1つ選ぶ。</p>
      <div class="cards">${R.map((r, i) => { const z = ZONES[r.zone];
        return `<button class="route" data-a="route" data-i="${i}" style="--z:${z.b};--p:${z.p}" ${i ? '' : 'data-focus'}>
          ${r.cage ? `<img class="map" src="${arenaMap(r.zone)}" alt="間取り">` : ''}<b>${z.n}</b><span class="g">${z.g}</span><span>${z.h}</span>
          <span class="k ${r.cage ? 'cage' : ''}"><i>広さ</i>${r.cage ? 'とげの檻：' + z.cg : '無限：どこまでも動ける'}</span>
          ${r.mut ? `<span class="m"><i>異変</i>${MUTS[r.mut].n}：${mutText(r.mut, r.up, r.down)}</span>` : '<span class="m no"><i>異変</i>なし</span>'}
          <span class="b"><i>報酬</i>${r.bonus ? BONUS[r.bonus].n : 'なし'}</span></button>`; }).join('')}</div>`);
  },
  here() { const z = ZONES[zoneIdx()]; return `<div class="here"><b>${z.n}：${z.g}</b><span>${z.h}</span>${G.cage ? `<span class="m">とげの檻：${z.cg}。とげに触れるとダメージ。敵の弾はブロックで防げる</span>` : ''}${G.mut ? `<span class="m">異変「${MUTS[G.mut].n}」：${mutText(G.mut, G.mutUp, G.mutDown)}</span>` : ''}</div>`; },

  act(b) {
    const a = b.dataset.a; Snd.init();
    if (a !== 'card' && a !== 'pull') Snd.play('ui');
    switch (a) {
      case 'new':
        if (loadSave() && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'いまの記録を消して始める'; return; }
        newGame(); startWave(true); save(); this.hide(); G.mode = 'play'; this.banner('new', ZONES[0].n, ZONES[0].g, ZONES[0].h); break;
      case 'cont': resume(loadSave()); this.hide(); G.mode = 'play'; break;
      case 'card': { const c = this.cards[+b.dataset.i]; if (!c) return; takeCard(c); Snd.play('item'); this.hide(); G.mode = 'play'; hero.inv = Math.max(hero.inv, .8); break; }
      case 'tab': this.tab = b.dataset.id; this.drawInv(true); break;
      case 'eqs': equipSkill(b.dataset.id); this.drawInv(); break;
      case 'eqa': equipArmor(b.dataset.id); this.drawInv(); break;
      case 'buy': this.buy(b.dataset.k, +b.dataset.n); break;
      case 'evolve': this.evolve(item(this.sel)); break;
      case 'slot': this.sel = b.dataset.id; this.drawInv(); break;
      case 'enh': enhance(item(this.sel)); this.drawInv(); break;
      case 'enhall': enhanceAll(); this.drawInv(); break;
      case 'close': this.hide(); G.mode = 'play'; hero.inv = Math.max(hero.inv, .5); break;
      case 'snd': Snd.set(!Snd.on); try { localStorage.setItem('hoshikui-snd', Snd.on ? '1' : '0'); } catch (e) {} b.textContent = 'サウンド：' + (Snd.on ? 'オン' : 'オフ'); break;
      case 'quit': newGame(); this.bq = []; this.title(); break;
      case 'retry': retryWave(); this.hide(); break;
      case 'keep': this.keep = this.keep === b.dataset.id ? null : b.dataset.id; this.drawGacha(); break;
      case 'pull': this.pull(); break;
      case 'next': this.route(); break;
      case 'route': { const r = this.routes[+b.dataset.i]; this.hide(); nextSector(r); break; }
    }
  },
};

/* ---------- 入力 ---------- */
function setupInput() {
  const keys = {}, stick = $('stick'), knob = $('knob'); let pid = null, sx = 0, sy = 0;
  const upd = () => {
    if (pid !== null) return;
    const k = (...a) => a.some(c => keys[c]) ? 1 : 0;
    input.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); input.y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
  };
  addEventListener('keydown', e => {
    keys[e.code] = true; upd();
    if (/^Arrow|Space/.test(e.code) && G.mode === 'play') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (G.mode === 'play') UI.pause(); else if (G.mode === 'pause' || G.mode === 'inv') { UI.hide(); G.mode = 'play'; } }
    if (e.code === 'KeyG' && G.mode === 'play') UI.inv('gacha');
    if (e.code === 'KeyE') { if (G.mode === 'play') UI.inv(); else if (G.mode === 'inv') { UI.hide(); G.mode = 'play'; } }
    if (G.mode === 'reward' && /^Digit[123]$/.test(e.code)) { const c = document.querySelectorAll('#modal .card')[+e.code[5] - 1]; if (c) c.click(); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; upd(); });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; upd(); });
  cv.addEventListener('pointerdown', e => {
    Snd.init(); if (pid !== null) return;
    pid = e.pointerId; sx = e.clientX; sy = e.clientY; try { cv.setPointerCapture(pid); } catch (_) {}
    stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.className = 'on'; knob.style.transform = '';
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    let x = (e.clientX - sx) / 48, y = (e.clientY - sy) / 48; const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    input.x = l < .15 ? 0 : x; input.y = l < .15 ? 0 : y;
    knob.style.transform = `translate(${x * 38}px,${y * 38}px)`;
  });
  const up = e => { if (e.pointerId !== pid) return; pid = null; input.x = input.y = 0; stick.className = ''; upd(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  $('modal').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) UI.act(b); });
  $('gear').addEventListener('click', () => { Snd.init(); UI.inv(); });
  $('star').addEventListener('click', () => { Snd.init(); UI.inv('gacha'); });
  $('pause').addEventListener('click', () => { Snd.init(); UI.pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) UI.pause(); });
}

async function boot() {
  cv = $('cv'); cx = cv.getContext('2d', { alpha: false });
  await loadSprites();
  try { Snd.on = localStorage.getItem('hoshikui-snd') !== '0'; } catch (e) {}
  resize(); addEventListener('resize', resize);
  newGame(); setupInput(); UI.title(); requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) // 新しい版が届いたら、タイトル画面にいるときだけ切り替える
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (G.mode === 'title') location.reload(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('off').hidden = false; }).catch(() => {});
  }
}
boot();
