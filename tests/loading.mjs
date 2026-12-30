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
try{
const report={};
const mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true};
for(const [key,site] of [['before',process.env.BASELINE??'http://127.0.0.1:4212/cards/level.html'],['after',url]]){
 const page=await browser.newPage(mobile);
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Network.enable');
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:800000,uploadThroughput:200000});
 await page.goto(site,{waitUntil:'commit'});
 await page.waitForSelector('[data-action=single]',{timeout:90000});
 report[key]=await page.evaluate(()=>({ms:Math.round(performance.now()),bytes:performance.getEntriesByType('resource').reduce((s,r)=>s+r.transferSize,0)}));
 await page.locator('[data-action=single]').click();
 await page.waitForSelector('.reveal-stage:not(.is-launching)');
 const images=page.locator('.turn-front img');
 assert.ok(await images.evaluateAll(imgs=>imgs.length>0&&imgs.every(i=>i.complete&&i.naturalWidth)));
 if(key==='after')await page.waitForFunction(()=>[...document.querySelectorAll('.turn-front img')].every(i=>i.src.startsWith('blob:')),{},{timeout:60000});
 console.log(key,report[key]);
 await page.close();
}
const p=await browser.newPage(mobile);
let broken=true,failed=0,slow=0;
await p.route('**/assets/illustrations/guangzhou-ttg-2021.png',async route=>{
 if(broken){failed++;await route.fulfill({status:404,body:''});}
 else await route.continue();
});
await p.route('**/assets/sprites-v02/yinuo-10027.png',async route=>{
 if(++slow===1)await new Promise(r=>setTimeout(r,5500));
 await route.continue().catch(()=>{});
});
await p.goto(url,{waitUntil:'commit'});
await p.waitForSelector('[data-action=single]');
await p.evaluate(()=>{Math.random=()=>.01});
await p.locator('[data-action=single]').click();
await p.waitForSelector('.turn-front .arena.art-missing');
assert.equal(failed,3);
assert.ok(await p.locator('.turn-front .arena').evaluate(el=>el.complete&&el.naturalWidth>0));
await p.screenshot({path:dir+'/fallback.png'});
await p.waitForTimeout(5300);
assert.ok(slow>=2);
broken=false;
await p.locator('[data-action=settings]').click();
await p.locator('[data-action=retry-art]').click();
await p.waitForFunction(()=>document.querySelector('.turn-front .arena').src.startsWith('blob:'));
assert.equal(failed,3);
const timeoutRequests=slow;
await p.reload();
await p.waitForSelector('[data-action=single]');
assert.equal((await getSave(p)).ledger.length,1);
report.recovery={notFoundAttempts:failed,timeoutRequests,retainedDraws:1};
console.log(report);
await writeFile(dir+'/loading.json',JSON.stringify(report,null,2));
}finally{await browser.close()}
