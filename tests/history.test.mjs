import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalog,claimPack,marketStatus,draw,emptySave,parseSave,serialize,tally} from '../level/engine.mjs';
const [cards,teams,packs,rules]=['data/cards','data/teams','data/packs','level/rarities'].map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url))));
const old=createCatalog(cards,teams,packs,rules);
const next=createCatalog(cards,teams,[...packs,{...packs[1],id:'new-theme'}],{...rules,xpPerLevel:25});
const at=Date.UTC(2026,11,23), step=28800000;
const restore=s=>parseSave(serialize(s),next);
const open=(s,c)=>draw(s,c,{count:10,packId:'base',at,random:()=>0}).save;
test('440 historical claims keep quotas and original offers across an expansion',()=>{
 let ok=0;
 for(let i=0;i<110;i++){
  const time=at+i*step;
  const {offered}=marketStatus(emptySave(),old,time);
  for(const id of offered){
   const s=restore(claimPack(emptySave(),old,id,time));
   assert.deepEqual(marketStatus(s,next,time).offered,offered);
   const full=restore(claimPack(s,next,id,time));
   assert.throws(()=>claimPack(full,next,id,time));
   const later=time+step;
   const first=[...marketStatus(full,next,later).offered][0];
   const changed=claimPack(full,next,first,later);
   assert.deepEqual(restore(changed),changed);
   ok++;
  }
 }
 assert.equal(ok,440);
});
test('mixed XP eras keep prizes and reject invalid records',()=>{
 let s=restore(open(emptySave(),old));
 assert.deepEqual(s.ledger[0].rewards,['champion']);
 s=restore(open(s,next));
 assert.equal(s.ledger[1].rewards,undefined);
 s=restore(open(s,next));
 assert.equal(tally(s,next).xp,30);
 assert.equal(marketStatus(s,next,at).stock.get('champion'),2);
 for(const patch of [{rewards:[]},{rewards:['new-theme']},{era:999}]){
  const bad=structuredClone(s);Object.assign(bad.ledger[0],patch);assert.throws(()=>restore(bad));
 }
 const bad=claimPack(emptySave(),old,'fmvp',at);
 bad.market.claims=['new-theme'];assert.throws(()=>restore(bad));
});
test('75000 cards survive the actual compact JSON round trip',()=>{
 const s=emptySave(),card=old.packs.get('base').pools[0][0].id;
 for(let i=0;i<7500;i++) s.ledger.push({id:crypto.randomUUID(),at,pack:'base',cards:Array(10).fill(card),rewards:Array(1+Number((i+2)%5===0)).fill('champion')});
 assert.equal(tally(restore(s),next).total,75000);
});
