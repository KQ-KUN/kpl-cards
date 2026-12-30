import {updateSeries} from './series.mjs';
import {requirements} from './print-policy.mjs';
import {trophy,celebrateCup} from './cup.mjs';
import {trialCatalog} from './trial.mjs';
import {tally} from './engine.mjs';
import {makeRepository} from './storage.mjs';
import {makeShare,downloadBlob} from './share.mjs';
import {shareImage} from './artwork.mjs';
import {artFor} from './art.mjs';
import {prints,collection,printFace} from './prints.mjs';
const $=s=>document.querySelector(s);
const face=$('#face'),team=$('#team'),select=$('select');
const fail=e=>{$('#error').textContent=e.message;};
let generation=0;
async function champions(c,state){
 const token=++generation;
 const {cards,unlocked,missing}=state;
 const art=cards.map(card=>artFor(c,card));
 const [scene,...sprites]=await Promise.all([art[3].image,...art.map(a=>a.portrait)].map(path=>shareImage(path)));
 if(token!==generation)return;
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
 if(unlocked){
  for(let j=0;j<95;j++){
   const x=65+(j*157)%2260,y=236+(j*71)%570;
   if(Math.abs(x-1200)<190)continue;
   ctx.save();ctx.translate(x,y);ctx.rotate(j*.81);
   rect(['#ffca35','#fff5aa','#e9922d'][j%3],0,0,12+j%10,26);ctx.restore();
  }
  trophy(ctx,1200,246,14);
 }
 for(let i=0;i<5;i++){
  const x=350+i*425,y=940-Math.abs(i-2)*30;
  rect('#250d2544',x-132,y-14,264,34);
  const locked=missing.includes(cards[i]);
  if(locked){
   const mask=document.createElement('canvas');mask.width=mask.height=36;
   const m=mask.getContext('2d');m.drawImage(sprites[i],0,0,36,36);
   m.globalCompositeOperation='source-in';m.fillStyle='#3d3348';m.fillRect(0,0,36,36);
   ctx.drawImage(mask,x-216,y-408,432,432);
   text('?',x,y-142,94,'#fff2bf','center');
  }else{
   ctx.save();
   if(unlocked){
    // Replace only the raised sleeve area in the keepsake, leaving the source intact.
    const sides=i===2?[-1,1]:[i===0||i===3?-1:1];
    for(const side of sides){
     const lift=i===2;
     const line=lift?[[6,11],[9,13],[11,16],[12,20],[12,24],[12,28],[10,31],[8,34],[6,37]]:
       [[6,11],[9,12],[11,15],[13,18],[13,i%2?21:22]];
     for(const border of [true,false]){
      const edge=border?12:0;
      for(const [j,[dx,dy]] of line.entries()){
       const color=j===line.length-1?'#ffce9f':j===line.length-2?'#fff5dd':i===1||lift?'#f7eee3':'#ca2938';
       rect(border?'#462430':color,x+side*dx*12-24-edge,y-dy*12-edge,48+edge*2,60+edge*2);
      }
     }
    }
    ctx.beginPath();
    ctx.rect(x-216,y-408,432,276);
    const l=sides.includes(-1)?72:216,r=sides.includes(1)?72:216;
    ctx.rect(x-l,y-132,l+r,156);ctx.clip();
   }
   ctx.drawImage(sprites[i],x-216,y-408,432,432);
   ctx.restore();
  }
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
 let counts,image,index=0,seq=0,thresholds,complete;
 const cards=[...c.cards.values()];

 function paint(offset=0){
  if(!image)return;
  printFace(face,image,index,offset);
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
    const id=select.value;
    if(n>=thresholds[j])repo.update(fresh=>{
      const total=tally(fresh,c).counts.get(id)??0;
      if(total<requirements(c.cards.get(id),fresh.printBook)[j])throw Error('持有数量已变化');
      return {...fresh,printBook:{...fresh.printBook,selected:{...fresh.printBook.selected,[id]:j}}};
    }).catch(e=>{fail(e);refresh().catch(fail)});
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
  const book=repo.read().printBook;
  thresholds=requirements(c.cards.get(select.value),book);
  const saved=book.selected[select.value]??0;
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
  void updateSeries(c,counts).catch(fail);
  const state=collection(c,counts);
  const won=complete===false&&state.unlocked;
  complete=state.unlocked;
  team.getContext('2d').clearRect(0,0,2400,1350);
  await Promise.all([change(),champions(c,state)]);
  if(won&&complete){
   const motion=repo.read().settings.motion;
   celebrateCup(motion==='reduced'||(motion==='system'&&matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  }
 }
 select.onchange=()=>change().catch(fail);
 face.onpointermove=e=>{paint(300*(e.offsetX/face.clientWidth-.5))};
 repo.listen(()=>refresh().catch(fail));
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh().catch(fail)});
 await refresh();
}
init().catch(fail);
const viewer=$('dialog'),pan=$('#pan'),zoom=$('#zoom');
function closeViewer(){
 if(history.state?.cardZoom)history.back();
 else viewer.close();
}
viewer.oncancel=e=>{e.preventDefault();closeViewer()};
$('#close').onclick=closeViewer;
window.addEventListener('popstate',()=>viewer.close());
zoom.onclick=()=>{
 const fit=pan.classList.toggle('fit');
 zoom.textContent=fit?'放大':'全图';
};
for(const source of document.querySelectorAll('section canvas')){
 const title=source.getAttribute('aria-label');
 source.setAttribute('role','button');
 source.setAttribute('aria-label','放大查看 '+title);
 source.tabIndex=0;
 source.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();source.click()}
 };
 source.onclick=()=>{
  if(viewer.open)return;
  const copy=document.createElement('canvas');
  copy.width=source.width;copy.height=source.height;
  copy.getContext('2d').drawImage(source,0,0);
  copy.setAttribute('aria-label',title);
  pan.className=source.closest('#ttg')?'wide':'';
  pan.replaceChildren(copy);
  $('#title').textContent=source.closest('section').querySelector('h2').textContent.split(' · ')[0];
  history.pushState({cardZoom:true},'',location.href);
  viewer.showModal();
  pan.scrollTo(0,0);
  zoom.hidden=pan.scrollWidth<=pan.clientWidth;
  zoom.textContent='全图';
  pan.focus();
 };
}
