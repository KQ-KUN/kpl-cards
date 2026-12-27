import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {sampleCard,probabilities,levelFor,marketStatus,emptySave,rewardPools} from '../level/engine.mjs';
import {limits} from '../level/print-policy.mjs';
const c=trialCatalog(...['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
.map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)))));
const base=c.packs.get('base'),rates=Array.from({length:c.rules.matureLevel},(_,i)=>probabilities(c,base,i+1));
const offers=new Map(),gifts=new Map(),odds=new Map(c.specials.map(p=>[p.id,probabilities(c,p,1)]));
let seed;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(random()*a.length)];
const cups=c.champions.filter(e=>e.players.every(p=>p.card)).map(e=>e.players.map(p=>c.cards.get(p.card).serial));
const milestones=['普通','银色','折射','金色镭射','典藏','典藏10','典藏30','典藏60','图鉴60',...cups.map((_,i)=>'冠军阵容'+(i+1)),'Fly跨队','广州TTG'];
const series=[...cups,[2,15],[9,10,20,35,36,37,43,44,45]];
console.log('strategy,milestone,players,meanDraws,p50Draws,p90Draws,p50DaysAt10,p90DaysAt10,p50Duplicates,p90Duplicates');
for(const strategy of ['base','daily']){
 const results=milestones.map(()=>[]),dupes=milestones.map(()=>[]);
 for(let user=0;user<10000;user++){
  seed=20261227+user*7919;
  const counts=new Uint32Array(61),first=[],stock=[];
  let unique=0,xp=0,top=0,used=0;
  for(let n=1;top<60;n++){
   if(n>50000)throw Error('unresolved milestone');
   const day=Math.floor((n-1)/10);
   let p=base;
   if(strategy==='daily'){
    const w=user%c.specials.length+day*3;
    if(!offers.has(w))offers.set(w,[...marketStatus(emptySave(),c,Date.UTC(2026,11,27)+28800000*w).offered]);
    if((n-1)%10<c.rules.market.claims)p=c.packs.get(pick(offers.get(w)));
    else if(used<stock.length)p=c.packs.get(stock[used++]);
   }
   const old=levelFor(xp,c.rules);
   const {card,tier}=sampleCard(p,p===base?rates[Math.min(old,rates.length)-1]:odds.get(p.id),random);
   xp+=p===base?c.rules.xpPerCard[tier]:c.rules.market.xpPerCard;
   if(strategy==='daily')for(let l=old;l<levelFor(xp,c.rules);l++){
    const step=c.rules.xpPerLevel;
    if(!gifts.has(l))gifts.set(l,rewardPools(c,(l-1)*step,l*step));
    for(const pool of gifts.get(l))stock.push(pick(pool));
   }
   const k=limits[card.rarity].indexOf(++counts[card.serial]);
   function hit(i){if(!first[i]){first[i]=n;dupes[i].push(n-unique)}}
   if(k===0){
    unique++;
    if(unique===60)hit(8);
    series.forEach((a,i)=>{if(a.every(x=>counts[x]))hit(9+i)});
   }
   if(k>=0)hit(k);
   if(k===4){
    top++;
    if(top===10)hit(5);
    if(top===30)hit(6);
    if(top===60)hit(7);
   }
  }
  results.forEach((a,i)=>a.push(first[i]));
 }
 results.forEach((a,i)=>{
  a.sort((x,y)=>x-y);
  const d=dupes[i].sort((x,y)=>x-y);
  if(d.length!==10000)throw Error('missing milestone');
  console.log([strategy,milestones[i],a.length,
   (a.reduce((s,v)=>s+v,0)/a.length).toFixed(2),a[4999],a[8999],Math.ceil(a[4999]/10),Math.ceil(a[8999]/10),d[4999],d[8999]].join(','));
 });
}
