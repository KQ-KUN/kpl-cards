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
// then FIFO level gifts, then free draws. All four tables go to the requested audit directory.
const ag=c.champions.find(x=>x.id==='KPL2024S2').players.map(p=>c.cards.get(p.card).serial);
const milestones=['普通','银色','折射','金色镭射','典藏','典藏10','典藏30','典藏60','图鉴60','AG夏冠','Fly跨队','广州TTG'];
const series=[ag,editions.fly,editions.ttg];
// Only the experiment can offer an extra farm pack every fourth daily visit.
// Its N slot features #48 and #49. Other tiers and weights stay unchanged.
const farm=c.packs.get('lane-farm');
const focus={...farm,pools:farm.pools.map((pool,i)=>i?pool:pool.filter(x=>[48,49].includes(x.serial)))};
if(focus.pools[0].length!==2)throw Error('focus membership');
function recommend(ids,counts,finish){
 let best=-1, options=[];
 for(const id of ids){
  const pack=c.packs.get(id), weights=odds.get(id);
  let score=0;
  for(let i=0;i<weights.length;i++){
   if(!weights[i])continue;
   const pool=pack.pools[i];
   let value=0,owned=0;
   for(const card of pool){
    const n=counts[card.serial];
    if(n)owned++;
    if(finish){
     const gap=limits[card.rarity][4]-n;
     if(gap>0)value+=gap/limits[card.rarity][4];
    }
   }
   const q=owned/pool.length;
   score+=weights[i]*(finish?value/pool.length:1-q*q);
  }
  if(score>best){best=score;options=[]}
  if(score===best)options.push(id);
 }
 return pick(options);
}
const stats=['arm,milestone,players,p50,p90,p95,delta50,delta90,delta95,days50,days90,days95'];
const lastRows=['arm,goal,serial,name,rarity,lastCount,frequency'];
const tiers=['arm,goal,rarity,frequency'];
const usage=['arm,total,theme,themeShare,themeNew,themeNewRate,themeUseful,themeUsefulRate,theme48,theme49,themeShareDelta,newRateDelta,usefulRateDelta'];
const baseline=[];
let ref;
for(const strategy of 'ABCDEF'){
 const thresholds={...limits};
 if('CD'.includes(strategy))thresholds.N=[1,3,5,10,strategy==='C'?18:15];
 let total=0,theme=0,fresh=0,useful=0,x48=0,x49=0;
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
    if((n-1)%10<c.rules.market.claims){
     const ids=offers.get(w);
     if(strategy==='F' && (day+user)%4===0)p=pick([...ids.map(id=>c.packs.get(id)),focus]);
     else if(strategy==='B'&&unique<60)p=c.packs.get(recommend(ids,counts,false));
     else if(strategy==='E'&&unique===60)p=c.packs.get(recommend(ids,counts,true));
     else p=c.packs.get(pick(ids));
    }
    else if(used<stock.length)p=c.packs.get(stock[used++]);
   }
   const old=levelFor(xp,c.rules);
   const {card,tier}=sampleCard(p,p===base?rates[Math.min(old,rates.length)-1]:odds.get(p.id),random,
     x=>counts[x.serial]>0);
   xp+=p===base?c.rules.xpPerCard[tier]:c.rules.market.xpPerCard;
   for(let l=old;l<levelFor(xp,c.rules);l++){
    const step=c.rules.xpPerLevel;
    if(!gifts.has(l))gifts.set(l,rewardPools(c,(l-1)*step,l*step));
    for(const pool of gifts.get(l))stock.push(pick(pool));
   }
   total++;
   if(p!==base){
    theme++;
    if(!counts[card.serial])fresh++;
    if(counts[card.serial]<thresholds[card.rarity][4])useful++;
    if(card.serial===48)x48++;
    if(card.serial===49)x49++;
   }
   const k=thresholds[card.rarity].indexOf(++counts[card.serial]);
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
  for(const tier of Object.keys(limits)){
   const count=[...c.cards.values()].filter(x=>x.rarity===tier).reduce((sum,x)=>sum+freq[x.serial],0);
   tiers.push([strategy,i?'典藏60':'图鉴60',tier,count/10000].join(','));
  }
  for(const card of [...c.cards.values()].sort((a,b)=>freq[b.serial]-freq[a.serial])){
   const n=freq[card.serial];
   lastRows.push([strategy,i?'典藏60':'图鉴60',card.serial,card.name,card.rarity,n,n/10000].join(','));
  }
 }
 results.forEach((a,i)=>{
  a.sort((x,y)=>x-y);
  const d=dupes[i].sort((x,y)=>x-y);
  if(d.length!==10000)throw Error('missing milestone');
  const q=[a[4999],a[8999],a[9499]];
  baseline[i]??=q;
  stats.push([strategy,milestones[i],a.length,...q,...q.map((v,j)=>v-baseline[i][j]),...q.map(v=>Math.ceil(v/10))].join(','));
 });
 const ratios=[theme/total,fresh/theme,useful/theme];
 ref??=ratios;
 usage.push([strategy,total,theme,ratios[0],fresh,ratios[1],useful,ratios[2],x48,x49,...ratios.map((v,i)=>v-ref[i])].join(','));
}
import {mkdirSync,writeFileSync} from 'node:fs';
const out=process.argv[2]||'verification/economy';
mkdirSync(out,{recursive:true});
for(const [name,rows] of Object.entries({stats,last:lastRows,tiers,usage})){
 writeFileSync(out+'/'+name+'.csv',rows.join('\n')+'\n');
}
