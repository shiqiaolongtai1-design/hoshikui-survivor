'use strict';
/* ---------- 巨大数の扱い ----------
 * 成長する値は「10を底とする対数」で持つ（1兆 = 12、1垓 = 20）。
 * 戦闘中の計算は 10^G.sx で割った小さな普通の数だけで行い、
 * 画面に出すときだけ G.sx を足して「万・億・兆…」に直す。
 * そのため、どれだけインフレしても1フレームの計算量は変わらない。
 */
const UNITS = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極', '恒河沙', '阿僧祇', '那由他', '不可思議', '無量大数'];

function fmtLog(lg) {
  if (!(lg > -1)) return '0';
  let k = Math.max(0, Math.floor(lg / 4 + 1e-9));
  let m = Math.pow(10, lg - k * 4);
  if (k === 0) return m < 9.95 ? String(+m.toFixed(1)) : String(Math.round(m));
  if (m >= 9999.5) { m /= 10000; k++; }
  if (k >= UNITS.length) return m1(Math.pow(10, lg - Math.floor(lg))) + '×10^' + Math.floor(lg);
  return m1(m) + UNITS[k];
}
function m1(m) { return m < 10 ? m.toFixed(2) : m < 100 ? m.toFixed(1) : String(Math.round(m)); }
function logAdd(a, b) { // log10(10^a + 10^b)
  if (a < b) { const t = a; a = b; b = t; }
  return b === -Infinity ? a : a + Math.log10(1 + Math.pow(10, b - a));
}

/* ---------- 成長のペース ----------
 * 戦闘力 1 から始めて、続けて遊ぶと PACE.hours 時間で 1無量大数（10の68乗）に届く。
 * 成長の「もと」は戦っている時間に比例してたまり、カード・強化・圧縮ガチャがそれを取り出す。
 * 遊び方が違っても、かかる時間が大きくずれないようにするため。
 * 序盤は桁が早く増え、後半ほどゆっくりになる（PACE.curve が大きいほど差が開く）。
 */
const PACE = { hours: 52, menu: .07, goal: 68, curve: 1.43, soft: 1 }; // menu = 選択画面を見ている時間の割合
const SHARE = { card: .35, up: .2, gacha: .45 };
const PACE_K = Math.pow(PACE.goal + PACE.soft, PACE.curve) - Math.pow(PACE.soft, PACE.curve);
// 戦闘力の対数 L のときに、1秒で増える桁数
const paceRate = L => PACE_K / (PACE.curve * Math.pow(Math.max(0, L) + PACE.soft, PACE.curve - 1)) / (PACE.hours * (1 - PACE.menu) * 3600);
// 戦闘力の対数 L に届くまでの想定プレイ時間（時間）
const paceHours = L => PACE.hours * (Math.pow(L + PACE.soft, PACE.curve) - Math.pow(PACE.soft, PACE.curve)) / PACE_K;
const gainText = lg => { const m = Math.pow(10, lg); return m >= 2 ? '×' + m.toFixed(1) : '+' + ((m - 1) * 100).toFixed(m < 1.1 ? 1 : 0) + '%'; };

/* ---------- アイテム ---------- */
/* 属性。弱点なら WEAK 倍、耐性なら RESIST 倍。斬撃は敵の通常弾を消せる */
const ATTRS = {
  blade: { k: '斬', n: '斬撃', c: '#e8ecff' },
  shot:  { k: '弾', n: '射撃', c: '#ffb35c' },
  beam:  { k: '光', n: '光線', c: '#7deaf0' },
  volt:  { k: '雷', n: '電撃', c: '#ffe14d' },
  grav:  { k: '重', n: '重力', c: '#c79bff' },
};
const WEAK = 1.6, RESIST = .65;
const affinity = (f, at) => !at ? 1 : f.weak === at ? WEAK : f.res === at ? RESIST : 1;

const ITEMS = {
  blaster: { n: 'プラズマブラスター', w: 1, at: 'shot', d: '近くの敵を自動で撃つ' },
  saber:   { n: 'オービットセイバー', w: 1, at: 'blade', d: '周囲を回る刃。敵の弾も消す' },
  missile: { n: 'ホーミングミサイル', w: 1, at: 'shot', d: '追尾して爆発する' },
  coil:    { n: 'サンダーコイル',     w: 1, at: 'volt', d: '複数の敵に落雷する' },
  field:   { n: '重力フィールド',     w: 1, at: 'grav', d: '足元の敵を削り、遅くする' },
  laser:   { n: 'サテライトレーザー', w: 1, at: 'beam', d: '一直線をまとめて貫く' },
  chakram: { n: 'ムーンチャクラム',   w: 1, at: 'blade', d: '往復して敵を切り裂き、弾も消す' },
  chrono:  { n: 'クロノチップ',       w: 0, d: '武器とスキルの間隔を短くする' },
  giga:    { n: 'ギガントコア',       w: 0, d: '武器とスキルを大きくする' },
  boots:   { n: 'ジェットブーツ',     w: 0, d: '移動が速くなる' },
  magnet:  { n: 'マグネットコア',     w: 0, d: 'クリスタルを遠くから集める' },
  nano:    { n: 'ナノ再生キット',     w: 0, d: 'HPが少しずつ回復する' },
  armor:   { n: '斥力アーマー',       w: 0, d: '受けるダメージを減らす' },
  lens:    { n: 'クリティカルレンズ', w: 0, d: '会心の確率を上げる' },
};
const SLOTS = 10;

/* クロノチップとギガントコアは、性能段階ではなくレベルが1上がるたびに効果が伸びる。
 * レア度が上がるとレベル RARE_LV 個ぶんの下駄がつくので、圧縮でLv1に戻っても効果が残る。
 * 伸びは少しずつゆるやかになり、max を超えない（画面が埋まるのと、止まらない連射を防ぐ） */
const BOOST = {
  chrono: { step: .045, max: 1.2 }, // 攻撃の速さ +◯
  giga:   { step: .045, max: 1.1 }, // 大きさ +◯
};
const RARE_LV = 2;
const boostOf = (id, r, lv) => BOOST[id].max * (1 - Math.exp(-BOOST[id].step * (lv + RARE_LV * rarTier(r)) / BOOST[id].max));
const boostText = (id, v) => id === 'chrono' ? `間隔 -${((1 - 1 / (1 + v)) * 100).toFixed(1)}%` : `大きさ +${(v * 100).toFixed(1)}%`;

/* 上位武器。Lv10で進化でき、圧縮ガチャを通しても進化したまま残る */
const EVO_LV = 10, EVO_COST = 1500;
const EVO = {
  blaster: { n: 'ノヴァバスター',       d: '貫通する大型弾が、当たるたびに炸裂する' },
  saber:   { n: 'ギャラクシーブレード', d: '逆回転する外側の刃が加わり、弾を消す範囲も広がる' },
  missile: { n: 'メテオクラスター',     d: '爆発後に3発の子弾へ分裂する' },
  coil:    { n: 'ボルテックストーム',   d: '落雷が近くの敵へ次々に連鎖する' },
  field:   { n: 'ブラックホール',       d: '敵を吸い込む黒い穴を作り出す' },
  laser:   { n: 'ジャッジメントレイ',   d: '光線が回転しながら戦場をなぎ払う' },
  chakram: { n: 'ブラッドムーン',       d: '敵から敵へ跳ね回り、通り道の弾を消す' },
};
const iname = it => it.evo ? EVO[it.id].n : ITEMS[it.id].n;
const idesc = it => it.evo ? EVO[it.id].d : ITEMS[it.id].d;
const iicon = it => it.evo ? it.id + 'X' : it.id;

/* ---------- スターガチャ（スキルとアーマー） ----------
 * 圧縮ガチャの対象にならない、ずっと残る装備。同じものを引くと★が上がる。
 * 効果は★10で頭打ちにして、それ以上引いたぶんは戦闘力に変わる。 */
const MAX_STAR = 10, SK_SLOTS = 3;
const COIN = { goal: 1, elite: 1, mid: 4, boss: 6 };
const PULL1 = 10, PULL10 = 90;
const SKILLS = {
  nova:      { n: 'スターノヴァ',     cd: 10, d: '周囲の敵をまとめて吹き飛ばす' },
  freeze:    { n: 'コールドスリープ', cd: 18, d: 'ボス以外の敵を凍らせて止める' },
  heal:      { n: 'リペアナノ',       cd: 22, d: 'HPが減ると自動で回復する' },
  barrier:   { n: 'プリズムバリア',   cd: 18, d: '敵が迫ると攻撃を防ぐ壁を張る' },
  meteor:    { n: 'メテオレイン',     cd: 12, d: '敵の群れに隕石を降らせる' },
  overdrive: { n: 'オーバードライブ', cd: 20, d: '5秒間、武器の攻撃が速くなる' },
  sdrone:    { n: 'サポートドローン', cd: 18, d: '8秒間、一緒に戦うドローンを呼ぶ' },
  slash:     { n: '次元斬',           cd: 9,  d: '巨大な斬撃を放ち、軌道上の弾も消す' },
};
const PARTS = { head: 'ヘルム', body: 'スーツ', arm: 'グローブ', leg: 'ブーツ' };
const SERIES = {
  van: { n: 'ヴァンガード', c: '#ff8a5c', base: 4,  up: 1,   t: v => `与ダメージ +${v}%`, d: '与えるダメージが増える', set: '4点セット：武器の攻撃間隔 -20%' },
  gua: { n: 'ガーディアン', c: '#6cc0ff', base: 4,  up: .8,  t: v => `被ダメージ -${v}%`, d: '受けるダメージが減る', set: '4点セット：ウェーブに1回だけ力尽きずに復活' },
  sco: { n: 'スカウト',     c: '#a4e65c', base: 2.5, up: .5,  t: v => `移動速度 +${v}%・スキル待ち時間 -${v}%`, d: '移動とスキルが速くなる', set: '4点セット：被弾後の無敵時間が2倍' },
};
const ARMORS = {};
for (const sr in SERIES) for (const part in PARTS) ARMORS[part + '_' + sr] = { n: SERIES[sr].n + PARTS[part], part, sr };
const armorVal = (id, star) => SERIES[ARMORS[id].sr].base + SERIES[ARMORS[id].sr].up * (star - 1);
const GRADES = [
  { n: '金', p: .05, star: 3, c: '#ffe14d' },
  { n: '銀', p: .20, star: 2, c: '#dfe8ff' },
  { n: '銅', p: .75, star: 1, c: '#e0a070' },
];
const RAR = [
  ['N', '#a9b3cf'], ['R', '#5db7ff'], ['SR', '#c07bff'], ['SSR', '#ffb53d'], ['UR', '#ff5d7a'],
  ['LR', '#3ff0c0'], ['神話', '#fff06a'], ['銀河', '#ff8cf0'], ['創世', '#ffffff'],
];
// 圧縮のたびにランク r が上がり、下の値に届くとレア度の名前が変わる
const RAR_AT = [0, 2, 6, 14, 26, 44, 68, 100, 140];
function rarTier(r) { let t = 0; while (t + 1 < RAR_AT.length && r >= RAR_AT[t + 1]) t++; return t; }
function rarName(r) { const t = rarTier(r), k = r - RAR_AT[t]; return RAR[t][0] + (k ? '+' + k : ''); }
function rarColor(r) { return RAR[rarTier(r)][1]; }

/* ---------- 敵 ---------- hp/atk は脅威度Tに対する倍率。atkは同格の自機HPに対する割合 */
const FOES = {
  blob:    { n: 'ブロブ', weak: 'shot', res: 'blade',       hp: 1.0, atk: .07, sp: 52,  r: 15, h: 32, ai: 'chase' },
  bat:     { n: 'アイバット', weak: 'volt', res: 'grav',   hp: .7,  atk: .06, sp: 88,  r: 14, h: 30, ai: 'wave' },
  crab:    { n: 'クラブロン', weak: 'grav', res: 'shot',   hp: 1.8, atk: .09, sp: 60,  r: 16, h: 32, ai: 'zig' },
  spitter: { n: 'スピッター', weak: 'blade', res: 'volt',   hp: 1.3, atk: .08, sp: 48,  r: 15, h: 38, ai: 'shoot' },
  golem:   { n: 'ロックゴーレム', weak: 'grav', res: 'volt', hp: 3.4, atk: .13, sp: 36, r: 20, h: 44, ai: 'chase' },
  drone:   { n: 'メカソーサー', weak: 'volt', res: 'beam', hp: 1.5, atk: .10, sp: 62,  r: 16, h: 30, ai: 'dash' },
  bomber:  { n: 'ボムノイド', weak: 'blade', res: 'shot',   hp: 1.2, atk: .16, sp: 82,  r: 15, h: 36, ai: 'bomb' },
  phantom: { n: 'ファントム', weak: 'beam', res: 'blade',   hp: 1.6, atk: .10, sp: 66,  r: 16, h: 38, ai: 'blink' },
};
const FOE_IDS = Object.keys(FOES);
const BOSSES = {
  bossSlime: { n: 'キングブロブ', weak: 'shot', res: 'blade',   hp: 190, atk: .16, sp: 58, r: 44, h: 104, pat: ['charge', 'summon', 'ring'] },
  bossWorm:  { n: 'マザーワーム', weak: 'blade', res: 'grav',   hp: 205, atk: .16, sp: 50, r: 44, h: 116, pat: ['fan', 'slam', 'summon', 'fan'] },
  bossMech:  { n: 'タイタン零式', weak: 'volt', res: 'beam',   hp: 225, atk: .17, sp: 46, r: 46, h: 116, pat: ['slam', 'ring', 'charge', 'fan'] },
  bossXeno:  { n: '星帝ゼノ', weak: 'beam', res: 'shot',       hp: 250, atk: .18, sp: 56, r: 44, h: 122, pat: ['ring', 'charge', 'slam', 'fan', 'summon'] },
};
const BOSS_IDS = Object.keys(BOSSES);
const GEN_NAME = ['改', '真', '極', '神', '銀河', '創世'];
const roman = n => ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ'][n] || String(n);
function genName(g) { if (!g) return ''; const c = Math.floor((g - 1) / GEN_NAME.length); return '・' + GEN_NAME[(g - 1) % GEN_NAME.length] + (c ? roman(c + 1) : ''); }

/* ---------- セクターの構成 ----------
 * 通常4 → 中ボス → 通常4 → ボス → 圧縮ガチャ（およそ16分）。
 * セクター2の先頭でブロブ（最初の敵）が強化されて戻ってくる。 */
const WAVES = 10, MID = 4, WAVE_TIME = 105;
const isBossWave = w => w === MID || w === WAVES - 1;
const CAST = [
  ['blob', 'bat', 'blob', 'crab', 'bat', 'spitter', 'crab', 'golem'],
  ['blob', 'spitter', 'drone', 'bat', 'golem', 'crab', 'bomber', 'drone'],
  ['phantom', 'bat', 'blob', 'drone', 'crab', 'spitter', 'phantom', 'bomber'],
];
function headline(sector, wave) {
  const k = clampI(wave > MID ? wave - 1 : wave, 0, 7);
  return sector < CAST.length ? CAST[sector][k] : FOE_IDS[(k * 3 + sector * 5) % FOE_IDS.length];
}
const clampI = (v, a, b) => v < a ? a : v > b ? b : v;

// g=ギミック名 h=説明 gl=そのギミックを使う目標 gn=目標の数 cg=とげに囲まれた版の説明
const ZONES = [
  { n: '菌糸の平原',     cg: 'とげの柱が並ぶ闘技場。キノコの爆風で敵をとげへ弾き飛ばせる', g: '爆発キノコ', h: '近くの敵を攻撃するか、自分で触れると爆発する。並んだキノコは連鎖する', gl: 'キノコの爆発に敵を%体巻き込む', gn: 130, a: '#3a2a55', b: '#46336a', c: '#2f2146', p: '#7de0a8' },
  { n: '紅砂クレーター', cg: '左右からとげが突き出す。砂嵐で自分も敵もとげへ流される', g: '砂嵐と流砂', h: '砂嵐は全員を風下へ流す。流砂にはまった敵は遅くなり、受けるダメージが1.6倍', gl: '流砂の中の敵を%体倒す', gn: 170, a: '#5a2e36', b: '#6d3a3c', c: '#46222d', p: '#ffb45c' },
  { n: '氷晶の台地',     cg: '滑ったまま止まれない針山。勢いの付けすぎに注意', g: '滑る床と氷晶', h: '足元が滑る。氷晶を砕くと、破片が飛んで周囲の敵が凍る', gl: '氷晶を%個砕く', gn: 16, a: '#29436a', b: '#33547e', c: '#1f3455', p: '#a8f0ff' },
  { n: '硫黄の湿原',     cg: '中央がとげの塊になった輪の道。毒沼をよけにくい', g: '引火する毒沼', h: '毒沼に入るとHPが減る。弾・光・雷で攻撃すると燃え上がり、中の敵を焼く', gl: '毒沼を%回燃やす', gn: 30, a: '#3f4a2a', b: '#4e5b32', c: '#313a21', p: '#e8f05c' },
  { n: '機械都市の廃墟', cg: 'とげの壁で4部屋に分かれ、通路は狭い。塔を部屋ごとに奪う', g: '制御塔', h: '塔は敵の砲台。輪の中に3秒とどまると乗っ取れて、25秒間味方になる', gl: '制御塔を%基乗っ取る', gn: 3, a: '#343a4c', b: '#41495f', c: '#282d3d', p: '#ff7a8c' },
  { n: '星核への大穴',   cg: '光が狭い場内を動き回る。闇の中のとげに注意', g: '闇と星の光', h: '光の中では与えるダメージが1.35倍。外の闇ではHPが減っていく。光は動き続ける', gl: '光の中で%秒戦う', gn: 150, a: '#2a1838', b: '#381f48', c: '#1e102a', p: '#ff8cf0' },
];

/* ---------- 異変と報酬（圧縮のあとに選ぶ行き先につく） ---------- */
const MUTS = {
  giant:   { n: '巨大種',   d: '敵が大きく硬くなるが、数は減る', hard: 1 },
  rush:    { n: '疾走',     d: '敵の足が速くなる', hard: 2 },
  barrage: { n: '弾幕',     d: 'どの敵も弾を撃ってくる（斬撃で消せる）', hard: 2 },
  split:   { n: '分裂',     d: '倒した敵が2体の小型に分かれる', hard: 1 },
  twin:    { n: '双子',     d: '中ボスとボスが2体ずつ現れる', hard: 2 },
  hunt:    { n: '賞金首',   d: '大型個体が3倍現れ、コインも増える', hard: 1 },
  drought: { n: '枯渇',     d: '自然回復しないが、敵を倒すと少し回復する', hard: 1 },
  storm:   { n: '属性嵐',   d: '', hard: 0 }, // 強まる属性と弱まる属性は行き先ごとに決まる
};
const BONUS = {
  coin:  { n: 'スターコイン +15',         d: '降下するとすぐにもらえる' },
  gem:   { n: 'クリスタル 1.5倍',         d: 'このセクターの間ずっと' },
  card:  { n: 'カードを2回選べる',         d: '降下するとすぐに選べる' },
  rank:  { n: '全装備のランク +1',         d: '降下するとすぐに上がる' },
};
