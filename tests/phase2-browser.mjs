// Run against a production build with all requests outside the local origin blocked.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT??'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
const url=new URL(process.env.CARDS_URL??'http://127.0.0.1:4271/cards/level.html?trial=60');
const out=resolve(process.argv[2]??'verification/phase2');
await mkdir(out,{recursive:true});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===url.origin)return route.continue();
    errors.push(u.hostname);
    return route.abort();
  });
  await page.goto(url.href);
  await page.locator('[data-action=ten]').tap();
  await page.waitForSelector('.reveal-stage:not(.is-launching)');
  await page.reload();
  await page.locator('[data-route=album]').tap();
  await page.waitForSelector('details.series');
  await page.getByText('冠军阵容',{exact:true}).click();
  assert.equal(await page.locator('.collection-group').count(),18);
  assert.equal(await page.getByText('待发行',{exact:true}).count(),47);
  await page.screenshot({path:resolve(out,'rosters.png')});
  const n=await page.evaluate(async()=>{
    const {trialCatalog}=await import('./level/trial.mjs');
    const {shareImage}=await import('./level/artwork.mjs');
    const {makeShare}=await import('./level/share.mjs');
    const c=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history'].map(async s=>(await fetch('./'+s+'.json')).json())));
    const {themeFor}=await import('./level/render.mjs');
    const players=new Set();
    for(const card of c.cards.values()){
      const path=c.art.cards[card.id].portrait;
      players.add(path);
      const img=await shareImage(path);
      if(img.naturalHeight!==36||!themeFor(c,card).badge)throw Error(card.id);
    }
    globalThis.capture=async i=>{
      const b=await makeShare([...c.cards.values()][i],c);
      return new Promise(resolve=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(b);
      });
    };
    return players.size;
  });
  assert.equal(n,60);
  for(let i=0;i<60;i++){
    const png=Buffer.from(await page.evaluate(i=>globalThis.capture(i),i),'base64');
    assert.equal(png.readUInt32BE(16),768);
    assert.equal(png.readUInt32BE(20),1024);
    await writeFile(resolve(out,'card-'+(i+1)+'.png'),png);
  }
  assert.deepEqual(errors,[]);
  console.log('Offline PASS: 60 unique sprites, 60 badges, 60 shares, 18 rosters, 47 pending, zero external requests');
}finally{await browser.close()}
