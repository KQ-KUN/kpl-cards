import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT??'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
const url=process.env.CARDS_URL??'http://127.0.0.1:4211/cards/';
const dir=process.env.CARDS_FRAMES||'verification/v021';
await mkdir(dir,{recursive:true});
const getSave=page=>page.evaluate(async()=>{
  const {STORE}=await import('./level/engine.mjs');
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(STORE);
    req.onsuccess=()=>{
      const db=req.result;
      const data=db.transaction('saves').objectStore('saves').get('current');
      data.onsuccess=()=>{resolve(JSON.parse(data.result??'null'));db.close();};
      data.onerror=()=>reject(data.error);
    };
  });
});
try {
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
page.setDefaultTimeout(10000);
await page.goto(url);
await page.waitForSelector('[data-action=single]');
const results=await page.evaluate(async()=>{
 const e=await import('./level/engine.mjs');
 const {makeRepository}=await import('./level/storage.mjs');
 const c=e.createCatalog(...await Promise.all(['data/cards','data/teams','data/packs','level/rarities'].map(n=>fetch('./'+n+'.json').then(r=>r.json()))));
 const repo=await makeRepository(c);
 const rows=[];
 const card=c.packs.get('base').pools[0][0].id;
 const save=e.emptySave();
 for(let i=1;i<=50000;i++){
   const batch={id:crypto.randomUUID(),pack:'base',at:Date.now(),cards:[card]};
   if(i%10===0) batch.rewards=Array(1+Number((1+i/10)%5===0)).fill('champion');
   save.ledger.push(batch);
   if(![1000,10000,50000].includes(i))continue;
   await repo.refresh();
   const time=()=>performance.now();
   const a=time(),text=e.serialize(save),b=time(),parsed=e.parseSave(text,c),d=time();
   await repo.update(()=>parsed,{replacing:true});
   const f=time(),restored=await makeRepository(c),g=time();
   const stats=e.tally(restored.read(),c),h=time();
   const next=await restored.update(fresh=>e.draw(fresh,c,{count:1,packId:'base',random:()=>0}).save);
   const j=time();
   if(stats.total!==i||stats.xp!==i||stats.duplicates!==i-1||next.ledger.length!==i+1)throw Error('ledger mismatch');
   rows.push({draws:i,bytes:new Blob([text]).size,serialize:b-a,validate:d-b,write:f-d,reopen:g-f,tally:h-g,drawAndStore:j-h});
 }
 return rows;
});
console.log(results);
await writeFile(dir+'/performance.json',JSON.stringify(results,null,2));
await page.reload();
await page.waitForSelector('[data-action=single]');
await page.locator('[data-action=settings]').click();
const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action=export]').click()]);
const path=await file.path();
assert.equal(JSON.parse(await readFile(path)).ledger.length,50001);
await page.locator('#import-file').setInputFiles({name:'large.json',mimeType:'application/json',buffer:await readFile(path)});
await page.locator('#replace').click();
await page.locator('dialog').waitFor({state:'hidden'});
assert.equal(await page.evaluate(async()=>JSON.parse(await new Promise(resolve=>{
 const r=indexedDB.open('kplgame.cards.unified.v3');
 r.onsuccess=()=>{const s=r.result.transaction('saves').objectStore('saves').get('current');s.onsuccess=()=>resolve(s.result)};
})).ledger.length),50001);
console.log('large file passed');
const dual=await browser.newPage();
await dual.goto(url+'original.html');
const pair=await dual.evaluate(async()=>{
 const engine=await import('./level/engine.mjs');
 const old=JSON.stringify({...engine.emptySave(),version:1});
 const preview=JSON.stringify({...engine.emptySave(),settings:{motion:'reduced',sound:false}});
 localStorage.setItem('kplgame.cards.v1',old);
 localStorage.setItem('kplgame.cards.level-preview.v1',preview);
 return [old,preview];
});
await dual.goto(url);
await dual.getByText(/宝箱预览版/).waitFor();
assert.equal(await getSave(dual),null);
await dual.getByText(/宝箱预览版/).click();
await dual.waitForSelector('[data-action=single]');
assert.equal((await getSave(dual)).settings.sound,false);
assert.deepEqual(await dual.evaluate(()=>['kplgame.cards.v1','kplgame.cards.level-preview.v1'].map(k=>localStorage.getItem(k))),pair);
await dual.locator('[data-action=settings]').click();
await dual.locator('[data-action=backups]').click();
await dual.waitForSelector('#backups button');
assert.equal(await dual.locator('#backups button').count(),2);
for(let i=0;i<2;i++){
 const [copy]=await Promise.all([dual.waitForEvent('download'),dual.locator('#backups button').nth(i).click()]);
 assert.equal(await readFile(await copy.path(),'utf8'),pair[i]);
}
console.log('dual source backups passed');
for(const broken of [0,1]){
 const tab=await browser.newPage();
 await tab.goto(url+'original.html');
 const originals=[...pair];
 originals[broken]=broken?'':"{损坏";
 await tab.evaluate(values=>['kplgame.cards.v1','kplgame.cards.level-preview.v1'].forEach((key,i)=>localStorage.setItem(key,values[i])),originals);
 await tab.goto(url);
 await tab.getByText('有存档无法读取，原件已备份。').waitFor();
 const select=tab.locator('main section button');
 assert.equal(await select.count(),1);
 assert.match(await select.innerText(),broken?/原版/:/宝箱预览版/);
 await select.click();
 await tab.waitForSelector('[data-action=single]');
 assert.equal((await getSave(tab)).settings.sound,JSON.parse(pair[1-broken]).settings.sound);
 await tab.locator('[data-action=settings]').click();
 await tab.locator('[data-action=backups]').click();
 const [file]=await Promise.all([tab.waitForEvent('download'),tab.locator('#backups button').nth(broken).click()]);
 assert.equal(await readFile(await file.path(),'utf8'),originals[broken]);
 await tab.close();
 console.log('mixed sources PASS',broken);
}
} finally {await browser.close()}
