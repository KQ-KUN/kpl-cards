// node tools/economy-v03.mjs <output directory> ; results are never published by the build.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {trialCatalog} from '../level/trial.mjs';
import {emptySave,probabilities,levelFor,sampleCard,marketStatus,rewardPools} from '../level/engine.mjs';
const dst=resolve(process.argv[2]||'verification/economy');
mkdirSync(dst,{recursive:true});
const inputs=['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
  .map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url))));
const c=trialCatalog(...inputs),before=trialCatalog(...inputs.slice(0,-1));
const output=(file,v)=>writeFileSync(resolve(dst,file+'.json'),JSON.stringify(v,null,2));
const labels=['N','R','SR','SSR','UR'];
function audit(catalog){
  return [...catalog.packs.values()].map(p=>{
    const odds=probabilities(catalog,p,1);
    const entries=p.pools.flatMap((pool,i)=>pool.map(card=>({
      serial:card.serial,grade:labels[i],percent:100*odds[i]/pool.length
    })));
    return {id:p.id,name:p.name,closed:p.closed,counts:p.pools.map(pool=>pool.length),rates:odds.map(x=>+(100*x).toFixed(3)),
      excluded:p.closed?[]:entries.filter(x=>!x.percent).map(x=>x.serial),entries};
  });
}
output('audit',{before:audit(before),after:audit(c)});
const seed=20261225,cohortSize=10000,points=[80,240,600,1200];
let state=seed;
function random(){
  state=(state+0x6D2B79F5)|0;
  let z=Math.imul(state^state>>>15,1|state);
  z=z+Math.imul(z^z>>>7,61|z)^z;
  return ((z^z>>>14)>>>0)/4294967296;
}
const pick=a=>a[Math.floor(a.length*random())];
const rates=new Map([...c.packs].map(([id,p])=>[id,Array.from({length:c.rules.matureLevel},(_,i)=>probabilities(c,p,i+1))]));
const market=Array.from({length:120},(_,i)=>[...marketStatus(emptySave(),c,Date.UTC(2026,11,25)+i*86400000).offered]);
const rewards=new Map();
function prize(before,after){
  const key=before*128+after-before;
  if(!rewards.has(key))rewards.set(key,rewardPools(c,before,after));
  return rewards.get(key);
}
const targets=[1,2],results=[];
for(const mode of ['base10','market','gifts','daily']){
  const totals=points.map(()=>({unique:0,full:0,ur:[],ssr1:[],ur2:[],market:0,gifts:0,issued:0,level:0}));
  for(let player=0;player<cohortSize;player++){
    const seen=new Uint8Array(61),queue=[];
    let xp=0,first=0,ssr1=0,ur2=0,n=0,claims=0,used=0,step=0;
    for(let d=0;d<120;d++){
      const mixed=mode==='daily'||mode==='market';
      let left=10;
      while(left){
        let id='base',count=1;
        if(mixed && left>10-c.rules.market.claims){id=pick(market[d]);claims++}
        else if((mode==='daily'||mode==='gifts')&&used<queue.length)id=queue[used++];
        else if(mode==='base10')count=10;
        const pack=c.packs.get(id),prior=xp,odds=rates.get(id);
        for(let i=0;i<count;i++){
          const level=Math.min(c.rules.matureLevel,levelFor(xp,c.rules));
          const {tier,card}=sampleCard(pack,odds[level-1],random);
          const t=d*10+11-left--;
          xp+=id==='base'?c.rules.xpPerCard[tier]:c.rules.market.xpPerCard;
          if(!seen[card.serial]){seen[card.serial]=1;n++}
          if(!first && tier===4)first=t;
          if(!ssr1 && card.serial===targets[0])ssr1=t;
          if(!ur2 && card.serial===targets[1])ur2=t;
        }
        for(const pool of prize(prior,xp))queue.push(pick(pool));
      }
      if((d+1)*10===points[step]){
        const s=totals[step++];
        s.unique+=n;s.full+=Number(n===60);s.market+=claims;s.gifts+=used;s.issued+=queue.length;s.level+=levelFor(xp,c.rules);
        if(first)s.ur.push(first);
        if(ssr1)s.ssr1.push(ssr1);
        if(ur2)s.ur2.push(ur2);
      }
    }
  }
  const pct=x=>+(100*x).toFixed(3);
  function time(a){
    a.sort((x,y)=>x-y);
    return {hit:pct(a.length/cohortSize),median:a[cohortSize/2-1]??null,p90:a[cohortSize*.9-1]??null};
  }
  totals.forEach((s,i)=>results.push({
    mode,draws:points[i],collection:pct(s.unique/cohortSize/60),
    duplicates:pct(1-s.unique/cohortSize/points[i]),full:pct(s.full/cohortSize),
    firstUR:time(s.ur),SSR01:time(s.ssr1),UR02:time(s.ur2),
    market:s.market/cohortSize,gifts:s.gifts/cohortSize,issued:s.issued/cohortSize,level:s.level/cohortSize
  }));
}
output('simulation',{seed,usersPerMode:cohortSize,targets,results});
