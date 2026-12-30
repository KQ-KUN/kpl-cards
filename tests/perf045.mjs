import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
const table=['version,sample,readyMs,heapKiB,landingMs,landingHeapKiB'];
try{
 for(let i=1;i<=5;i++)for(const [version,url] of [['baseline',process.env.BASELINE],['candidate',new URL('level.html',process.env.CARDS_URL).href]]){
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Performance.enable');
  const heap=async()=>Math.round((await cdp.send('Performance.getMetrics')).metrics.find(x=>x.name==='JSHeapUsedSize').value/1024);
  const start=performance.now();
  await p.goto(url,{waitUntil:'commit'});
  await p.waitForSelector('[data-action=single]');
  const ready=Math.round(performance.now()-start),initial=await heap();
  const action=performance.now();
  await p.tap('[data-action=single]');
  await p.waitForSelector('.reveal-stage:not(.is-launching)');
  table.push([version,i,ready,initial,Math.round(performance.now()-action),await heap()].join(','));
  await p.close();
 }
 writeFileSync(process.argv[2],table.join('\n')+'\n');
 console.log(table.join('\n'));
}finally{await browser.close()}
