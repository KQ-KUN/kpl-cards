import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceChoices} from '../level/storage.mjs';
import {emptySave} from '../level/engine.mjs';

for (const flags of [[false,true],[true,false],[true,true],[false,false]]) {
  test('source selection, readable slots '+flags.join('/'),()=>{
    const items=flags.map((ok,i)=>({text:String(i),...(ok?{save:emptySave()}:{})}));
    const before=structuredClone(items);
    const {choices,damaged}=sourceChoices(items);
    assert.equal(damaged,flags.filter(ok=>!ok).length);
    if(flags.some(Boolean)) assert.deepEqual(choices,items.filter(item=>item.save));
    else assert.deepEqual(choices,[{label:'新建存档',save:emptySave(),total:0}]);
    assert.deepEqual(items,before);
  });
}
