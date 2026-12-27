import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT??'playwright');
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
const out=resolve(process.argv[2]||'verification/share043');
await mkdir(out,{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto(process.env.PRINT_URL);
 await page.waitForFunction(()=>document.querySelector('#ttg p').textContent.length>0);
 await page.evaluate(async()=>{
  const {trialCatalog}=await import('./trial.mjs');
  const {makeShare}=await import('./share.mjs');
  const {paintSeries}=await import('./series.mjs');
  const c=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
   .map(async path=>(await fetch('../'+path+'.json')).json())));
  const card=[...c.cards.values()][0];
  const outside={};
  window.capture=async ([format,index])=>{
   const el=document.createElement('canvas');
   if(['fly','ttg'].includes(format)){
    el.width=2400;el.height=1350;
    const counts=new Map([...c.cards.keys()].map(id=>[id,1]));
    if((await paintSeries(c,format,counts,el)).length)throw Error('series');
    return el.toDataURL().split(',')[1];
   }
   c.prints={[card.id]:index};
   const blob=await makeShare(card,c,format);
   const bitmap=await createImageBitmap(blob);
   el.width=bitmap.width;el.height=bitmap.height;
   const ctx=el.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
   if(format==='poster')ctx.clearRect(126,401,828,1080);
   else ctx.clearRect(53,60,662,863);
   const rest=el.toDataURL();
   if(index&&rest!==outside[format])throw Error('background or signature changed');
   outside[format]=rest;
   return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob)});
  };
 });
 for(const [format,width,height,num] of [['card',768,1024,5],['poster',1080,1920,5],['fly',2400,1350,1],['ttg',2400,1350,1]]){
  const hashes=new Set();
  for(let i=0;i<num;i++){
   const b=Buffer.from(await page.evaluate(args=>window.capture(args),[format,i]),'base64');
   assert.equal(b.readUInt32BE(16),width);assert.equal(b.readUInt32BE(20),height);
   hashes.add(createHash('sha256').update(b).digest('hex'));
   await writeFile(resolve(out,format+i+'.png'),b);
  }
  assert.equal(hashes.size,num);console.log(format,num,'PASS');
 }
}finally{await browser.close()}
