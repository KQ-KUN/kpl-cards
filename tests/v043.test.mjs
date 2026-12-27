import test from 'node:test';
import assert from 'node:assert/strict';
import {batchSize} from '../tools/batch-size.mjs';
import {series,editions} from '../level/series.mjs';
import {readFileSync} from 'node:fs';
test('only single or ten, theme singles only',()=>{
 for(let n=1;n<=600;n++){
  assert.equal(batchSize(true,n),1);
  assert.equal(batchSize(false,n),n<10?1:10);
 }
});
test('Fly and TTG require every exact edition, not duplicates',()=>{
 const cards=JSON.parse(readFileSync(new URL('../review/preview.json',import.meta.url))).cards;
 for(const key of Object.keys(editions)){
  const s=series({cards},key,new Map());
  const counts=new Map(s.cards.map(x=>[x.id,8]));
  assert.equal(s.missing.length,key==='fly'?2:9);
  assert.equal(series({cards},key,counts).missing.length,0);
  counts.delete(s.cards[0].id);
  assert.equal(series({cards},key,counts).missing.length,1);
 }
});
