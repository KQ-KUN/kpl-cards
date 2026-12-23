import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCatalog,emptySave,parseSave,serialize,tally,levelFor,marketStatus,claimPack,draw,MAX_BYTES} from '../level/engine.mjs';
const load=async path=>JSON.parse(await readFile(new URL('../'+path+'.json',import.meta.url)));
const catalog=createCatalog(...await Promise.all(['data/cards','data/teams','data/packs','level/rarities'].map(load)));
const at=Date.parse('2026-12-08T12:00:00+08:00');
const restore=value=>parseSave(serialize(value),catalog);
const choose=(save,packId,count)=>draw(save,catalog,{at,packId,count,random:()=>0}).save;

test('V1 keeps legacy XP, duplicates, names and preferences',()=>{
  const id=catalog.packs.get('base').pools[4][0].id;
  const v1={version:1,settings:{motion:'reduced',sound:false},pack:'base',ledger:[{id:'v1-duplicate-1',at,pack:'base',cards:[id,id]}]};
  const save=restore(v1);
  assert.deepEqual(save.settings,v1.settings);
  assert.equal(save.version,3);
  assert.deepEqual(tally(save,catalog),{counts:new Map([[id,2]]),xp:16,total:2,duplicates:1});
  assert.deepEqual(restore(save),save);
  assert.equal(marketStatus(save,catalog,at).stock.size,0);
});

test('V2 migrates window, retains only unspent stock, does not grant retroactive chests',()=>{
  const first=claimPack(emptySave(),catalog,'fmvp',at);
  const old=choose(claimPack(first,catalog,'fmvp',at),'fmvp',1);
  old.version=2;
  delete old.market.past;
  const save=restore(old);
  assert.equal(tally(save,catalog).xp,1);
  assert.equal(marketStatus(save,catalog,at).stock.get('fmvp'),1);
  assert.equal(marketStatus(restore(choose(save,'fmvp',1)),catalog,at).stock.get('fmvp'),0);
  assert.deepEqual(restore(save),save);
});
test('V3 settings, XP, stock, level rewards survive repeated transfers',()=>{
  let save=emptySave();
  for(let i=0;i<4;i++)save=choose(save,'base',10);
  assert.equal(levelFor(tally(save,catalog).xp,catalog.rules),5);
  assert.equal(marketStatus(save,catalog,at).stock.get('champion'),5);
  assert.deepEqual(restore(restore(save)),save);
  assert.equal(restore(choose(save,'champion',1)).ledger.length,5);
  save.ledger.at(-1).rewards.pop();
  assert.throws(()=>restore(save),/奖励/);
});
test('limits are measured in UTF-8 bytes on both paths',()=>{
  const save=emptySave();
  const text=serialize(save);
  assert.deepEqual(parseSave(text.padEnd(MAX_BYTES),catalog),save);
  assert.throws(()=>parseSave(text.padEnd(MAX_BYTES+1),catalog),/16 MiB/);
  assert.throws(()=>serialize({x:'赛'.repeat(Math.ceil(MAX_BYTES/3))}),/16 MiB/);
});

test('V2 with embedded V1 draw keeps original XP and does not spend the new quota',()=>{
  const old=claimPack(emptySave(),catalog,'fmvp',at);
  const id=catalog.packs.get('fmvp').pools[4][0].id;
  old.version=2;
  delete old.market.past;
  old.ledger.push({id:'early-v1-fmvp',at,pack:'fmvp',cards:[id]});
  const migrated=restore(old);
  assert.equal(tally(migrated,catalog).xp,8);
  assert.equal(marketStatus(migrated,catalog,at).stock.get('fmvp'),1);
  assert.equal(tally(restore(choose(migrated,'fmvp',1)),catalog).xp,9);
});
