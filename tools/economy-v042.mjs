import {batchSize} from './batch-size.mjs';
import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {marketStatus,emptySave,probabilities,sampleCard,rewardPools} from '../level/engine.mjs';
import {scenarios,experiment,protect,windowOf,duration as t} from './experiment.mjs';
const c=trialCatalog(...['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
 .map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)))));
const packs=[...c.packs.values()], ids=new Map(packs.map((p,i)=>[p.id,i]));
const market=Array.from({length:210},(_,i)=>[...marketStatus(emptySave(),c,Date.UTC(2026,11,25)+i*28800000).offered].map(x=>ids.get(x)));
const gifts=Array.from({length:8000},(_,i)=>rewardPools(c,i*10,i*10+10).map(a=>a.map(id=>ids.get(id))));
const users=10000,ag=[...c.cards.values()].filter(x=>x.team==='10027'),five=ag.filter(x=>x.seasonId==='KPL2024S2');
if(five.length!==5||packs[0].id!=='base')throw Error('catalog');
let seed;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(rand()*a.length)];
console.log('scheme,style,budget,users,draws,base,claimed,activeSeconds,collectionPct,fullPct,AGfullPct,AG2024summerPct,dupPct,URavg');
for(const [scheme,options] of Object.entries(scenarios)){
 const {rates,xp:themeXP}=experiment(c,options);
 const odds=packs.map((p,i)=>i?[rates[i].map(w=>w/100)]:Array.from({length:25},(_,k)=>probabilities({...c,rules:{...c.rules,mature:rates[0]}},p,k+1)));
 const weights=packs.map((p,i)=>p.pools.flatMap((a,tier)=>a.map(x=>[x.serial,odds[i].at(-1)[tier]/a.length])));
 for(const style of ['base','random','missing','AG','Qingrong']){
  const score=Float64Array.from([0,...[...c.cards.values()].sort((a,b)=>a.serial-b.serial).map(x=>
    (style==='AG'&&x.team==='10027'||style==='Qingrong'&&x.name==='清融')?100:1)]);
  const sums=Array.from({length:5},()=>Array(10).fill(0));
  for(const [budget,cadence] of [0,0,0,24,8].entries())for(let u=0;u<users;u++){
   seed=20261225+u*7919;
   const seen=new Uint8Array(61),queue=[];
   let n=0,b=0,sec=0,xp=0,unique=0,head=0,done=0,claimed=0,ur=0,prev=-1,left=0,window=-1;
   function choose(pool){
    if(style==='random')return pick(pool);
    let best=pool[0],max=-1;
    for(const i of pool){
     let s=0;
     for(const [id,w] of weights[i])if(!seen[id])s+=w*score[id];
     if(s>max){max=s;best=i}
    }
    return best;
   }
   function record(k){
    const a=sums[k];done|=1<<k;
    a[0]+=n;a[1]+=b;a[2]+=claimed;a[3]+=k===2?Math.min(1800,sec):sec;a[4]+=100*unique/60;a[5]+=100*(unique===60);
    a[6]+=100*ag.every(x=>seen[x.serial]);a[7]+=100*five.every(x=>seen[x.serial]);a[8]+=100*(1-unique/n);a[9]+=ur;
   }
   while(!(done & (1<<budget))){
    const login=cadence&&n%10===0;
    const w=u%c.specials.length+windowOf(cadence?Math.floor(n/10)*cadence*3600:sec);
    if(w!==window){window=w;left=c.rules.market.claims}
    const claim=style!=='base'&&left>0;
    const i=style==='base'?0:claim?choose(market[w]):head<queue.length?queue[head++]:0;
    const count=batchSize(i,cadence?10-n%10:budget===0?600-n:budget===1?600-b:Infinity);
    const cost=(login||!n?t.load:0)+t.open+(count===10?t.skip+3*t.tap:2*t.tap)
      +(i||prev>0?2*t.switchPage+2*t.tap:0)+(claim?t.claim+t.tap:0);
    if(budget===2&&sec+cost>1800){record(2);break}
    const newCards=[],prior=[n,b,sec,unique,ur,claimed];
    if(claim){left--;claimed++}
    prev=i;sec+=cost;
    const before=Math.floor(xp/10);
    for(let j=0;j<count;j++){
     const roll=sampleCard(packs[i],odds[i][i?0:Math.min(24,Math.floor(xp/10))],rand);
     const card=options.retry?protect(packs[i],roll,seen,rand):roll.card;
     if(!seen[card.serial]){seen[card.serial]=1;unique++;newCards.push(card.serial)}
     n++;b+=Number(!i);ur+=Number(roll.tier===4);xp+=i?themeXP:c.rules.xpPerCard[roll.tier];
    }
    if(Math.floor(xp/10)>before)sec+=t.award;
    if(style!=='base')for(let j=before;j<Math.floor(xp/10);j++)for(const pool of gifts[j])queue.push(pick(pool));
    if(budget===2&&sec>1800){
     [n,b,sec,unique,ur,claimed]=prior;
     for(const id of newCards)seen[id]=0;
     record(2);
    }else if(budget===1?b===600:budget!==2&&n===600)record(budget);
   }
   if(n>9000)throw Error("unstable");if(claimed>(cadence?120:2))throw Error('market quota');
  }
  sums.forEach((a,k)=>console.log([scheme,style,['600total','600base','30min','daily10','8h10'][k],users,...a.map(v=>(v/users).toFixed(3))].join(',')));
 }
}
