import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {emptySave,marketStatus,probabilities,sampleCard,rewardPools} from '../level/engine.mjs';
const c=trialCatalog(...['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
 .map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)))));
const packs=[...c.packs.values()], ids=new Map(packs.map((p,i)=>[p.id,i]));
const rates=packs.map(p=>Array.from({length:25},(_,i)=>probabilities(c,p,i+1)));
const market=Array.from({length:600},(_,i)=>[...marketStatus(emptySave(),c,Date.UTC(2026,11,25)+i*28800000).offered].map(x=>ids.get(x)));
const prizes=Array.from({length:400},(_,i)=>rewardPools(c,i*10,i*10+10).map(a=>a.map(id=>ids.get(id))));
const weights=packs.map((p,i)=>p.pools.flatMap((a,t)=>a.map(x=>[x,rates[i][24][t]/a.length])));
const users=10000;
let seed;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(rand()*a.length)];
console.log('scheme,style,budget,users,draws,base,seconds,collectionPct,fullPct,AGfullPct,QingrongFullPct,dupPct');
for(const scheme of ['control','choice','retry','both']){
 for(const style of ['base','random','missing','AG','Qingrong','daily']){
  const target=x=>style==='AG'?x.team==='10027':style==='Qingrong'?x.name==='清融':true;
  const sums=Array.from({length:3},()=>Array(8).fill(0));
  const ag=[...c.cards.values()].filter(x=>x.team==='10027'),yn=[...c.cards.values()].filter(x=>x.name==='清融');
  for(let u=0;u<users;u++){
   seed=20261225+u*7919;
   const seen=new Uint8Array(61),queue=[];
   let n=0,b=0,seconds=0,xp=0,unique=0,head=0,done=0;
   function choose(options,force=false){
    if(!force && ['random','daily'].includes(style))return pick(options);
    let score=-1,best=options[0];
    for(const i of options){
     let s=0;
     for(const [x,w] of weights[i])if(!seen[x.serial])s+=w*(target(x)?100:1);
     if(s>score){score=s;best=i}
    }
    return best;
   }
   function record(k){
    done|=1<<k;
    const metrics=[n,b,seconds,100*unique/60,100*Number(unique===60),100*Number(ag.every(x=>seen[x.serial])),100*Number(yn.every(x=>seen[x.serial])),100*(1-unique/n)];
    metrics.forEach((v,j)=>sums[k][j]+=v);
   }
   while(done!==7){
    const day=Math.floor(n/10),claim=style!=='base' && n%10<c.rules.market.claims;
    const i=claim?choose(market[style==='daily'?day*3:day]):style!=='base'&&head<queue.length?queue[head++]:ids.get('base');
    const pack=packs[i],base=pack.id==='base';
    // 390px Edge median automation times in seconds (tests/timing.mjs).
    // Allow 750ms per human tap and two seconds for choosing a bonus.
    const cost=(base?1.477+2*.75:claim?1.472+.129+4*.75:1.472+3*.75)
      +(style==='daily'&&n%10===0?.13:0);
    if(!(done&4)&&seconds+cost>1800)record(2);
    seconds+=cost;n++;b+=Number(base);
    const level=Math.floor(xp/10);
    let {tier,card}=sampleCard(pack,rates[i][Math.min(level,24)],rand);
    if(!base && seen[card.serial] && ['retry','both'].includes(scheme))card=pick(pack.pools[tier]);
    if(!seen[card.serial]){seen[card.serial]=1;unique++}
    xp+=base?c.rules.xpPerCard[tier]:c.rules.market.xpPerCard;
    if(style!=='base')for(let j=level;j<Math.floor(xp/10);j++){
     for(const [slot,pool] of prizes[j].entries()){
      if(slot===1 && ['choice','both'].includes(scheme)){
       const options=new Set();
       while(options.size<3)options.add(pick(prizes[j][0]));
       queue.push(choose([...options],true));seconds+=2;
      }else queue.push(pick(pool));
     }
    }
    if(n===600)record(0);
    if(b===600&&!(done&2))record(1);
    if(n>=1999)throw Error('unstable supply');
   }
  }
  sums.forEach((a,k)=>console.log([scheme,style,['600total','600base','1800s'][k],users,...a.map(v=>(v/users).toFixed(3))].join(',')));
 }
}
