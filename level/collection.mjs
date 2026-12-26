import {trialCatalog} from './trial.mjs';
import {tally} from './engine.mjs';
import {makeRepository} from './storage.mjs';
import {makeShare,downloadBlob} from './share.mjs';
import {shareImage} from './artwork.mjs';
import {artFor} from './art.mjs';
import {prints,thresholds,collection,printFace} from './prints.mjs';
const $=s=>document.querySelector(s);
const face=$('#face'),team=$('#team'),select=$('select');
const fail=e=>{$('#error').textContent=e.message;};
async function champions(c,state){
 const {cards,unlocked,missing}=state;
 const art=cards.map(card=>artFor(c,card));
 const [scene,...sprites]=await Promise.all([art[3].image,...art.map(a=>a.portrait)].map(path=>shareImage(path)));
 const ctx=team.getContext('2d');
 ctx.imageSmoothingEnabled=false;
 const rect=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 function text(s,x,y,size,color='#fff8dd',align='left'){
  ctx.fillStyle=color;ctx.font='900 '+size+'px system-ui, Microsoft YaHei';ctx.textAlign=align;ctx.fillText(s,x,y);
 }
 rect('#991f31',0,0,2400,1350);
 rect('#ffdb96',18,18,2364,1314);
 rect('#b52b37',28,28,2344,1294);
 ctx.drawImage(scene,0,0,scene.width,scene.height,40,-48,2320,1190);
 rect('#a11f32',0,0,2400,205);
 text('成都 AG 超玩会',82,141,104);
 text('2024  /  KPL 夏季赛冠军',2310,133,78,'#ffdfa2','right');
 rect('#f7cb77',0,200,2400,10);
 const shade=ctx.createLinearGradient(0,600,0,1130);
 shade.addColorStop(0,'#2e122900');shade.addColorStop(1,'#341529d9');
 rect(shade,40,600,2320,545);
 for(let i=0;i<5;i++){
  const x=350+i*425,y=940-Math.abs(i-2)*30;
  rect('#250d2544',x-132,y-14,264,34);
  ctx.drawImage(sprites[i],x-216,y-408,432,432);
  text(cards[i].name,x,1060,78,'#fff8dd','center');
 }
 rect('#ffdb96',40,1140,2320,11);
 text('✦   CHAMPIONS    /    SUMMER  2024',90,1260,64);
 text('KPL GAME     •     01',2310,1260,58,'#ffe0a7','right');
 $('#progress').textContent=unlocked?'5 / 5　冠军纪念卡已解锁':(5-missing.length)+' / 5　还差 '+missing.map(x=>x.name).join('、');
 $('#share').disabled=!unlocked;
 $('#share').onclick=()=>{if(unlocked)team.toBlob(b=>downloadBlob(b,'AG-2024-summer.png'))};
}
async function init(){
 const c=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history']
  .map(async path=>(await fetch('../'+path+'.json')).json())));
 const repo=await makeRepository(c);
 let counts,image,index=0,seq=0;
 const cards=[...c.cards.values()];
 const key=()=> 'kplgame.cards.v04.print.'+select.value;
 function paint(offset=0){
  if(!image)return;
  printFace(face,image,index,offset);
  if((counts.get(select.value)??0)<thresholds[index]){
   const ctx=face.getContext('2d');
   ctx.save();ctx.fillStyle='#193745';ctx.fillRect(295,940,178,62);
   ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 34px system-ui';
   ctx.fillText('试印预览',384,984);ctx.restore();
  }
 }
 function show(i){
  index=i;
  const n=counts.get(select.value)??0;
  $('nav').replaceChildren(...prints.map((label,j)=>{
   const button=document.createElement('button');
   button.textContent=label;
   const tag=document.createElement('small');
   tag.textContent=n>=thresholds[j]?'已解锁':thresholds[j]+' 张';
   button.append(tag);button.setAttribute('aria-pressed',j===index);
   button.onclick=()=>{
    show(j);
    if(n>=thresholds[j])localStorage.setItem(key(),String(j));
   };
   return button;
  }));
  $('#status').textContent='持有 '+n+' 张　·　'+(n>=thresholds[i]?prints[i]+'已解锁':'试印预览，还差 '+(thresholds[i]-n)+' 张');
  paint();
 }
 async function change(){
  const ticket=++seq;
  image?.close();image=null;
  face.getContext('2d').clearRect(0,0,768,1024);
  const saved=Number(localStorage.getItem(key()));
  show(Number.isInteger(saved)&&(counts.get(select.value)??0)>=thresholds[saved]?saved:0);
  const next=await createImageBitmap(await makeShare(c.cards.get(select.value),c));
  if(ticket!==seq)return next.close();
  image=next;show(index);
 }
 async function refresh(){
  counts=tally(await repo.refresh(),c).counts;
  const current=select.value;
  select.replaceChildren(...cards.map(x=>new Option(x.name+' · '+x.season+' × '+(counts.get(x.id)??0),x.id)));
  select.value=current||cards.find(x=>counts.has(x.id))?.id||cards[0].id;
  select.disabled=false;
  $('#share').disabled=true;
  await Promise.all([change(),champions(c,collection(c,counts))]);
 }
 select.onchange=()=>change().catch(fail);
 face.onpointermove=e=>{paint(300*(e.offsetX/face.clientWidth-.5))};
 repo.listen(()=>refresh().catch(fail));
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh().catch(fail)});
 await refresh();
}
init().catch(fail);
