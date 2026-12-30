import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT??'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
const url=process.env.CARDS_URL??'http://127.0.0.1:4211/cards/';
import {settle} from './settle.mjs';
const dir=process.env.CARDS_FRAMES||'verification/v021';
await mkdir(dir,{recursive:true});
const getSave=page=>page.evaluate(async()=>{
  const {STORE}=await import('./level/engine.mjs');
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(new URLSearchParams(location.search).get('trial')==='60'?'kplgame.cards.v03.trial':STORE);
    req.onsuccess=()=>{
      const db=req.result;
      const data=db.transaction('saves').objectStore('saves').get('current');
      data.onsuccess=()=>{resolve(JSON.parse(data.result??'null'));db.close();};
      data.onerror=()=>reject(data.error);
    };
  });
});
try {
for(const [width,height] of [[390,844],[360,640],[412,915],[430,932],[1280,800],[1440,900]]){
  if(process.argv[2]&&width!==Number(process.argv[2]))continue;
  const page=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600});
  const issues=[];
  page.on('pageerror',err=>issues.push(err.message));
  page.setDefaultTimeout(8000);
  const action=name=>page.locator('[data-action="'+name+'"]').first();
  const click=name=>action(name).click();
  const snap=async name=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
    await page.screenshot({fullPage:name==='album'||name==='ten',path:dir+'/'+width+'-'+name+'.png'});
  };
  const landed=()=>page.locator('.reveal-stage:not(.is-launching) .turn-front:not([inert])').waitFor();
  await page.goto(url);
  await action('single').waitFor();
  await page.evaluate(()=>{Math.random=()=>.01});
  await page.waitForTimeout(750);
  await snap('home');
  const box=await action('single').boundingBox();
  assert.ok(box.y+box.height<= (await page.locator('.bottom-nav').boundingBox()).y);
  const cdp=await page.context().newCDPSession(page);
  const frames=[];
  if(width===390){
    cdp.on('Page.screencastFrame',({sessionId,data,metadata})=>{
      frames.push([metadata.timestamp,data]);
      void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    });
    await cdp.send('Page.startScreencast',{format:'jpeg',quality:90});
  }
  await click('rotate-pack');
  await page.waitForTimeout(650);
  assert.equal(await action('rotate-pack').getAttribute('aria-pressed'),'true');
  await click('rotate-pack');
  await page.waitForTimeout(650);
  const tear=async()=>{
    const b=await page.locator('button.packet').boundingBox();
    const x=b.x+b.width*.12,y=b.y+24;
    if(width<600){
      for(let i=0;i<=13;i++){
        await cdp.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':i===13?'touchEnd':'touchMove',touchPoints:i===13?[]:[{x:x+b.width*.83*i/12,y}]});
      }
    }else{
      await page.mouse.move(x,y); await page.mouse.down();
      await page.mouse.move(x+b.width*.83,y,{steps:10}); await page.mouse.up();
    }
    await page.waitForSelector('.play-launch');
    await landed();
    assert.equal(await page.locator('.turn-front .portrait').evaluate(i=>i.complete&&i.naturalWidth>0),true);
  };
  await tear();
  await page.waitForTimeout(400);
  await snap('single');
  await click('prepare-one');
  await page.waitForTimeout(700);
  assert.equal((await getSave(page)).ledger.length,1);
  await tear();
  await page.waitForTimeout(500);
  assert.equal((await getSave(page)).ledger.length,2);
  await click('prepare-one');
  await action('ten').evaluate(b=>{for(let i=0;i<12;i++)b.click()});
  await page.waitForSelector('.rank-up');
  await page.waitForTimeout(540);
  await snap('chest');
  await click('next');
  await landed();
  await click('skip');
  await page.waitForSelector('.result-spread');
  assert.equal(await page.locator('.result-spread .card-tile').count(),10);
  const first=await getSave(page);
  assert.equal(first.ledger.length,3);
  assert.equal(first.ledger.at(-1).rewards.length,1);
  await settle(page,'.result-spread .card-tile');
  await page.locator('#toast').waitFor({state:'hidden'});
  await snap('ten');
  if(width===390){
    await page.waitForTimeout(600);
    for(let i=0;i<32;i++){
      await page.evaluate(()=>scrollBy({top:36,behavior:'instant'}));
      await page.waitForTimeout(45);
    }
    await page.waitForTimeout(1200);
    assert.ok(await page.evaluate(()=>document.querySelector('.result-spread .card-tile:last-child').getBoundingClientRect().bottom<=document.querySelector('.bottom-nav').getBoundingClientRect().top+1));
  }
  if(width===390){
    await cdp.send('Page.stopScreencast');
    const list=[];
    for(const [i,[time,data]] of frames.entries()){
      await writeFile(dir+'/'+i+'.jpg',Buffer.from(data,'base64'));
      list.push('file '+i+'.jpg','duration '+(frames[i+1]?frames[i+1][0]-time:.5));
    }
    await writeFile(dir+'/frames.txt',list.join('\n'));
  }

  await page.locator('[data-route=market]').click();
  await snap('market');
  assert.equal(await page.locator('.pack-gaps').count()>0,url.includes('trial=60'));
  const pack=await action('claim').getAttribute('data-id');
  await click('claim');
  await page.locator('[data-action=choose][data-id="'+pack+'"]').click();
  await click('single'); await landed();
  const saved=await getSave(page);
  assert.equal(saved.market.claims.length,1);
  assert.equal(saved.ledger.at(-1).pack,pack);
  await page.locator('[data-route=album]').click();
  await page.locator('.series summary').first().click();
  await settle(page,'.series[open] .card-tile');
  await snap('album');
  await page.locator('.series[open] .card-tile').first().click();
  await page.locator('.showcase-export summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),click('share')]);
  const png=await readFile(await download.path());
  assert.equal(png.readUInt32BE(16),1080);
  await page.keyboard.press('Escape');
  await click('settings');
  const [exported]=await Promise.all([page.waitForEvent('download'),click('export')]);
  const data=await readFile(await exported.path());
  assert.deepEqual(JSON.parse(data),saved);
  await page.locator('#import-file').setInputFiles({name:'test.json',mimeType:'application/json',buffer:data});
  await page.locator('#replace').click();
  await page.locator('dialog').waitFor({state:'hidden'});
  await page.reload();
  await page.waitForSelector('.series');
  assert.deepEqual(await getSave(page),saved);
  assert.deepEqual(issues,[]);
  console.log(width,height,'PASS');
  await page.close();
}
} finally {await browser.close()}
