import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sampleCard,draw,claimPack,emptySave,marketStatus,tally} from '../level/engine.mjs';
import {trialCatalog} from '../level/trial.mjs';

test('only owned theme hits consume one extra roll, never change tier or guarantee a new card',()=>{
 for(const [id,owned,rolls,expected] of [
  ['base',()=>true,[.7,0],'a'],['team',null,[.7,0],'a'],
  ['team',()=>false,[.7,0],'a'],['team',()=>true,[.7,0,.1],'a'],
  ['team',()=>true,[.7,0,.9],'b']
 ]){
  const result=sampleCard({id,pools:[['x'],['a','b']]},[.5,.5],()=>{
   assert.ok(rolls.length);return rolls.shift();
  },owned);
  assert.deepEqual(result,{tier:1,card:expected});
  assert.equal(rolls.length,0);
 }
});
test('trial retry spends one pack and records only the final card',()=>{
 const c=trialCatalog(...['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
  .map(path=>JSON.parse(readFileSync(new URL('../'+path+'.json',import.meta.url)))));
 const at=Date.UTC(2026,11,1);
 let save=emptySave();
 const packId=[...marketStatus(save,c,at).offered].find(id=>c.packs.get(id).pools.some(pool=>pool.length>1));
 const pack=c.packs.get(packId),tier=pack.pools.findIndex(pool=>pool.length>1);
 const roll=(pack.weights.slice(0,tier).reduce((a,b)=>a+b,0)+pack.weights[tier]/2)/100;
 for(let i=0;i<2;i++)save=claimPack(save,c,packId,at);
 const open=protect=>{
  const rolls=[roll,0,.999];
  return draw(save,c,{at,packId,count:1,protect,random:()=>rolls.shift()??0}).save;
 };
 save=open(true);
 assert.equal(tally(open(false),c).counts.size,1);
 const result=open(true);
 assert.equal(tally(result,c).counts.size,2);
 assert.equal(tally(result,c).xp,2*c.rules.market.xpPerCard);
 assert.equal(result.ledger.length,2);
 assert.equal(marketStatus(result,c,at).stock.get(packId)??0,0);
});
