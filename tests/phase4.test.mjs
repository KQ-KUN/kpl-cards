import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {emptySave,parseSave,serialize,tally,draw} from '../level/engine.mjs';
import {migratePrints,requirements,limits} from '../level/print-policy.mjs';
import {collection} from '../level/prints.mjs';
import {experiment,protect,scenarios,windowOf} from '../tools/experiment.mjs';
const c=trialCatalog(...['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
.map(p=>JSON.parse(readFileSync(new URL('../'+p+'.json',import.meta.url)))));
const s=draw(emptySave(),c,{packId:'base',count:10,random:()=>0}).save;
const id=s.ledger[0].cards[0];
test('old unlocks survive even without a selected finish; new N needs twenty',()=>{
 const book=migratePrints(s,tally(s,c).counts,()=>null).printBook;
 assert.equal(book.kept[id],4);
 assert.deepEqual(requirements(c.cards.get(id),book),[1,2,3,5,10]);
 assert.equal(requirements(c.cards.get(id))[4],20);
 assert.deepEqual(limits.UR,[1,2,3,4,5]);
});
test('migrate selected finish exactly once and preserve on export/import',()=>{
 const old=migratePrints(s,tally(s,c).counts,()=> '4');
 assert.equal(old.printBook.selected[id],4);
 assert.deepEqual(parseSave(serialize(old),c),old);
 assert.equal(migratePrints(old,new Map(),()=>null),old);
 const bad=structuredClone(old);bad.printBook.kept={};
 assert.throws(()=>parseSave(serialize(bad),c));
 assert.throws(()=>parseSave(serialize({...s,printBook:{kept:{},selected:{fake:1}}}),c));
});
test('fifth unique starter, not fifth duplicate, unlocks the cup',()=>{
 const m=new Map(),cards=collection(c,m).cards;
 for(const x of cards){assert.ok(!collection(c,m).unlocked);m.set(x.id,5)}
 assert.ok(collection(c,m).unlocked);
});
test('same tier only, at most one redraw, no base reroll',()=>{
 const p=c.packs.get('champion'),card=p.pools[0][0],roll={tier:0,card};
 const seen=[];let calls=0;
 const rand=()=>{calls++;return .99};
 assert.equal(protect(p,roll,seen,rand),card);
 seen[card.serial]=1;
 assert.equal(protect(c.packs.get('base'),roll,seen,rand),card);
 assert.equal(protect(p,roll,seen,rand),p.pools[0].at(-1));
 assert.equal(calls,1);
 assert.equal(protect(p,roll,seen,()=>0),card);
});
test('experimental rates respect caps and never mutate published history',()=>{
 const before=JSON.stringify([c.rules,...c.packs.values()]);
 for(const config of Object.values(scenarios))experiment(c,config);
 assert.throws(()=>experiment(c,{fmvp:6}));
 assert.throws(()=>experiment(c,{xp:3}));
 assert.equal(before,JSON.stringify([c.rules,...c.packs.values()]));
 assert.equal(windowOf(1799),0);assert.equal(windowOf(28800),1);assert.equal(windowOf(86400),3);
});
