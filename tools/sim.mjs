// 自動プレイでバランスを測る: node tools/sim.mjs <乱数の種> <開始の戦闘力(対数)> <分>
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const root = new URL('..', import.meta.url), seed = +(process.argv[2] || 1), a1 = process.argv[3] || '0', a2 = process.argv[4] || '25', a3 = process.argv[5] || '', Z = process.env.ZONE ? +process.env.ZONE : -1, Mu = process.env.MUT || '', Cg = process.env.CAGE || '';
let s = seed * 7919 + 1; const R = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const nop = () => {}, M = {}; for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k]; M.random = R;
const ctx = vm.createContext({ Math: M, console, performance, innerWidth: 390, innerHeight: 780, localStorage: { setItem: nop, getItem: () => null },
  Snd: { play: nop }, UI: { wave: nop, banner: nop, reward: nop, dead: nop, gacha: nop }, a1, a2, a3, seed, Z, Mu, Cg });
for (const f of ['js/data.js', 'js/game.js', 'js/gimmick.js', 'js/arena.js']) vm.runInContext(readFileSync(new URL(f, root), 'utf8'), ctx);
vm.runInContext(`
// 使い方: node tools/sim.mjs <種> <開始の戦闘力(対数)> <プレイ時間(分)> [1=長時間用の要約]
newGame();
const L0=+a1, mins=+a2, H0=L0>0?paceHours(L0)*(1-PACE.menu):0, SEC=18.5/60;
if (L0>0) { // 途中から始める：その時点で持っていそうな装備を用意する
  G.P=L0; G.T=L0; G.sector=Math.round(H0/SEC); G.rb=G.sector; G.bossN=G.sector; G.time=H0*3600;
  const ids=Object.keys(ITEMS).sort(()=>rnd()-.5), w=ids.filter(i=>ITEMS[i].w).slice(0,2);
  G.items=[...w,ids.find(i=>!ITEMS[i].w)].map((id,k)=>({id,r:G.rb+1,lv:1,evo:k<2&&H0>1.5}));
  let st=Math.round(H0*8.5); const all=[...Object.keys(SKILLS).map(i=>['sk',i]),...Object.keys(ARMORS).map(i=>['ar',i])];
  while(st-->0){const [k,i]=pick(all); G[k][i]=Math.min(MAX_STAR,(G[k][i]||0)+1+(rnd()<.3?1:0));}
  G.eqS=Object.keys(G.sk).slice(0,3); for(const i in G.ar) G.eqA[ARMORS[i].part]=i;
  for(const id of FOE_IDS) G.rec[id]={gen:Math.max(0,G.sector-1),sector:G.sector-1,lg:L0,first:L0,kills:1};
  recompute();
}
if(Z>=0){G.zone=Z;G.cage=!!Cg;G.mut=Mu||null;G.mutUp='shot';G.mutDown='beam';} startWave(false); G.mode='play'; view.w=390; view.h=780;
const c={rw:0,gem:0,coin:0,pull:0,evo:0,gacha:0,up:0,boss:0,mid:0,bossT:0,midT:0}, P0=G.P, D0=G.deaths, marks=[]; let maxE=0, ms=0, n=0, secT=0, secs=[], gemWas=0, first={}, next=4, wd=[];
const pg=progress; progress=(k,n,id)=>{ if(k==='gim') c.gim=(c.gim||0)+n; if(k==='spike') c.spk=(c.spk||0)+n; return pg(k,n,id); };
const t0=G.time, end=t0+mins*60, wall=performance.now();
const spend=()=>{ for (const it of G.items) if (evolve(it)) { c.evo++; if(first.evo===undefined) first.evo=G.time/60; }
  if (!G.items.some(evoReady)) { let k; while(true){ const it=G.items.reduce((a,b)=>upCost(b)*(ITEMS[b.id].w&&!b.evo?.6:1)<upCost(a)*(ITEMS[a.id].w&&!a.evo?.6:1)?b:a); if(!enhance(it)) break; c.up++; } }
  while (pull(['sk','ar'][c.pull%2],1)) c.pull++; };
let frames=0;
while (G.time < end && !(a3 && G.P >= 68)) {
  frames++;
  if (G.mode==='reward'){ const k=rollCards(); takeCard(k.find(x=>ITEMS[x.id].w&&item(x.id)&&!item(x.id).evo)||k[Math.floor(rnd(k.length))]); c.rw++; G.mode='play'; hero.inv=.8; continue; }
  if (G.mode==="dead"){ wd.push(zoneIdx()+(G.cage?'C':'')+(G.mut||'')+":"+G.sector+"-"+G.wave+(E.filter(e=>e.boss).map(e=>e.id)[0]||G.flags.head)+"["+G.items.filter(i=>ITEMS[i.id].w).map(i=>i.id).join("+")+"]"); retryWave(); continue; }
  if (G.mode==='gacha'){ spend(); const r=gacha(); c.gacha++; secs.push([(G.time-secT)/60, r.after-r.before]); secT=G.time; nextSector(Z>=0?{zone:Z,cage:!!Cg,mut:Mu||null,up:'shot',down:'beam'}:pick(rollRoutes())); continue; }
  if (frames%600===0) spend();
  if (frames%4===0){ let ax=0, ay=0;
    for (const e of E){ const dx=hero.x-e.x, dy=hero.y-e.y, d=Math.hypot(dx,dy); if(d<130+e.r){ const w=1/(d*d+60); ax+=dx*w*(e.boss?6:1); ay+=dy*w*(e.boss?6:1);} }
    for (const b of EB){ const dx=hero.x-b.x, dy=hero.y-b.y, d=Math.hypot(dx,dy); if(d<90){ax+=dx/(d*d+20)*2;ay+=dy/(d*d+20)*2;} }
    for (const z of ZN){ const dx=hero.x-z.x, dy=hero.y-z.y, d=Math.hypot(dx,dy)||1; if(d<z.r+20){ax+=dx/d*.6;ay+=dy/d*.6;} }
    let g=null,gd=1e9; for(const q of [...GEM,...PICK]){const d=Math.hypot(q.x-hero.x,q.y-hero.y)*(q.k==='box'?.2:1); if(d<gd){gd=d;g=q;}}
    if(g){const d=Math.hypot(g.x-hero.x,g.y-hero.y)||1; ax+=(g.x-hero.x)/d*.035; ay+=(g.y-hero.y)/d*.035;}
    if(gim.light&&zoneIdx()===5){const q=gim.light,dx=q.x-hero.x,dy=q.y-hero.y,d=Math.hypot(dx,dy)||1;if(d>q.r*.6){ax+=dx/d*.05;ay+=dy/d*.05;}}
    for(const q of GM){const dx=q.x-hero.x,dy=q.y-hero.y,d=Math.hypot(dx,dy)||1;if(q.k==='tower'&&!q.own&&d<330&&d>30){ax+=dx/d*.03;ay+=dy/d*.03;}if(q.k==='gas'&&d<q.r+30){ax-=dx/d*.04;ay-=dy/d*.04;}}
    if(cageOn())for(let i=0;i<8;i++){const a=i/8*TAU;for(const q of [34,62])if(wallAt(hero.x+Math.cos(a)*q,hero.y+Math.sin(a)*q)){const k=q===34?.09:.03;ax-=Math.cos(a)*k;ay-=Math.sin(a)*k;}}
    const l=Math.hypot(ax,ay); input.x=l>.004?ax/l:0; input.y=l>.004?ay/l:0; }
  const g0=G.gems, k0=G.coins; update(1/30); c.gem+=Math.max(0,G.gems-g0); c.coin+=Math.max(0,G.coins-k0);
  maxE=Math.max(maxE,E.length); const b=G.flags.boss; if(b&&!b.dead) c[b.mid?'midT':'bossT']+=1/30; if(b&&b.dead&&!b.cnt){b.cnt=1;c[b.mid?'mid':'boss']++;}
  if(!isFinite(G.P)||!isFinite(G.T)||isNaN(hero.x)) throw Error('NaN');
  while (G.P>=next) { marks.push([fmtLog(next), +(G.time/3600).toFixed(2)]); next+=next<8?4:next<68?(a3?4:4):100; }
}
const h=(G.time-t0)/3600, q=x=>+(x/h).toFixed(1), av=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
console.log(JSON.stringify({seed,L0,from:+(t0/3600).toFixed(1)+'h',P:fmtLog(P0)+'→'+fmtLog(G.P),paceRatio:+((G.P-P0)/((x=>{let L=P0;for(let i=0;i<2000;i++)L+=paceRate(L)*x/2000;return L-P0})(G.time-t0))).toFixed(2),
 deathsH:q(G.deaths-D0),deadWaves:wd.slice(0,14).join(','),rewardH:q(c.rw),upH:q(c.up),gemH:q(c.gem),pullH:q(c.pull),evo:c.evo,firstEvoMin:first.evo&&+first.evo.toFixed(0),sectorMin:+av(secs.map(s=>s[0])).toFixed(1),gachaX:+Math.pow(10,av(secs.map(s=>s[1]))).toFixed(2),
 bossS:c.boss?Math.round(c.bossT/c.boss):0,midS:c.mid?Math.round(c.midT/c.mid):0,maxE,gimN:Math.round(c.gim||0),spk:c.spk||0,lv:G.items.map(i=>i.lv).join('/'),stars:Object.values(G.sk).concat(Object.values(G.ar)).reduce((a,b)=>a+b,0),adv:+(G.P-G.T).toFixed(2),sector:G.sector+1,wave:G.wave+1,wallS:+((performance.now()-wall)/1000).toFixed(0)}));
if (a3) console.log(marks.map(m=>m.join(' ')).join('h, ')+'h');
`, ctx);
