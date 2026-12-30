import {createRequire} from 'node:module';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const out=resolve(process.argv[2]||'verification/phase4');
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
const url=process.env.CARDS_URL||'http://127.0.0.1:4285/cards/level.html?trial=60';
try{
 await mkdir(resolve(out,'frames'),{recursive:true});
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[];
 context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 const game=await context.newPage();
 await game.goto(url+'#album');
 await game.waitForSelector('.studio-link');
 const page=await context.newPage();
 await page.goto(new URL(await game.locator('.studio-link').getAttribute('href'),url).href);
 await page.waitForFunction(()=>document.querySelector('#progress').textContent.includes('0 / 5'));
 const exportTeam=async name=>{
  const data=await page.locator('#team').evaluate(el=>el.toDataURL().split(',')[1]);
  await writeFile(resolve(out,name+'.png'),Buffer.from(data,'base64'));
 };
 async function captureSeries(state){
  for(const id of ['ag','fly','ttg']){
   const el=page.locator('#'+id);
   await el.locator('p:not(:empty)').waitFor();
   assert.equal(await el.locator('button').isEnabled(),state==='full');
   await el.screenshot({path:resolve(out,id+'-'+state+'.png')});
  }
 }
 await captureSeries('locked');
 await page.evaluate(()=>scrollTo(0,0));
 await exportTeam('locked');
 assert.ok(await page.locator('#share').isDisabled());
 for(const width of [360,390,412,430,1280,1440]){
  for(const p of [page,game]){
   await p.setViewportSize({width,height:844});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.bringToFront();
   if(p===page){
    for(const name of ['ag','fly','ttg']){
     const canvas=p.locator('#'+name+' canvas');
     await canvas.click();
     await p.locator('dialog[open] canvas').waitFor();
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     if(name==='ttg'&&width===390){
      await p.screenshot({path:resolve(out,'ttg-zoom.png')});
      await p.locator('#zoom').click();
      assert.ok(await p.locator('#pan').evaluate(el=>el.scrollWidth<=el.clientWidth));
     }
     if(name==='ag')await p.keyboard.press('Escape');
     else if(name==='fly')await p.goBack();
     else await p.locator('#close').click();
     await p.locator('dialog').waitFor({state:'hidden'});
    }
    await p.evaluate(()=>scrollTo(0,0));
   }
   if(p===page)await p.screenshot({fullPage:true,path:resolve(out,'full-room'+width+'.png')});
   await p.screenshot({animations:"disabled",path:resolve(out,(p===page?'room':'album')+width+'.png')});
  }
 }
 await page.setViewportSize({width:390,height:844});
 const add=async numbers=>game.evaluate(async numbers=>{
  const {trialCatalog}=await import('./level/trial.mjs');
  const {draw,tally,levelFor,probabilities}=await import('./level/engine.mjs');
  const {makeRepository}=await import('./level/storage.mjs');
  const c=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
   .map(async path=>(await fetch('./'+path+'.json')).json())));
  const repo=await makeRepository(c);
  await repo.update(s=>{
   for(const n of numbers){
    const pack=c.packs.get('base'),tier=pack.pools.findIndex(pool=>pool.some(x=>x.serial===n));
    const pool=pack.pools[tier],rates=probabilities(c,pack,levelFor(tally(s,c).xp,c.rules));
    const rolls=[rates.slice(0,tier).reduce((a,b)=>a+b,0)+rates[tier]/2,(pool.findIndex(x=>x.serial===n)+.5)/pool.length];
    s=draw(s,c,{packId:'base',count:1,random:()=>rolls.shift()??0}).save;
   }
   return s;
  });
 },numbers);
 await add([...Array(8).fill(1),39,40,41]);
 await page.waitForFunction(()=>document.querySelector('#progress').textContent.includes('4 / 5'));
 await exportTeam('partial');
 assert.ok(await page.locator('#share').isDisabled());
 await page.locator('nav button').last().click();
 await game.waitForSelector('.card-face[data-print="4"]',{state:'attached'});
 await page.reload();
 await page.waitForSelector('nav button:last-child[aria-pressed=true]');
 await game.goto(url+'#card/yinuo-kpl2024s2-10027');
 await game.waitForSelector('dialog .card-face[data-print="4"]');
 await page.locator('nav button').nth(3).click();
 await game.waitForSelector('dialog .card-face[data-print="3"]');
 await page.bringToFront();await page.locator('#team').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('#face').getContext('2d').getImageData(384,512,1,1).data[3]>0);
 const start=performance.now(),frames=[];
 let added=false;
 while(performance.now()-start<4200){
  if(!added&&performance.now()-start>450){added=true;await add([14])}
  const time=performance.now()-start;
  frames.push({time,bytes:await page.screenshot({type:'jpeg',quality:92})});
 }
 const lines=[];
 for(const [i,f] of frames.entries()){
  const name='frame'+i+'.jpg';
  await writeFile(resolve(out,'frames',name),f.bytes);
  lines.push('file '+name,'duration '+((frames[i+1]?.time??4200)-f.time)/1000);
 }
 await writeFile(resolve(out,'frames','list.txt'),lines.join('\n'));
 await page.waitForSelector('#share:enabled');
 await exportTeam('unlocked');
 await game.goto(url+'#album');
 await game.locator('[data-action=settings]').click();
 const pending=game.waitForEvent('download');
 await game.locator('[data-action=export]').click();
 const data=await (await pending).path();
 const saved=JSON.parse(await (await import('node:fs/promises')).readFile(data,'utf8'));
 const id='yinuo-kpl2024s2-10027';
 assert.equal(saved.printBook.selected[id],3);
 // Re-import a historical ledger, then restore the export through the UI.
 await game.evaluate(id=>localStorage.setItem('kplgame.cards.v04.print.'+id,'2'),id);
 for(const [expected,body] of [[2,{...saved,printBook:undefined}],[3,saved]]){
  if(!await game.locator('dialog[open]').count())await game.locator('[data-action=settings]').click();
  await game.locator('#import-file').setInputFiles({name:'cards.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(body))});
  await game.locator('#replace').click();
  await game.waitForSelector('dialog[open]',{state:'hidden'});
  await page.waitForSelector('nav button:nth-child('+(expected+1)+')[aria-pressed=true]');
  await game.waitForSelector('.card-face[data-print="'+expected+'"]',{state:'attached'});
 }
 // Deterministic RNG in this disposable browser context only.
 await game.goto(url);
 await game.waitForSelector('[data-action=single]');
 const first=await game.evaluate(async()=>{
  const {trialCatalog}=await import('./level/trial.mjs');
  const c=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
   .map(async path=>(await fetch('./'+path+'.json')).json())));
  Math.random=()=>0;
  return c.packs.get('base').pools[0][0].id;
 });
 const timing=Date.now();
 await game.locator('[data-action=ten]').click();
 await game.waitForSelector('.reveal-stage:not(.is-launching)');
 await game.getByText(/印刷解锁/).first().waitFor({state:'attached'});
 const revealed=Date.now();
 await game.locator('[data-action=skip]').click();
 await game.waitForSelector('.result-spread');
 console.log('Ten to landing and reveal-all ms',revealed-timing,Date.now()-revealed);
 await page.locator('select').selectOption(first);
 await page.locator('nav button').nth(1).click();
 await game.waitForSelector('.result-spread [data-print="1"]');
 await page.locator('select').selectOption(id);
 await page.waitForSelector('nav button:nth-child(4)[aria-pressed=true]');
 await add([2,15,9,10,20,35,36,37,43,44,45]);
 await page.waitForSelector('#ttg button:enabled');
 await page.waitForSelector('#fly button:enabled');
 await page.waitForSelector('#share:enabled');
 await captureSeries('full');
 await game.goto(url);
 for(const enabled of [true,false]){
  await game.bringToFront();
  await game.waitForSelector('[data-action=single]');
  await game.locator('[data-action=settings]').click();
  const toggle=game.locator('[data-retry]');
  assert.equal(await toggle.isChecked(),enabled);
  await toggle.click();
  assert.equal(await toggle.isChecked(),!enabled);
  await game.reload();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS 6 widths, locked/partial/full, gallery, persistence, two tabs, frames',frames.length);
}finally{await browser.close()}
