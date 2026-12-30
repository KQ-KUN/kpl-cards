import test from 'node:test';
import assert from 'node:assert/strict';
import {missingOdds} from '../level/missing.mjs';
import {sampleCard,draw,marketStatus,claimPack,emptySave,createCatalog,tally} from '../level/engine.mjs';
import {readFileSync} from 'node:fs';
const pack={id:'test',pools:[[{id:'a'},{id:'b'}],[{id:'c'}],[]]};
const rates=[.8,.2,0],owned=new Map([['a',1],['c',2]]);
test('market weights include only one same-tier retry',()=>{
 assert.equal(missingOdds(pack,rates,owned,true).missing,1);
 assert.ok(Math.abs(missingOdds(pack,rates,owned,true).chance-.6)<1e-10);
 assert.equal(missingOdds(pack,rates,owned,false).chance,.4);
 assert.equal(missingOdds({...pack,id:'base'},rates,owned,true).chance,.4);
 assert.equal(missingOdds(pack,rates,new Map(),true).chance,1);
 assert.equal(missingOdds(pack,rates,new Map([...owned,['b',1]]),true).chance,0);
});
test('exact enumerated draws match advertised probability for both switches',()=>{
 for(const active of [true,false]){
  let fresh=0;
  for(let i=0;i<10;i++)for(const a of [.1,.9])for(const b of [.1,.9]){
   const rolls=[(i+.5)/10,a,b];
   const {card}=sampleCard(pack,rates,()=>rolls.shift(),active?c=>owned.has(c.id):null);
   if(!owned.has(card.id))fresh++;
   if(!active)assert.equal(rolls.length,1);
  }
  assert.ok(Math.abs(fresh/40-missingOdds(pack,rates,owned,active).chance)<1e-10);
 }
});
test('non-trial theme cannot activate protection even when requested',()=>{
 const c=createCatalog(...['data/cards','data/teams','data/packs','level/rarities']
 .map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)))));
 const at=Date.UTC(2026,11,27);
 let s=emptySave(),n=0;
 const packId=[...marketStatus(s,c,at).offered][0];
 for(let i=0;i<2;i++){
  s=claimPack(s,c,packId,at);
  s=draw(s,c,{packId,count:1,at,protect:true,random:()=>{n++;return 0}}).save;
 }
 assert.equal(n,4);
 assert.equal(tally(s,c).duplicates,1);
});
