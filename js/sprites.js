'use strict';
/* ドット絵。
 * PNG_SPRITES に名前を書くと sprites/<名前>.png が仮ドット絵の代わりに使われる。
 * 例: const PNG_SPRITES = ['hero', 'blob'];
 */
const PNG_SPRITES = [];

const PAL = {
  W: '#f4f7ff', w: '#dff6ff', K: '#1b1230', G: '#3ba84f', g: '#74e36a', l: '#d2ffb8',
  A: '#9fb0c8', D: '#48557a', V: '#7b3fd1', v: '#b57bff', T: '#2fd3e8', t: '#1783ab',
  O: '#ff8a3c', o: '#ffb35c', p: '#b04fc0', P: '#d45f8c', Q: '#8f3468', R: '#c22f3f', r: '#ff5d57',
  y: '#ffe14d', Y: '#d99a1c', m: '#ff6fa8', M: '#c23a78', s: '#a8927e', S: '#6d5a52',
  c: '#7deaf0', C: '#38a8c8', n: '#aab4cf', N: '#5f6a8c', k: '#4a4468', L: '#8a83b0', f: '#ffcf4d',
};

// 左半分だけ書いて左右反転する（mirror=false は全体を書く）
const ART = {
  hero: { spots: [[5, 4, 'W'], [6, 4, 'W'], [5, 5, 'W']], rows: [
    '.....WWW', '...WWWWW', '..WWWWWW', '..WWTTTT', '..WTTTTT', '..WTTTTT', '..WWtttt', '..AWWWWW', '...AAAAA',
    '.OOWWWWW', '.OWWWOOW', 'AAWWWOOW', 'AA.WWWWW', '.WW.WWWW', '....AAAA', '...WWW..', '...AAA..', '...OOO..'] },
  blob: { rows: [
    '.....ggg', '...ggggg', '..glgggg', '..ggWWgg', '.gggWKgg', '.gggWKgg', '.ggggggg', 'gggggKKK', 'gggggggg', 'GgggggGG', 'GGGGGGGG', '.GG.GGG.'] },
  bat: { rows: [
    'pp........', 'ppp....ppp', 'pQpp.ppWWW', 'pQQppWWWWW', '.pQQpWWRRR', '.pQQpWWRKK', '..pQpWWRKK', '..p.pWWRRR', '....pWWWWW', '.....pWWWW', '......pppp', '.......p.p'] },
  crab: { rows: [
    '.rr.......', 'rrR.......', 'rR..WW....', 'rr..WK....', '.rr.rr....', '..rrrrrrrr', '..rrorrrrr', '.Rrrrrrrrr', 'R.RrrrrKKK', 'R.RRRrrrrr', '..R.RRRRRR', '.R..R.R...', '.R.R..R...'] },
  spitter: { rows: [
    '....mmmm', '..mmmmmm', '.mmMmmMm', '.mMKKKKK', '.mKKKKyy', '.mMKKKKK', '..mmMmmm', '...mmmmm', '.....ggg', '.gg..ggg', 'gggg.ggg', 'gGgggggg', '..GGgggg', '....gggg', '..gGGGgg', '.GGG.GGG'] },
  golem: { rows: [
    '....sssss', '...ssssss', '...sYyysS', '.sssYyysS', 'ssssssSSS', 'ssSssssss', 'sSSsssYyy', 'sS.sssSYy', 'sS.SssssS', 'ss.SSssSS', 'ss.SSSSSS', 'SS..SSS..', '....sSS..', '...ssSS..'] },
  drone: { rows: [
    '......ccc', '....ccwcc', '...ccwccc', '...cccccc', '.nnnnnnnn', 'nnnnyynnn', 'nNNNNNNNN', '.NNyyNNNr', '...NNNNrr', '.....N..r', '....N....'] },
  bomber: { rows: [
    '......fy', '.......o', '....LLLL', '..LLkkkk', '.Lkkkkkk', '.Lkkkkkk', 'LkkRRRkk', 'kkkryRkk', 'kkkRRRkk', 'kkkkkkkk', '.kkkWWWW', '..kkkkkk', '....kkkk', '...oo...', '..ooo...'] },
  phantom: { rows: [
    '....vvvv', '..vvvvvv', '.vvwvvvv', '.vwvvvvv', 'vvvvvvvv', 'vvKKvvvv', 'vvKyvvvv', 'vvvvvvVV', 'VVVVVVVV', '.V.VV.VV', '.v.v..v.', 'v..v..v.', 'v...v.v.', '.v..v..v'] },
  bossSlime: { rows: [
    '..........y...', '.......y..yy.y', '.......yy.yyyy', '.......yyyyyyr', '.......YYYYYYY', '.....ggggggggg', '...ggggggggggg', '..gglggggggggg', '..gllggggggggg',
    '.ggggggWWWWggg', '.gggggWWWKKggg', '.gggggWWWKKggg', 'ggggggWWWKKggg', 'gggggggWWWgggg', 'gggggggggggggg', 'ggggggKKKKKKKK', 'GgggggKrWrrWrr', 'GgggggKrrrrrrr', 'GGggggggKKKKKK', 'GGGggggggggggg', 'GGGGGGGGGGGGGG', '.GGG.GGGG..GGG'] },
  bossWorm: { rows: [
    '..o.........', '..oo...oo...', '...oo...oo..', '....ooPPPPPP', '...PPPPPPPPP', '..PPmPPPPPPP', '.PPyyPPPPPPP', '.PPyKPPyyPPP', '.PPPPPPyKPPP', '.PPPPPPPPPPP',
    'oPPPPKKKKKKK', '.oPPKWKWKWKW', '..oPKrrrrrrr', '.oPPKrrrrrrr', 'o.PPKWKWKWKW', '...PPKKKKKKK', '..QQQPPPPPPP', '.QQQQQQQQQQQ', '.PPPPPPPPPPP', '..QQQQQQQQQQ', '...PPPPPPPPP', '....QQQQQQQQ', '.....PPPPPPP'] },
  bossMech: { rows: [
    '.........nnnnn', '.....y..nnnnnn', '.....N..nnRRRR', '.nnn.N..nnRrrr', 'nnnnnn..nnnnnn', 'nnNNnnn..NNNNN', 'nNNNNnnnnnnnnn', 'nNyyNnnnnnnnnn', 'nNNNNnnnNNNNNN', 'nnNNnnnnNccccc', 'nnnnnnnnNccwww', '.nnn.nnnNccwww', '.NNN.nnnNccccc', '.nnn.nnnNNNNNN', '.nnn..nnnnnnnn', 'nnnnn.NNNNNNNN', 'nRNRn..nnnn...', 'n.n.n..nnnn...', '.......NNNN...', '......nnnnn...', '.....nnnnnn...', '.....NNNNNN...'] },
  bossXeno: { rows: [
    '.V..........y', 'VV....y....yy', 'V....yyy..yyy', 'VV...YYYYYYYY', '.VV.vvvvvvvvv', '..VvvvvvvvvVv', '...vvvvvvvvVv', '..vvKKKvvvvvv', '..vvKrrKKvvvv', '..vvvKrrrKvvv', '...vvvKKKKvvv', '...vvvvvvvvvv', '....vvvvKKKKK', '.....vvvKWKWK',
    '..rr..vvvvvvv', '.rrrrr..VVVVV', 'rrrRrrrrvvvvv', 'rrR.rrrryyyyy', 'rR..rrrrrrYry', 'vv..RrrrrrrYY', 'vvv.Rrrrrrrrr', 'v.v.Rrrrrrrrr', '...RRrrrrrrrr', '..RRRRrrRRrrr', '..R.RR.RR.RRR'] },

  // アイテム
  blaster: { mirror: false, rows: ['.nn........', '.nNNNNNNcc.', 'nNNwwwwNNcc', 'nNNNNNNNNc.', '.nNNkkNN...', '..kk.k.....', '..kk.k.....', '.kkkk......', '.kkk.......'] },
  saber: { mirror: false, rows: ['.........cw', '........cwc', '.......cwc.', '......cwc..', '.....cwc...', '....cwc....', '.n.cwc.....', '.nnnc......', '..nnn......', '.kk.nn.....', 'kk.........'] },
  missile: { mirror: false, rows: ['.......rrr', '......nrrr', '.....nnnrr', '.r..nnTnn.', '.rrnnnnn..', '..rnnnn...', '..fnnnr...', '.fyfrrr...', 'yyf..rr...', '.y........'] },
  coil: { rows: ['..yyy', '.yyw.', '.....', '.nnnn', '.CCCC', '..nnn', '..CCC', '...nn', '..NNN', '.NNNN', 'NNNNN'] },
  field: { rows: ['..vvv', '.v...', 'v..VV', 'v.VvV', 'v.VvK', 'v.VvK', 'v.VvV', 'v..VV', '.v...', '..vvv'] },
  laser: { rows: ['CC..nn', 'CC.nnn', 'CCNnyy', 'CC.nnn', 'CC..nn', '....cc', '....wc', '.....w', '.....w', '....cw', '...c.w'] },
  chakram: { rows: ['...yyy', '.yyYYY', '.yY...', 'yY..YY', 'yY.Y..', 'yY.Y..', 'yY..YY', '.yY...', '.yyYYY', '...yyy'] },
  chrono: { mirror: false, rows: ['...nnnn...', '..nWWWWn..', '.nWWKWWWn.', 'nWWWKWWWWn', 'nWWWKWWWWn', 'nWWWKKKWWn', 'nWWWWWWWWn', '.nWWWWWWn.', '..nWWWWn..', '...nnnn...'] },
  giga: { rows: ['OO..O', 'O..OO', '.....', '..yyy', 'O.yWW', 'OOyWO', 'OOyWO', 'O.yWW', '..yyy', '.....', 'O..OO', 'OO..O'] },
  boots: { mirror: false, rows: ['...OOOO....', '...OooO....', '...OooO....', '...OooO....', '...OoooOO..', '...OoooooO.', '...NNNNNNN.', '..ff.ff....', '.fy.fy.....', '..y..y.....'] },
  magnet: { rows: ['..rrr', '.rrrr', 'rrr..', 'rr...', 'rr...', 'rr...', 'rr...', 'WW...', 'WW...'] },
  nano: { rows: ['..ggg', '.gggg', 'gggWW', 'gggWW', 'gWWWW', 'gWWWW', 'gggWW', 'gggWW', '.gggg', '..GGG'] },
  armor: { rows: ['TTTTT', 'TccTT', 'TcTTT', 'TcTTT', 'TTTTT', 'tTTTT', '.tTTT', '..tTT', '...tt'] },
  lens: { mirror: false, rows: ['...rrrr....', '..r.r..r...', '.r..r...r..', '.rrrrrrrr..', '.r..r...r..', '..r.r..r...', '...rrrr....', '.......nn..', '........nn.', '.........nn'] },

  // 上位武器（元の名前 + X）
  blasterX: { mirror: false, rows: ['..yy..yy......', '.ynnnnnnnnn...', 'ynNNNNNNNNNoo.', 'nNNrfffffrNoWo', 'nNNrfffffrNoWo', 'nNNNNNNNNNNoo.', '.nNNkkNNNnn...', '..kk.kk..yy...', '..kk..k.......', '.kkkk.........', '.kkk..........'] },
  saberX: { mirror: false, rows: ['..........vW', '.y.......vWv', '..y.....vWv.', '.......vWv..', '..v...vWv...', '.vWv.vWv....', '..vWvWv...y.', '.y.vWv...y..', '..yyyvv.....', '..ykyWWv....', '.kk.y.vWv...', 'kk.....v....'] },
  missileX: { mirror: false, rows: ['.......RRRR', '..r...RrrrR', '......OrrrR', '....rOOOrR.', '.r.rfOOOR..', '..rffOOr...', '..fyffr..r.', '.fyyfr.....', 'yWyf..r....', 'yWy........', '.y..r......'] },
  coilX: { rows: ['y..vvv', '.y.vWW', '..yvvv', 'y..nnn', '.y.CCC', '...nnn', 'yy.TTT', '...nnn', '..NCCC', '.NNNNN', 'NNNNNN', 'kkkkkk'] },
  fieldX: { rows: ['...ooo', '.oo...', 'o..rrr', 'o.rKKK', '.orKKK', 'orKKKK', 'orKKKK', '.orKKK', 'o.rKKK', 'o..rrr', '.oo...', '...ooo'] },
  laserX: { rows: ['yy...n', 'CCy.nn', 'CCNnnr', 'CCNnrW', 'CCNnnr', 'CCy.nn', 'yy.rrr', '...rWW', '...rWW', '..rrWW', '..r.WW', '.r..rW'] },
  chakramX: { rows: ['r..RRR', '.rRrrr', '.RrRR.', 'RrR..R', 'RrR.Rr', 'RrRRrW', 'RrRRrW', 'RrR.Rr', 'RrR..R', '.RrRR.', '.rRrrr', 'r..RRR'] },

  // 地形の仕掛け
  mush: { spots: [[3, 3, 'W'], [4, 3, 'W'], [3, 4, 'W'], [9, 2, 'W'], [10, 5, 'W'], [7, 5, 'W']], rows: ['....TTT', '..TTccc', '.TTcccc', '.Tccccc', 'TTccccc', 'Ttccccc', 'tttcccc', '.tttttt', '....WWW', '....WKW', '....WWW', '...wWWW', '...AAAA'] },
  icecry: { mirror: false, rows: ['.....cc.....', '....cWWc....', '....cWTc..c.', '..c.cWTc.cWc', '.cWccWTTccWT', '.cWTcWTTccWT', '.cWTcWTTtcTT', '.cWTcWTTtcTt', 'ccTTcWTTtcTt', 'cWTTcTTTtcTt', 'cTTtcTTtttTt', '.ttttttttt..'] },
  tower: { rows: ['....r', '...rr', '..NNN', '.NnRr', '.NnrW', '.NnRr', '..NNN', '...nN', '...nN', '...nn', '..NnN', '..nnN', '.NNNN', 'NNkkk', 'kkkkk'] },
  towerOn: { rows: ['....g', '...gg', '..NNN', '.NnGg', '.NngW', '.NnGg', '..NNN', '...nN', '...nN', '...nn', '..NnN', '..nnN', '.NNNN', 'NNkkk', 'kkkkk'] },

  // スキル
  nova: { rows: ['....y', 'y...y', '.y.yy', '..yff', '..fWW', 'yyfWW', '..fWW', '..yff', '.y.yy', 'y...y', '....y'] },
  freeze: { rows: ['....c', '.c.cc', '..c.W', 'c.c.c', '.cccW', 'WcWWW', '.cccW', 'c.c.c', '..c.W', '.c.cc', '....c'] },
  heal: { rows: ['.rrr.', 'rmmrr', 'rmrrW', 'rrrrW', 'rrWWW', '.rrrW', '.rrrW', '..rrr', '...rr', '....r'] },
  barrier: { rows: ['..ccc', '.cWTT', 'cWTTT', 'cT..v', 'cT.vv', 'TT.vv', 'TT..v', 'tTTTT', '.tTTT', '..ttt'] },
  meteor: { mirror: false, rows: ['........y.f', '......f..f.', '.....f..f.y', '...yff.f...', '..rrOff....', '.rssSO..y..', 'rssSsSO....', 'rsSsssO....', 'RssssSr....', '.RSsSr.....', '..RRR......'] },
  overdrive: { mirror: false, rows: ['.....yyy.', '....yyy..', '...yyy...', '..yyy....', '.yyyyyyy.', 'YyyWWyy..', '...yWy...', '..yWy....', '..yy.....', '.yy......', '.y.......'] },
  sdrone: { rows: ['nn...', 'NNN..', '.N.gg', '.NNgg', '..ngl', '.nnWT', '.nnTT', '..nnn', '..y.n', '....y'] },
  slash: { mirror: false, rows: ['.......vvv.', '.....vvWWv.', '....vWWWv..', '...vWWWv...', '..vWWWv....', '..vWWv.....', '.vWWv......', '.vWWv......', '.vWv.......', 'vWv........', 'vv.........'] },

  // アーマーの型（1=明 2=主 3=暗 をシリーズの色に置き換える）
  _head: { rows: ['..222', '.2112', '21122', '21222', '22TTT', '2TTWT', '2TTTT', '32ttt', '33222', '.3322'] },
  _body: { rows: ['.22...', '2122.2', '212222', '322112', '.32112', '.32222', '.322yy', '.32222', '.33222', '..3332', '...333'] },
  _arm: { mirror: false, rows: ['..222.....', '.21122....', '.211222...', '.2122222..', '.32222222.', '..3222n2n2', '..322nnnnn', '...33nnnnn', '.....nnnn.'] },
  _leg: { mirror: false, rows: ['..2222....', '..2112....', '..2122....', '..2122....', '..3222....', '..22222...', '..2112222.', '.32222222.', '.33333333.', '.yy.yy.yy.'] },
};
const ARMOR_PAL = { van: ['#ffc07a', '#ff6b3c', '#a83226'], gua: ['#a8e8ff', '#3a8fd8', '#1f4a8c'], sco: ['#dcff96', '#7bc93c', '#3a7a2c'] };
for (const sr in ARMOR_PAL) for (const part of ['head', 'body', 'arm', 'leg'])
  ART[part + '_' + sr] = { ...ART['_' + part], pal: { 1: ARMOR_PAL[sr][0], 2: ARMOR_PAL[sr][1], 3: ARMOR_PAL[sr][2] } };

const _spr = {};       // 名前 -> 元キャンバス
const _sprCache = {};  // 名前|世代|白|反転 -> 加工済みキャンバス

function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function buildArt(name) {
  const a = ART[name];
  const half = Math.max(...a.rows.map(r => r.length));
  const grid = a.rows.map(r => {
    r = r.padEnd(half, '.');
    return (a.mirror === false ? r : r + [...r].reverse().join('')).split('');
  });
  for (const [x, y, c] of a.spots || []) grid[y][x] = c;
  const h = grid.length, w = grid[0].length;
  const cv = newCanvas(w + 2, h + 2), c = cv.getContext('2d');
  const on = (x, y) => y >= 0 && y < h && x >= 0 && x < w && grid[y][x] !== '.';
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (on(x, y)) c.fillStyle = (a.pal && a.pal[grid[y][x]]) || PAL[grid[y][x]] || '#f0f';
    else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) c.fillStyle = '#140c22';
    else continue;
    c.fillRect(x + 1, y + 1, 1, 1);
  }
  return cv;
}

function loadSprites() {
  for (const n in ART) if (n[0] !== '_') _spr[n] = buildArt(n);
  return Promise.all(PNG_SPRITES.map(n => new Promise(ok => {
    const im = new Image();
    im.onload = () => {
      const cv = newCanvas(im.width, im.height);
      cv.getContext('2d').drawImage(im, 0, 0);
      _spr[n] = cv; ok();
    };
    im.onerror = () => { console.warn('sprite missing, using built-in:', n); ok(); };
    im.src = 'sprites/' + n + '.png';
  })));
}

// 世代ごとの色替え。同じ絵を使い回して強化版に見せる
const GEN_TINT = [null, '#ff4b4b', '#4b7bff', '#ffc21a', '#e14bff', '#19e0b0', '#ff7a1a', '#ffffff'];
const TINT_SHIFT = { crab: 1, bossWorm: 1, bomber: 1 }; // 元の色が赤系の敵は、最初の色替えを青から始める

function sprite(name, gen = 0, white = false, flip = false) {
  const g = gen === 0 ? 0 : 1 + (gen - 1 + (TINT_SHIFT[name] || 0)) % (GEN_TINT.length - 1);
  const key = name + '|' + g + (white ? 'w' : '') + (flip ? 'f' : '');
  let cv = _sprCache[key];
  if (cv) return cv;
  const src = _spr[name];
  cv = newCanvas(src.width, src.height);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  if (flip) { c.translate(cv.width, 0); c.scale(-1, 1); }
  c.drawImage(src, 0, 0);
  if (white || g) {
    c.globalCompositeOperation = white ? 'source-in' : (GEN_TINT[g] === '#ffffff' ? 'saturation' : 'hue');
    c.fillStyle = white ? '#fff' : (GEN_TINT[g] === '#ffffff' ? '#808080' : GEN_TINT[g]);
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(src, 0, 0);
  }
  return _sprCache[key] = cv;
}

const _iconUrl = {};
function iconUrl(name) { return _iconUrl[name] || (_iconUrl[name] = _iconData(name)); }
function _iconData(name) {
  // file:// で開いたPNGは toDataURL できないので、そのときはファイルを直接参照する
  try { return _spr[name].toDataURL(); } catch (e) { return 'sprites/' + name + '.png'; }
}
