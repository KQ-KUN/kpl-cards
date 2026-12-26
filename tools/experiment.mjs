// Offline only. Values in percentage points. Independent of published ledgers.
export const scenarios={
 control:{},retry:{retry:true},
 base2:{retry:true,base:2},base25:{retry:true,base:2.5},
 ordinary:{retry:true,ordinary:2},fmvp3:{retry:true,fmvp:3},fmvp4:{retry:true,fmvp:4},fmvp5:{retry:true,fmvp:5},
 champion2:{retry:true,champion:2},champion3:{retry:true,champion:3},
 xp2:{retry:true,xp:2},
 low:{retry:true,base:2,ordinary:2,fmvp:3,champion:2,xp:2},
 high:{retry:true,base:2.5,ordinary:2,fmvp:5,champion:3,xp:2}
};
export function experiment(c,options){
 const xp=options.xp??c.rules.market.xpPerCard;
 if(![1,2].includes(xp)||xp>c.rules.xpPerCard[1])throw Error('experimental XP cap');
 const rates=[...c.packs.values()].map(p=>{
  const basic=p.id==='base',boss=['fmvp','champion'].includes(p.id);
  const a=[...(basic?c.rules.mature:p.weights??[])];
  if(p.closed)return [];
  const target=options[basic?'base':boss?p.id:'ordinary'];
  if(target!==undefined&&p.pools[4].length){
   const cap=basic?2.5:p.id==='fmvp'?5:p.id==='champion'?3:2;
   if(!Number.isFinite(target)||target<0||target>cap)throw Error('experimental UR cap');
   const donor=a.findIndex(w=>w>0);
   a[donor]+=a[4]-target;a[4]=target;
   if(!basic&&a[3]+a[4]>c.rules.market.topRateCap){
    const excess=a[3]+a[4]-c.rules.market.topRateCap;
    a[3]-=excess;a[donor]+=excess;
   }
  }
  if(a.some((w,i)=>w<0||Boolean(w)!==Boolean(p.pools[i].length))||Math.abs(a.reduce((v,w)=>v+w,0)-100)>1e-8)throw Error(p.id);
  return a;
 });
 return {rates,xp};
}
export function protect(pack,roll,seen,rand){
 const pool=pack.pools[roll.tier];
 return pack.id!=='base'&&seen[roll.card.serial]?pool[Math.floor(rand()*pool.length)]:roll.card;
}
export function windowOf(elapsed,hours=8){return Math.floor(elapsed/(hours*3600))}
export const duration={open:1.472,claim:.129,tap:.75,load:.13,skip:.55,award:1.25,switchPage:.25};
