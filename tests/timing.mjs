import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
try{
 for(let i=0;i<5;i++){
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(12000);
  const start=performance.now();
  await p.goto(process.env.CARDS_URL);
  const tap=s=>p.locator(s).first().tap();
  const action=a=>'[data-action='+a+']';
  const landed=()=>p.waitForSelector('.reveal-stage:not(.is-launching)');
  await p.waitForSelector(action('single'));
  const t=performance.now();
  await tap(action('single'));await landed();
  const t1=performance.now();
  await tap(action('prepare-one'));await p.waitForSelector(action('single'));
  const t2=performance.now();
  await tap('[data-route=market]');
  const id=await p.locator(action('claim')).first().getAttribute('data-id');
  await tap(action('claim'));
  const t3=performance.now();
  await tap('[data-action=choose][data-id="'+id+'"]');
  await tap(action('single'));await landed();
  const t4=performance.now();
  console.log(JSON.stringify([t-start,t2-t,t3-t2,t4-t3,t1-t].map(Math.round)));
  await p.close();
 }
}finally{await browser.close()}
