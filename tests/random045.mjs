import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {settle} from './settle.mjs';
import {mkdir} from 'node:fs/promises';
const out=process.argv[2];
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
try{
 for(const width of [360,390,412,430,1280,1440]){
  const video=width===390?{dir:out,size:{width,height:844}}:undefined;
  const page=await browser.newPage({recordVideo:video,viewport:{width,height:width===360?640:844},isMobile:width<600,hasTouch:width<600});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const start=performance.now();
  await page.goto(process.env.CARDS_URL);
  const click=s=>page.locator(s).first().click();
  await page.waitForSelector('[data-action=ten]');
  const ready=performance.now();
  const heap=async()=>Math.round((await cdp.send('Performance.getMetrics')).metrics.find(x=>x.name==='JSHeapUsedSize').value/1024);
  const initial=await heap();
  const layout=async()=>{
   const issues=await page.evaluate(()=>{
    const failures=[];
    if(document.documentElement.scrollWidth>innerWidth)failures.push('overflow');
    for(const el of document.querySelectorAll('button,select,nav a,.market-caption h3,.pack-gaps')){
     const r=el.getBoundingClientRect();
     if(!r.width||!r.height)continue;
     if(r.width<24||r.height<24){
      if(el.matches('button,select,nav a'))failures.push('target '+el.className);
     }
     if(el.matches('.market-caption h3,.pack-gaps,nav a') && el.scrollWidth>el.clientWidth+1)failures.push('clip '+el.className);
    }
    return failures;
   });
   assert.deepEqual(issues,[]);
  };
  await layout();
  await click('[data-action=ten]');
  await page.waitForSelector('.reveal-stage:not(.is-launching)');
  const landed=performance.now();
  await click('[data-action=skip]');
  await settle(page,'.result-spread .card-tile');
  assert.equal(await page.locator('.result-spread .card-tile').count(),10);
  const finish=performance.now();
  await page.locator('#toast').waitFor({state:'hidden'});
  await layout();
  await page.locator('.result-spread').screenshot({path:out+'/'+width+'-ten.png'});
  if(video){
   await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
   await page.waitForTimeout(1200);
   await page.evaluate(()=>new Promise(resolve=>{
    const start=performance.now(),distance=document.documentElement.scrollHeight-innerHeight;
    function frame(now){
     const t=Math.min(1,(now-start)/3200);
     scrollTo({top:Math.round(distance*(1-Math.cos(Math.PI*t))/2),behavior:'instant'});
     if(t<1)requestAnimationFrame(frame);
     else resolve();
    }
    requestAnimationFrame(frame);
   }));
  }else await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  await page.waitForFunction(()=>document.querySelector('.result-spread .card-tile:last-child').getBoundingClientRect().bottom<=document.querySelector('.bottom-nav').getBoundingClientRect().top+1);
  if(video)await page.waitForTimeout(2200);
  await click('[data-route=market]');
  await page.waitForSelector('.pack-gaps');
  await layout();
  await page.screenshot({path:out+'/'+width+'-market.png'});
  await click('[data-route=album]');
  await click('.series summary');
  await settle(page,'.series[open] .card-tile');
  await layout();
  await page.screenshot({path:out+'/'+width+'-album.png'});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({width,ready:Math.round(ready-start),landing:Math.round(landed-ready),reveal:Math.round(finish-landed),initialKiB:initial,endKiB:await heap()}));
  const recording=page.video();
  await page.close();
  if(video){
   const {rename}=await import('node:fs/promises');
   await rename(await recording.path(),out+'/random-ten.webm');
  }
 }
}finally{await browser.close()}
