import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {emptySave,draw,serialize,parseSave,tally,claimPack,marketStatus,probabilities} from '../level/engine.mjs';
const load=p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)));
const args=['review/preview','review/v03','data/packs','level/rarities','data/champions'].map(load);
const old=trialCatalog(...args),edition=load('review/history');
const c=trialCatalog(...args,edition);
const cards=[...c.cards.values()];
test('All eligible cards reachable; 19 packs including 2 undersized teams',()=>{
  assert.equal(c.packs.size,19);
  assert.deepEqual([...c.packs.values()].filter(p=>p.closed).map(p=>p.id),['team-rw','team-drg']);
  for(const p of c.packs.values()){
    if(p.closed)continue;
    const odds=probabilities(c,p,1);
    assert.ok(Math.abs(odds.reduce((a,b)=>a+b)-1)<1e-10);
    const {team,lane,honor,throughYear}=p.filter;
    const expected=cards.filter(x=>(!team||team===x.team)&&(!lane||lane===x.lane)&&(!honor||x.tags.includes(honor))&&(!throughYear||x.year<=throughYear));
    assert.deepEqual(new Set(p.pools.flatMap((pool,i)=>odds[i]>0?pool:[])),new Set(expected));
    if(p.id!=='base')assert.ok(odds[4]<=.02 && odds[3]+odds[4]<=.12);
  }
});
test('Season-specific roles and heroes',()=>{
  for(const [n,lane] of [[21,'中路'],[5,'游走'],[47,'发育路'],[7,'打野'],[27,'发育路'],[32,'发育路']])assert.equal(cards[n-1].lane,lane);
  assert.ok(cards.every(x=>x.heroes.length>0));
  assert.ok(cards[20].heroes.includes('上官婉儿'));
  assert.deepEqual(cards.map(x=>x.id),[...old.cards.keys()]);
});
test('18 winner lineups, 43 cards and 47 unreleased slots, independent of names',()=>{
  const copy=structuredClone(edition);
  for(const e of copy.roster)for(const p of e.players)p.name='同名';
  const roster=trialCatalog(...args,copy).champions;
  assert.equal(new Set(roster.map(e=>e.id)).size,18);
  const issued=[];
  for(const e of roster){
    assert.equal(new Set(e.players.map(p=>p.playerId)).size,5);
    for(const p of e.players)if(p.card){
      const card=c.cards.get(p.card);
      assert.equal(card.playerId,p.playerId);
      assert.equal(card.source.championEvent,e.id);
      issued.push(p.card);
    }
  }
  assert.equal(issued.length,43);
  assert.deepEqual(new Set(issued),new Set(cards.filter(x=>x.tags.includes('champion')).map(x=>x.id)));
});
test('Pre-correction lane receipts and reward windows survive without extending new pools',()=>{
  const packId='lane-clash',target=cards[46];
  const at=1*28800000;
  assert.ok(marketStatus(emptySave(),old,at).offered.has(packId));
  const pack=old.packs.get(packId);
  const r=pack.pools[1];
  assert.ok(r.some(x=>x.id===target.id));
  const seq=[0,(r.findIndex(x=>x.id===target.id)+.5)/r.length];
  let s=draw(claimPack(emptySave(),old,packId,at),old,{packId,count:1,at,random:()=>seq.shift()}).save;
  assert.equal(s.ledger[0].cards[0],target.id);
  s=draw(s,old,{count:10,packId:'base',at,random:()=>.999}).save;
  const restored=parseSave(serialize(s),c);
  assert.deepEqual(tally(restored,c),tally(s,old));
  assert.deepEqual(marketStatus(restored,c,at).stock,marketStatus(s,old,at).stock);
  assert.deepEqual(marketStatus(restored,c,at).offered,marketStatus(s,old,at).offered);
  assert.ok(!c.packs.get(packId).eligible.some(x=>x.id===target.id));
  const next=draw(restored,c,{packId:'base',count:10,at,random:()=>.42}).save;
  assert.deepEqual(parseSave(serialize(next),c),next);
  next.ledger[0].era=2;
  assert.throws(()=>parseSave(serialize(next),c));
});
