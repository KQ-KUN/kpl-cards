export const control=[1,2,3,5,10];
export const limits={
 N:[1,3,5,10,20],R:[1,3,5,8,15],SR:[1,2,4,6,10],SSR:[1,2,3,5,8],UR:[1,2,3,4,5]
};
const maxFor=(steps,n)=>steps.filter(x=>n>=x).length-1;
export function requirements(card,book){
 const kept=book?.kept[card.id]??0;
 return limits[card.rarity].map((n,i)=>i<=kept?Math.min(n,control[i]):n);
}
export function migratePrints(save,counts,read){
 if(save.printBook)return save;
 const kept={},selected={};
 for(const [id,n] of counts){
  const k=maxFor(control,n);
  if(k>0)kept[id]=k;
  const pick=Number(read('kplgame.cards.v04.print.'+id));
  if(Number.isInteger(pick)&&pick>0&&pick<=k)selected[id]=pick;
 }
 return {...save,printBook:{kept,selected}};
}
export function validateBook(book,catalog,ledger){
 const fail=()=>{throw Error('无效印刷偏好')};
 if(!book||!catalog.trial)fail();
 const counts=new Map(),safe={kept:{},selected:{}};
 for(const b of ledger)for(const id of b.cards)counts.set(id,1+(counts.get(id)??0));
 for(const field of ['kept','selected']){
  const values=book[field];
  if(!values||typeof values!=='object'||Array.isArray(values))fail();
  for(const [id,k] of Object.entries(values)){
   const card=catalog.cards.get(id);
   if(!card||!Number.isInteger(k)||k<0||k>4)fail();
   const steps=field==='kept'?control:requirements(card,safe);
   if((counts.get(id)??0)<steps[k])fail();
   safe[field][id]=k;
  }
 }
 return safe;
}
