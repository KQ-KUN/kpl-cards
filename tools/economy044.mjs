import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {sampleCard,probabilities,levelFor,marketStatus,emptySave,rewardPools} from '../level/engine.mjs';
import {editions} from '../level/series.mjs';
import {limits} from '../level/print-policy.mjs';
const c=trialCatalog(...['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
.map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)))));
const base=c.packs.get('base'),rates=Array.from({length:c.rules.matureLevel},(_,i)=>probabilities(c,base,i+1));
const offers=new Map(),gifts=new Map(),odds=new Map(c.specials.map(p=>[p.id,probabilities(c,p,1)]));
let seed;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(random()*a.length)];
// Each daily visit consumes ten singles: two current-window claims,
// then FIFO level gifts, then free draws. CSV to stdout, last-card CSV to stderr.
const ag=c.champions.find(x=>x.id==='KPL2024S2').players.map(p=>c.cards.get(p.card).serial);
const milestones=['普通','银色','折射','金色镭射','典藏','典藏10','典藏30','典藏60','图鉴60','AG夏冠','Fly跨队','广州TTG'];
const series=[ag,editions.fly,editions.ttg];
// Maximize the next draw's probability of adding an unseen card. Ties are random.
function choose(ids,counts){
 let best=-1, options=[];
 for(const id of ids){
  const pack=c.packs.get(id), weights=odds.get(id);
  let score=0;
  for(let i=0;i<weights.length;i++){
   if(!weights[i])continue;
   const pool=pack.pools[i];
   for(const card of pool)if(!counts[card.serial])score+=weights[i]/pool.length;
  }
  if(score>best){best=score;options=[]}
  if(score===best)options.push(id);
 }
 return pick(options);
}
console.error('strategy,milestone,serial,name,rarity,lastCount,frequency');
console.log('strategy,milestone,players,meanDraws,p50Draws,p90Draws,p50DaysAt10,p90DaysAt10,p50Duplicates,p90Duplicates');
for(const strategy of ['control','retry','xp2','missing']){
 const last=[new Uint32Array(61),new Uint32Array(61)];
 const results=milestones.map(()=>[]),dupes=milestones.map(()=>[]);
 for(let user=0;user<10000;user++){
  seed=20261227+user*7919;
  const counts=new Uint32Array(61),first=[],stock=[];
  let unique=0,xp=0,top=0,used=0;
  for(let n=1;top<60;n++){
   if(n>50000)throw Error('unresolved milestone');
   const day=Math.floor((n-1)/10);
   let p=base;
   {
    const w=user%c.specials.length+day*(24/c.rules.market.hours);
    if(!offers.has(w))offers.set(w,[...marketStatus(emptySave(),c,Date.UTC(2026,11,27)+c.rules.market.hours*3600000*w).offered]);
    if((n-1)%10<c.rules.market.claims)p=c.packs.get(strategy==='missing'&&unique<60?choose(offers.get(w),counts):pick(offers.get(w)));
    else if(used<stock.length)p=c.packs.get(stock[used++]);
   }
   const old=levelFor(xp,c.rules);
   const {card,tier}=sampleCard(p,p===base?rates[Math.min(old,rates.length)-1]:odds.get(p.id),random,
     strategy==='retry'?x=>counts[x.serial]>0:null);
   xp+=p===base?c.rules.xpPerCard[tier]:strategy==='xp2'?2:c.rules.market.xpPerCard;
   for(let l=old;l<levelFor(xp,c.rules);l++){
    const step=c.rules.xpPerLevel;
    if(!gifts.has(l))gifts.set(l,rewardPools(c,(l-1)*step,l*step));
    for(const pool of gifts.get(l))stock.push(pick(pool));
   }
   const k=limits[card.rarity].indexOf(++counts[card.serial]);
   function hit(i){if(!first[i]){first[i]=n;dupes[i].push(n-unique)}}
   if(k===0){
    unique++;
    if(unique===60){hit(8);last[0][card.serial]++}
    series.forEach((a,i)=>{if(a.every(x=>counts[x]))hit(9+i)});
   }
   if(k>=0)hit(k);
   if(k===4){
    top++;
    if(top===10)hit(5);
    if(top===30)hit(6);
    if(top===60){hit(7);last[1][card.serial]++}
   }
  }
  results.forEach((a,i)=>a.push(first[i]));
 }
 for(const [i,freq] of last.entries()){
  if(freq.reduce((a,b)=>a+b)!==10000)throw Error('incomplete runs');
  for(const card of [...c.cards.values()].sort((a,b)=>freq[b.serial]-freq[a.serial])){
   const n=freq[card.serial];
   console.error([strategy,i?'典藏60':'图鉴60',card.serial,card.name,card.rarity,n,n/10000].join(','));
  }
 }
 results.forEach((a,i)=>{
  a.sort((x,y)=>x-y);
  const d=dupes[i].sort((x,y)=>x-y);
  if(d.length!==10000)throw Error('missing milestone');
  console.log([strategy,milestones[i],a.length,
   (a.reduce((s,v)=>s+v,0)/a.length).toFixed(2),a[4999],a[8999],Math.ceil(a[4999]/10),Math.ceil(a[8999]/10),d[4999],d[8999]].join(','));
 });
}
