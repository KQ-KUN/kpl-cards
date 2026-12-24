import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trialCatalog} from '../level/trial.mjs';
import {draw,emptySave,parseSave,serialize} from '../level/engine.mjs';
const data=path=>JSON.parse(readFileSync(new URL('../'+path+'.json',import.meta.url)));
const args=['review/preview','review/v03','data/packs','level/rarities','data/champions'].map(data);
test('60 trial cards, existing IDs, fixed season artwork and save roundtrip',()=>{
  const c=trialCatalog(...args);
  assert.deepEqual([...c.cards.values()].slice(0,20),data('data/cards'));
  assert.deepEqual(c.packs.get('base').pools.map(p=>p.length),[20,16,12,8,4]);
  assert.equal(Object.values(c.art.cards).filter(a=>a.portrait.startsWith('avatar-library/')).length,25);
  for(const card of c.cards.values()){
    assert.ok(card.year>=2019 && card.year<=2026);
    assert.ok(c.art.scenes[c.art.cards[card.id].scene]);
  }
  const {save}=draw(emptySave(),c,{count:10,packId:'base',random:()=>0.999});
  assert.deepEqual(parseSave(serialize(save),c),save);
});
