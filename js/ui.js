'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = (id, c = '') => `<img class="ic ${c}" src="${iconUrl(id)}" alt="">`;

const UI = {
  hudT: 0, sel: null, bq: [], bt: 0,
  show(html, cls = '') { const o = $('modal'); o.className = 'on ' + cls; o.innerHTML = `<div class="panel">${html}</div>`; const f = o.querySelector('[data-focus]'); if (f) f.focus({ preventScroll: true }); },
  hide() { $('modal').className = ''; $('modal').innerHTML = ''; },

  hud(ts) {
    if (ts - this.hudT < 90) return; this.hudT = ts;
    const playing = G.mode !== 'title';
    $('hud').hidden = !playing; if (!playing) return;
    const boss = G.wave === WAVES - 1;
    $('time').textContent = boss ? 'BOSS' : String(Math.max(0, Math.ceil(WAVE_TIME - G.t)));
    $('pw').textContent = fmtLog(G.P);
    $('th').textContent = fmtLog(G.T);
    $('gems').textContent = G.gems;
    $('gear').classList.toggle('ready', canEnhance());
    $('goals').innerHTML = G.goals.map(g => {
      const v = Math.min(g.v, g.need);
      return `<li><span>${GOAL_TYPES[g.k].n(g)}</span><b>${Math.floor(v)}/${g.need}</b><i style="width:${v / g.need * 100}%"></i></li>`;
    }).join('');
    const b = G.flags.boss;
    $('boss').hidden = !(b && !b.dead);
    if (b && !b.dead) { $('bossn').textContent = b.f.n + genName(b.gen); $('bosshp').textContent = fmtLog(Math.log10(Math.max(b.hp, 1e-9)) + G.sx); $('bossbar').style.width = clamp(b.hp / b.mhp, 0, 1) * 100 + '%'; }
  },
  wave() {
    const z = ZONES[G.sector % ZONES.length];
    $('zone').innerHTML = `セクター${G.sector + 1}<br>${z.n}`;
    $('steps').innerHTML = [0, 1, 2, 3].map(i => `<i class="${i < G.wave ? 'done' : i === G.wave ? 'now' : ''}">${i === 3 ? 'B' : i + 1}</i>`).join('');
  },
  banner(kind, top, name, sub) {
    if (kind === 'warn') this.bq = []; // 大事な告知を優先する
    this.bq.push({ kind, top, name, sub });
    if (this.bq.length > 3) this.bq.splice(1, 1);
    if (!this.bt) this.nextBanner();
  },
  nextBanner() {
    const b = this.bq.shift(), el = $('banner');
    if (!b) { this.bt = 0; el.className = ''; return; }
    el.innerHTML = `<small>${esc(b.top)}</small><strong>${esc(b.name)}</strong><span>${esc(b.sub || '')}</span>`;
    el.className = ''; void el.offsetWidth; el.className = 'on ' + b.kind;
    this.bt = setTimeout(() => this.nextBanner(), 2200);
  },

  title() {
    const s = loadSave();
    this.show(`
      <h1>星喰い<br>サバイバー</h1>
      <p class="lead">宇宙戦士、未知の惑星の攻略</p>
      ${s ? `<button class="big" data-a="cont" data-focus>つづきから<small>セクター${s.sector + 1}・戦闘力 ${fmtLog(s.items.reduce((a, i) => logAdd(a, i.pw), -Infinity))}</small></button><button data-a="new">はじめから</button>`
          : `<button class="big" data-a="new" data-focus>降下開始</button>`}
      <p class="hint">画面をドラッグ、または WASD・矢印キーで移動。攻撃は自動。</p>`, 'title');
  },

  reward(why) {
    const cards = this.cards = rollCards();
    Snd.play('item');
    this.show(`
      <h2>${why === 'box' ? '補給コンテナ' : '目標達成'}</h2><p>アイテムを1つ選ぶ</p>
      <div class="cards">${cards.map((c, i) => {
        const it = item(c.id), D = ITEMS[c.id], r = it ? it.r : G.rb;
        const cur = it ? form(it) : 0, nx = Math.min(6, 1 + r + Math.floor(((it ? it.lv + (c.big ? 5 : 3) : c.big ? 3 : 1) - 1) / 4));
        return `<button class="card" data-a="card" data-i="${i}" style="--c:${rarColor(r)}" ${i ? '' : 'data-focus'}>
          ${icon(c.id, 'lg')}<span class="ct"><em>${c.big ? '<u>特大</u> ' : ''}${it ? `強化 Lv${it.lv}→${it.lv + (c.big ? 5 : 3)}` : '新規入手'}</em>
          <b>${D.n}</b><span>${D.d}</span>${nx > cur && it ? `<span class="up">性能段階 ${cur}→${nx}</span>` : ''}</span>
          <span class="mul">×${(1 + cardGain(c)).toFixed(1)}<small>戦闘力</small></span></button>`;
      }).join('')}</div>
      <p class="now">いまの戦闘力 ${fmtLog(G.P)}</p>`);
  },

  inv() {
    if (G.mode !== 'play') return;
    G.mode = 'inv'; this.sel = this.sel && item(this.sel) ? this.sel : G.items[0].id; this.drawInv();
  },
  drawInv() {
    const it = item(this.sel), D = ITEMS[it.id], c = upCost(it);
    const after = G.items.reduce((a, i) => logAdd(a, i === it ? upgraded(i) : i.pw), -Infinity);
    this.show(`
      <h2>装備</h2>
      <dl class="stat"><div><dt>戦闘力</dt><dd>${fmtLog(G.P)}</dd></div><div><dt>敵の脅威度</dt><dd class="bad">${fmtLog(G.T)}</dd></div><div><dt>最大HP</dt><dd>${fmtLog(G.P + 1)}</dd></div></dl>
      <div class="slots">${Array.from({ length: SLOTS }, (_, k) => {
        const i = G.items[k]; if (!i) return '<span class="slot empty"></span>';
        return `<button class="slot ${i.id === it.id ? 'sel' : ''}" data-a="slot" data-id="${i.id}" style="--c:${rarColor(i.r)}" aria-label="${ITEMS[i.id].n}">${icon(i.id)}<em>${rarName(i.r)}</em><b>Lv${i.lv}</b></button>`;
      }).join('')}</div>
      <div class="detail" style="--c:${rarColor(it.r)}">${icon(it.id, 'lg')}<div><b>${D.n}</b><span>${D.d}</span><span>力 ${fmtLog(it.pw)}・性能段階 ${form(it)}/6</span></div></div>
      <button class="big" data-a="enh" ${G.gems < c ? 'disabled' : ''}>強化する（クリスタル ${c}）<small>戦闘力 ${fmtLog(G.P)} → ${fmtLog(after)}</small></button>
      <button data-a="enhall" ${canEnhance() ? '' : 'disabled'}>まとめて強化（所持 ${G.gems}）</button>
      <button data-a="close" data-focus>戦場に戻る</button>`);
  },

  pause() {
    if (G.mode !== 'play') return;
    G.mode = 'pause';
    const ids = [...FOE_IDS, ...BOSS_IDS].filter(id => G.rec[id] && G.rec[id].lg);
    this.show(`
      <h2>一時停止</h2>
      <button class="big" data-a="close" data-focus>つづける</button>
      <button data-a="snd">サウンド：${Snd.on ? 'オン' : 'オフ'}</button>
      <button data-a="quit">タイトルへ<small>このウェーブの最初から再開できる</small></button>
      <h3>撃破した敵</h3>
      <ul class="dex">${ids.map(id => { const r = G.rec[id], f = FOES[id] || BOSSES[id]; return `<li><img src="${this.foeImg(id, r.gen)}" alt=""><span><b>${f.n}${genName(r.gen)}</b>最大HP ${fmtLog(r.lg)}</span><em>${r.kills}体</em></li>`; }).join('') || '<li><span>まだいない</span></li>'}</ul>`);
  },
  foeImg(id, g) { try { return sprite(id, g).toDataURL(); } catch (e) { return 'sprites/' + id + '.png'; } },

  dead() {
    this.show(`<h2 class="bad">戦闘不能</h2><p>装備と強化は失われません。<br>脅威度が少し下がった状態で、このウェーブの最初から再挑戦できます。</p>
      <button class="big" data-a="retry" data-focus>再挑戦する</button><button data-a="quit">タイトルへ</button>`);
  },

  gacha() {
    this.keep = null; this.bq = []; Snd.boss = false; this.drawGacha();
  },
  drawGacha() {
    this.show(`
      <h2>装備圧縮ガチャ</h2>
      <p>${G.items.length}個の装備を${Math.min(3, G.items.length)}個の上位装備に圧縮する。いまの戦闘力 <b class="num">${fmtLog(G.P)}</b> は必ず引き継がれ、結果に応じてさらに倍になる。</p>
      <div class="slots">${G.items.map(i => `<button class="slot ${this.keep === i.id ? 'sel' : ''}" data-a="keep" data-id="${i.id}" style="--c:${rarColor(i.r)}" aria-label="${ITEMS[i.id].n}">${icon(i.id)}<em>${this.keep === i.id ? '確定' : rarName(i.r)}</em><b>Lv${i.lv}</b></button>`).join('')}</div>
      <p class="hint">タップした1種類は必ず残る。ほかはレベルが高いほど残りやすい。</p>
      <ul class="odds">${ROLLS.map(r => `<li><span>${r.n}</span><b>${Math.round(r.p * 100)}%</b><span>力 ×${r.x}・レア度 +${r.up}</span></li>`).join('')}</ul>
      <button class="big" data-a="pull" data-focus>圧縮する</button>`);
  },
  pull() {
    const R = gacha(this.keep); Snd.play('spin');
    this.show(`<h2>圧縮中</h2><div class="press">${R.old.map((i, k) => `<i style="--a:${k / R.old.length * 360}deg">${icon(i.id)}</i>`).join('')}<span></span></div>`);
    const step = k => {
      if (k < R.res.length) Snd.play(R.res[k].roll.x > 2 ? 'rare' : 'item');
      const done = k >= R.res.length;
      this.show(`<h2>圧縮結果</h2><div class="cards">${R.res.map((i, j) => j <= k ? `<div class="card ${j === k ? 'pop' : ''}" style="--c:${rarColor(i.r)}">${icon(i.id, 'lg')}<span class="ct"><em>${i.roll.n}</em><b>${ITEMS[i.id].n}</b><span>レア度 ${rarName(i.r)}・性能段階 ${form(i)}</span></span><span class="mul">×${i.roll.x}<small>力</small></span></div>` : '<div class="card hid">?</div>').join('')}</div>
        ${done ? `<p class="jump"><span>${fmtLog(R.before)}</span>→<b>${fmtLog(R.after)}</b></p><p>戦闘力の上昇に反応して、惑星の生物も強くなった。</p><button class="big" data-a="next" data-focus>セクター${G.sector + 2}へ降下</button>` : ''}`);
      if (!done) setTimeout(() => step(k + 1), 650); else Snd.play('win');
    };
    setTimeout(() => step(0), 1100);
  },

  act(b) {
    const a = b.dataset.a; Snd.init();
    if (a !== 'card' && a !== 'pull') Snd.play('ui');
    switch (a) {
      case 'new':
        if (loadSave() && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'いまの記録を消して始める'; return; }
        newGame(); startWave(true); save(); this.hide(); G.mode = 'play'; break;
      case 'cont': resume(loadSave()); this.hide(); G.mode = 'play'; break;
      case 'card': { const c = this.cards[+b.dataset.i]; if (!c) return; takeCard(c); Snd.play('item'); this.hide(); G.mode = 'play'; hero.inv = Math.max(hero.inv, .8); break; }
      case 'slot': this.sel = b.dataset.id; this.drawInv(); break;
      case 'enh': enhance(item(this.sel)); this.drawInv(); break;
      case 'enhall': enhanceAll(); this.drawInv(); break;
      case 'close': this.hide(); G.mode = 'play'; hero.inv = Math.max(hero.inv, .5); break;
      case 'snd': Snd.set(!Snd.on); try { localStorage.setItem('hoshikui-snd', Snd.on ? '1' : '0'); } catch (e) {} b.textContent = 'サウンド：' + (Snd.on ? 'オン' : 'オフ'); break;
      case 'quit': newGame(); this.bq = []; this.title(); break;
      case 'retry': retryWave(); this.hide(); break;
      case 'keep': this.keep = this.keep === b.dataset.id ? null : b.dataset.id; this.drawGacha(); break;
      case 'pull': this.pull(); break;
      case 'next': this.hide(); nextSector(); break;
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
  $('pause').addEventListener('click', () => { Snd.init(); UI.pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) UI.pause(); });
}

async function boot() {
  cv = $('cv'); cx = cv.getContext('2d', { alpha: false });
  await loadSprites();
  try { Snd.on = localStorage.getItem('hoshikui-snd') !== '0'; } catch (e) {}
  resize(); addEventListener('resize', resize);
  newGame(); setupInput(); UI.title(); requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('off').hidden = false; }).catch(() => {});
  }
}
boot();
