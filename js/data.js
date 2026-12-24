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
  if (k === 0) return String(Math.max(1, Math.round(m)));
  if (m >= 9999.5) { m /= 10000; k++; }
  if (k >= UNITS.length) return m1(Math.pow(10, lg - Math.floor(lg))) + '×10^' + Math.floor(lg);
  return m1(m) + UNITS[k];
}
function m1(m) { return m < 10 ? m.toFixed(2) : m < 100 ? m.toFixed(1) : String(Math.round(m)); }
function logAdd(a, b) { // log10(10^a + 10^b)
  if (a < b) { const t = a; a = b; b = t; }
  return b === -Infinity ? a : a + Math.log10(1 + Math.pow(10, b - a));
}

/* ---------- アイテム ---------- */
const ITEMS = {
  blaster: { n: 'プラズマブラスター', w: 1, d: '近くの敵を自動で撃つ' },
  saber:   { n: 'オービットセイバー', w: 1, d: '周囲を回る光の刃' },
  missile: { n: 'ホーミングミサイル', w: 1, d: '追尾して爆発する' },
  coil:    { n: 'サンダーコイル',     w: 1, d: '複数の敵に落雷する' },
  field:   { n: '重力フィールド',     w: 1, d: '足元の敵を削り、遅くする' },
  laser:   { n: 'サテライトレーザー', w: 1, d: '一直線をまとめて貫く' },
  chakram: { n: 'ムーンチャクラム',   w: 1, d: '往復して敵を切り裂く' },
  chrono:  { n: 'クロノチップ',       w: 0, d: '攻撃の間隔を短くする' },
  boots:   { n: 'ジェットブーツ',     w: 0, d: '移動が速くなる' },
  magnet:  { n: 'マグネットコア',     w: 0, d: 'クリスタルを遠くから集める' },
  nano:    { n: 'ナノ再生キット',     w: 0, d: 'HPが少しずつ回復する' },
  armor:   { n: '斥力アーマー',       w: 0, d: '受けるダメージを減らす' },
  lens:    { n: 'クリティカルレンズ', w: 0, d: '会心の確率を上げる' },
};
const SLOTS = 10;
const RAR = [
  ['N', '#a9b3cf'], ['R', '#5db7ff'], ['SR', '#c07bff'], ['SSR', '#ffb53d'], ['UR', '#ff5d7a'],
  ['LR', '#3ff0c0'], ['神話', '#fff06a'], ['銀河', '#ff8cf0'], ['創世', '#ffffff'],
];
function rarName(r) { return r < RAR.length ? RAR[r][0] : '創世+' + (r - RAR.length + 1); }
function rarColor(r) { return RAR[Math.min(r, RAR.length - 1)][1]; }

/* ---------- 敵 ---------- hp/atk は脅威度Tに対する倍率。atkは同格の自機HPに対する割合 */
const FOES = {
  blob:    { n: 'ブロブ',       hp: 1.0, atk: .07, sp: 52,  r: 15, h: 32, ai: 'chase' },
  bat:     { n: 'アイバット',   hp: .7,  atk: .06, sp: 88,  r: 14, h: 30, ai: 'wave' },
  crab:    { n: 'クラブロン',   hp: 1.8, atk: .09, sp: 60,  r: 16, h: 32, ai: 'zig' },
  spitter: { n: 'スピッター',   hp: 1.3, atk: .08, sp: 48,  r: 15, h: 38, ai: 'shoot' },
  golem:   { n: 'ロックゴーレム', hp: 3.4, atk: .13, sp: 36, r: 20, h: 44, ai: 'chase' },
  drone:   { n: 'メカソーサー', hp: 1.5, atk: .10, sp: 62,  r: 16, h: 30, ai: 'dash' },
  bomber:  { n: 'ボムノイド',   hp: 1.2, atk: .16, sp: 82,  r: 15, h: 36, ai: 'bomb' },
  phantom: { n: 'ファントム',   hp: 1.6, atk: .10, sp: 66,  r: 16, h: 38, ai: 'blink' },
};
const FOE_IDS = Object.keys(FOES);
const BOSSES = {
  bossSlime: { n: 'キングブロブ',   hp: 75, atk: .16, sp: 58, r: 44, h: 104, pat: ['charge', 'summon', 'ring'] },
  bossWorm:  { n: 'マザーワーム',   hp: 80, atk: .16, sp: 50, r: 44, h: 116, pat: ['fan', 'slam', 'summon', 'fan'] },
  bossMech:  { n: 'タイタン零式',   hp: 88, atk: .17, sp: 46, r: 46, h: 116, pat: ['slam', 'ring', 'charge', 'fan'] },
  bossXeno:  { n: '星帝ゼノ',       hp: 95, atk: .18, sp: 56, r: 44, h: 122, pat: ['ring', 'charge', 'slam', 'fan', 'summon'] },
};
const BOSS_IDS = Object.keys(BOSSES);
const GEN_NAME = ['', '改', '真', '極', '神', '銀河', '創世'];
function genName(g) { return g === 0 ? '' : '・' + (g < GEN_NAME.length ? GEN_NAME[g] : '創世+' + (g - GEN_NAME.length + 1)); }

// 各セクターの主役。セクター2の先頭でブロブ（セクター1の最初の敵）が強化されて戻ってくる
const CAST = [
  ['blob', 'bat', 'crab'], ['blob', 'spitter', 'golem'], ['bat', 'drone', 'crab'], ['blob', 'bomber', 'phantom'],
];
function headline(sector, wave) {
  if (sector < CAST.length) return CAST[sector][wave];
  return FOE_IDS[((sector - CAST.length) * 3 + wave) % FOE_IDS.length];
}

const ZONES = [
  { n: '菌糸の平原',     a: '#3a2a55', b: '#46336a', c: '#2f2146', p: '#7de0a8' },
  { n: '紅砂クレーター', a: '#5a2e36', b: '#6d3a3c', c: '#46222d', p: '#ffb45c' },
  { n: '氷晶の台地',     a: '#29436a', b: '#33547e', c: '#1f3455', p: '#a8f0ff' },
  { n: '硫黄の湿原',     a: '#3f4a2a', b: '#4e5b32', c: '#313a21', p: '#e8f05c' },
  { n: '機械都市の廃墟', a: '#343a4c', b: '#41495f', c: '#282d3d', p: '#ff7a8c' },
  { n: '星核への大穴',   a: '#2a1838', b: '#381f48', c: '#1e102a', p: '#ff8cf0' },
];

const WAVE_TIME = 50;
const WAVES = 4; // 4つ目がボス
