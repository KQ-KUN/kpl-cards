import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {createCatalog,draw,tally,emptySave,claimPack,marketStatus,parseSave,serialize} from '../level/engine.mjs';
const inputs=['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
 .map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url))));
const old=trialCatalog(...inputs);
const cards=[...old.cards.values()],rules=old.rules;
const packs=inputs[2].map(p=>({...p,weights:inputs[5].weights[p.id]}));
const added=['N','R'].map((rarity,i)=>({...cards[0],team:'10018',id:'new-'+i,playerId:'rw-'+i,rarity}));
const nextPacks=packs.map(p=>p.id==='team-rw'?{...p,weights:[70,30,0,0,0]}:p);
const expanded=createCatalog([...cards,...added],old.teams,nextPacks,rules);
const at=Date.UTC(2026,11,25);
const restore=(s,c)=>parseSave(serialize(s),c);
test('272 phase-two market grants survive two new RW players and their pack',()=>{
 assert.equal(old.era,2);
 assert.equal(expanded.era,3);
 assert.ok(!expanded.packs.get('team-rw').closed);
 let n=0;
 for(let i=0;i<68;i++){
  const t=at+i*28800000;
  for(const id of marketStatus(emptySave(),old,t).offered){
   const s=claimPack(emptySave(),old,id,t);
   assert.deepEqual(restore(s,expanded),s);
   assert.deepEqual(marketStatus(s,expanded,t),marketStatus(s,old,t));
   const bad=structuredClone(s);bad.market.claims=['team-rw'];
   assert.throws(()=>restore(bad,expanded));
   n++;
  }
 }
 assert.equal(n,272);
});
test('six transitions preserve receipts, inventory, tier XP and reward history',()=>{
 let s=emptySave(),c=old,when=at;
 let list=[...cards,...added],config=nextPacks,r=rules;
 const receipts=[];
 for(let i=0;i<=6;i++){
  if(i===1)c=expanded;
  if(i===2)r={...r,xpPerCard:[2,4,6,8,20],xpPerLevel:22,bonusEvery:3,claimUnits:2,rewardUnits:3,bonusPacks:['team-rw']};
  if(i===3)list=list.map(x=>x.id==='new-0'?{...x,rarity:'SR'}:x);
  if(i===3)config=config.map(p=>p.id==='team-rw'?{...p,weights:[0,70,30,0,0]}:p);
  if(i===4)config=config.map(p=>p.id==='team-rw'?{...p,weights:[0,65,35,0,0]}:p);
  if(i>=5)r={...r,market:{...r.market,hours:i===5?4:12,rotationSize:3,claims:1}};
  if(i>=2)c=createCatalog(list,old.teams,config,r,c);
  assert.equal(c.era,i+2);
  const id=[...marketStatus(s,c,when).offered][0];
  s=claimPack(s,c,id,when);
  if(i<5)s=claimPack(s,c,id,when);
  s=draw(s,c,{packId:id,at:when,count:1}).save;
  s=draw(s,c,{packId:'base',count:10,at:when,random:()=>.001}).save;
  if(i===1)s=draw(s,c,{packId:'base',count:1,at:when,random:(()=>{const a=[0,.999];return ()=>a.shift()??0})()}).save;
  receipts.push([s,tally(s,c),marketStatus(s,c,when).stock]);
  when+=86400000;
 }
 for(const [save,stats,stock] of receipts){
  assert.deepEqual(restore(save,c),save);
  assert.deepEqual(tally(save,c),stats);
  assert.deepEqual(marketStatus(save,c,when).stock,stock);
 }
 for(const patch of [{era:null},{era:99},{cards:['new-0']},{rewards:['team-rw']},{window:1}]){
  const bad=structuredClone(s);Object.assign(bad.ledger[0],patch);
  assert.throws(()=>restore(bad,c));
 }
});
import {collection,thresholds} from '../level/prints.mjs';
test('only the five exact 2024 summer starters unlock the keepsake',()=>{
 const counts=new Map([...old.cards.keys()].map(id=>[id,10]));
 const all=collection(old,counts);
 assert.ok(all.unlocked);
 for(const card of all.cards){
  counts.delete(card.id);
  assert.equal(collection(old,counts).unlocked,false);
  counts.set(card.id,1);
 }
 assert.ok(collection(old,counts).unlocked);
 assert.deepEqual(thresholds,[1,2,3,5,10]);
});
test('rank all 60 cards by season observations, keep partial coverage explicit',()=>{
 assert.ok(old.published);
 for(const card of cards){
  const counts=card.heroCounts;
  assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),card.serial===50?71:card.games);
  assert.equal(counts[card.heroes[0]],Math.max(...Object.values(counts)));
 }
});
test('a longer rotation does not duplicate a historical quota',()=>{
 const later=createCatalog(cards,old.teams,packs,{...rules,market:{...rules.market,hours:12}});
 const id=[...marketStatus(emptySave(),old,at).offered][0];
 const s=claimPack(emptySave(),old,id,at);
 assert.equal(marketStatus(s,later,at+8*3600000).remaining,0);
 const time=at+12*3600000;
 const status=marketStatus(s,later,time);
 assert.equal(status.remaining,2);
 const changed=claimPack(s,later,[...status.offered][0],time);
 assert.deepEqual(restore(changed,later),changed);
});
