import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const out=resolve(process.argv[2]||'verification/prints');
await mkdir(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 if(process.env.PRINT_URL)page.setDefaultTimeout(150000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const url=process.env.PRINT_URL||'http://127.0.0.1:4284/cards/level/collection.html';
 await page.goto(url,{waitUntil:'domcontentloaded'});
 const go=page.getByText('Open the page',{exact:true});
 if(await go.count())await go.click();
 await page.waitForFunction(()=>document.querySelector('#progress')?.textContent.includes('0 / 5'),null,{timeout:150000});
 assert.ok(await page.locator('#share').isDisabled());
 await page.evaluate(async()=>{
  const {trialCatalog}=await import('./trial.mjs');
  const {makeRepository}=await import('./storage.mjs');
  const {draw}=await import('./engine.mjs');
  const c=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
   .map(async path=>(await fetch('../'+path+'.json')).json())));
  const repo=await makeRepository(c);
  await repo.update(s=>{
   for(let i=0;i<10000;i++){
    const result=draw(s,c,{count:10,packId:'base'});
    s=result.save;
    if(i>=50 && i%10===0){
     const ids=s.ledger.flatMap(b=>b.cards);
     if(c.champions.find(e=>e.id==='KPL2024S2').players.every(p=>ids.includes(p.card))&&ids.filter(id=>id===c.cards.keys().next().value).length>=10)return s;
    }
   }
   throw Error('unreachable');
  });
 });
 await page.waitForSelector('#share:enabled',{timeout:150000});
 await page.reload();
 await page.waitForSelector('#share:enabled',{timeout:150000});
 await page.waitForFunction(()=>document.querySelector('#face').getContext('2d').getImageData(300,400,1,1).data[3]>0);
 for(const width of [360,390,430,1280]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('nav button')].every(b=>b.clientWidth>=b.scrollWidth&&b.offsetHeight===document.querySelector('nav button').offsetHeight)));
  if(width===390)await page.screenshot({path:resolve(out,'collection.png'),fullPage:true});
 }
 const png=await page.evaluate(async()=>{
  const dst=document.createElement('canvas');dst.width=4000;dst.height=1160;
  const ctx=dst.getContext('2d');ctx.fillStyle='#f8f7ee';ctx.fillRect(0,0,dst.width,dst.height);
  for(const [i,b] of [...document.querySelectorAll('nav button')].entries()){
   b.click();ctx.drawImage(document.querySelector('#face'),16+i*800,20);
   ctx.font='bold 46px system-ui';ctx.textAlign='center';ctx.fillStyle='#214355';
   ctx.fillText(b.firstChild.textContent,400+i*800,1120);
  }
  return dst.toDataURL().split(',')[1];
 });
 await writeFile(resolve(out,'prints.png'),Buffer.from(png,'base64'));
 const download=page.waitForEvent('download');
 await page.click('#share');await (await download).saveAs(resolve(out,'champions.png'));
 assert.deepEqual(errors,[]);
 console.log('PASS 0/5 locked, 5/5 unlocked, reload, print sheet, download, four widths');
}finally{await browser.close()}
