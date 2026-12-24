// 自動プレイでバランスを測る: node tools/sim.mjs <乱数の種> <セクター数>
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const root = new URL('..', import.meta.url), seed = +(process.argv[2] || 1), sectors = +(process.argv[3] || 6);
let s = seed * 7919 + 1; const R = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const nop = () => {}, M = {}; for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k]; M.random = R;
const ctx = vm.createContext({ Math: M, console, performance, innerWidth: 390, innerHeight: 780, localStorage: { setItem: nop, getItem: () => null },
  Snd: { play: nop }, UI: { wave: nop, banner: nop, reward: nop, dead: nop, gacha: nop }, sectors, seed });
for (const f of ['js/data.js', 'js/game.js']) vm.runInContext(readFileSync(new URL(f, root), 'utf8'), ctx);
vm.runInContext(`
newGame(); startWave(true); G.mode='play'; view.w=390; view.h=780;
let log=[], t0=0, d0=0, bossT=0, maxE=0, maxMs=0, sum=0, n=0, minHp=1, rewards=0, frames=0, big=0, evos=0, pulls=0;
const limit = 60*60*30;
while (G.sector < sectors && frames++ < limit) {
  if (G.mode==='reward'){ const c=rollCards(); takeCard(c[Math.floor(rnd(c.length))]); rewards++; G.mode='play'; hero.inv=.8; continue; }
  if (G.mode==='dead'){ retryWave(); continue; }
  if (G.mode==='gacha'){
    const inv=G.items.length, lv=G.items.map(i=>i.lv).join('/'), adv=(G.P-G.T).toFixed(2), r=gacha();
    log.push({s:G.sector+1,min:+((G.time-t0)/60).toFixed(1),dead:G.deaths-d0,items:inv,rw:rewards,P:fmtLog(r.before),x:'×'+fmtLog(r.after-r.before),adv,boss:+(bossT).toFixed(0),maxE,minHp:+minHp.toFixed(2),ms:+(sum/n).toFixed(2),max:+maxMs.toFixed(1),big:big.toExponential(1),evos,pulls,stars:Object.values(G.sk).concat(Object.values(G.ar)).reduce((a,b)=>a+b,0)}); evos=0;
    t0=G.time; d0=G.deaths; bossT=0; maxE=0; minHp=1; rewards=0; sum=n=maxMs=0; big=0; nextSector(); continue; }
  if (frames%240===0) { for (const it of G.items) if (evolve(it)) evos++; if (!G.items.some(i=>evoReady(i))) enhanceAll(); let p; while ((p=pull(['sk','ar'][pulls%2],1))) pulls++; }
  if (frames%4===0){ let ax=0, ay=0;
    for (const e of E){ const dx=hero.x-e.x, dy=hero.y-e.y, d=Math.hypot(dx,dy); if(d<130+e.r){ const w=1/(d*d+60); ax+=dx*w*(e.boss?6:1); ay+=dy*w*(e.boss?6:1);} }
    for (const b of EB){ const dx=hero.x-b.x, dy=hero.y-b.y, d=Math.hypot(dx,dy); if(d<90){ax+=dx/(d*d+20)*2;ay+=dy/(d*d+20)*2;} }
    for (const z of ZN){ const dx=hero.x-z.x, dy=hero.y-z.y, d=Math.hypot(dx,dy)||1; if(d<z.r+20){ax+=dx/d*.6;ay+=dy/d*.6;} }
    let g=null,gd=1e9; for(const q of [...GEM,...PICK]){const d=Math.hypot(q.x-hero.x,q.y-hero.y)*(q.k==='box'?.2:1); if(d<gd){gd=d;g=q;}}
    if(g){const d=Math.hypot(g.x-hero.x,g.y-hero.y)||1; ax+=(g.x-hero.x)/d*.035; ay+=(g.y-hero.y)/d*.035;}
    const l=Math.hypot(ax,ay); input.x=l>.004?ax/l:0; input.y=l>.004?ay/l:0; }
  const a=performance.now(); update(1/30); const ms=performance.now()-a; sum+=ms; n++; if(ms>maxMs)maxMs=ms;
  maxE=Math.max(maxE,E.length); minHp=Math.min(minHp,G.hp); if(G.flags.boss&&!G.flags.boss.dead){bossT+=1/30;} for(const e of E) if(e.mhp>big) big=e.mhp;
  if(!isFinite(G.P)||!isFinite(G.T)||isNaN(hero.x)||E.some(e=>isNaN(e.hp)||isNaN(e.x))) throw Error('NaN');
}
console.log('seed',seed,'reached',G.sector+1,'P',fmtLog(G.P),'sx',G.sx); console.table(log);
`, ctx);
