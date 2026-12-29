import {artFor} from './art.mjs';
import {shareImage} from './artwork.mjs';
import {downloadBlob} from './share.mjs';

export const editions={fly:[2,15],ttg:[9,10,20,35,36,37,43,44,45]};
export function series(c,key,counts){
 const byNo=new Map([...c.cards.values()].map(x=>[x.serial,x]));
 const cards=editions[key].map(n=>byNo.get(n));
 if(cards.some(x=>!x||(key==='fly'?x.playerId!==cards[0].playerId||x.name!=='Fly':x.team!=='10017')))throw Error('系列版本不匹配');
 const missing=cards.filter(x=>!counts.get(x.id));
 return {cards,missing};
}
export async function paintSeries(c,key,counts,canvas){
 const {cards,missing}=series(c,key,counts);
 const art=cards.map(x=>artFor(c,x));
 const fly=key==='fly',ctx=canvas.getContext('2d');
 const sprites=await Promise.all(art.map(x=>shareImage(x.portrait)));
 const scenes=await Promise.all(art.slice(0,fly?2:1).map(x=>shareImage(x.image)));
 ctx.imageSmoothingEnabled=false;
 const box=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
 const type=(label,x,y,size,color,align='center')=>{
  ctx.textAlign=align;ctx.fillStyle=color;ctx.font='900 '+size+'px system-ui,Microsoft YaHei';ctx.fillText(label,x,y);
 };
 const ink=fly?'#392731':'#074d62';
 box(0,0,2400,1350,fly?'#fff4de':'#effffb');
 scenes.forEach((img,i)=>{
  ctx.save();
  if(fly){
   ctx.beginPath();ctx.moveTo(i?1300:0,180);ctx.lineTo(i?2400:1300,180);
   ctx.lineTo(i?2400:1100,1150);ctx.lineTo(i?1100:0,1150);ctx.closePath();ctx.clip();
  }
  const w=fly?1940:2400;
  ctx.drawImage(img,fly?i*1200-370:0,180,w,970);
  ctx.restore();
 });
 if(fly){
  ctx.beginPath();ctx.moveTo(1300,180);ctx.lineTo(1100,1150);ctx.lineWidth=22;ctx.strokeStyle='#fff2ca';ctx.stroke();
  box(0,180,1300,28,'#ffc227');box(1300,180,1100,28,'#c32939');
 }else box(0,180,2400,26,'#18c5bf');
 type(fly?'Fly   /   跨队生涯':'广州 TTG   /   战队收藏',72,127,88,ink,'left');
 type(fly?'2023    →    2024':'2021   ·   2023   ·   2026',2320,120,60,ink,'right');
 for(const [i,card] of cards.entries()){
  const x=fly?600+1200*i:160+i*260,y=fly?916:815,s=fly?540:270;
  const locked=missing.includes(card);
  ctx.save();
  if(locked)ctx.filter='brightness(0.14) grayscale(1)';
  ctx.drawImage(sprites[i],x-s/2,y-s,s,s);
  ctx.restore();
  if(locked)type('?',x,y-s*.4,s*.24,'#fff');
  if(fly){
   box(x-432,944,864,140,i?'#aa2132':'#ffcb43');
   type((i?'济南 RW 侠':'重庆狼队')+'   '+(i?'2024 夏':'2023 春'),x,1038,65,i?'#fff':ink);
  }else{
   box(x-115,846,230,166,'#f5fffcf5');
   type(card.name,x,916,54,ink);
   type(card.season.slice(0,4),x,985,44,'#197478');
  }
 }
 type('KPL GAME    /    '+(fly?'CAREER   01':'CLUB   01'),72,1280,54,ink,'left');
 type(missing.length?'已收录 '+(cards.length-missing.length)+' / '+cards.length:'✦   全系列收录',2320,1280,62,ink,'right');
 return missing;
}
let generation=0;
export async function updateSeries(c,counts){
 const tick=++generation;
 await Promise.all(Object.keys(editions).map(async key=>{
  const el=document.getElementById(key),button=el.querySelector('button'),canvas=el.querySelector('canvas');
  button.disabled=true;
  canvas.width=2400;
  const buffer=document.createElement('canvas');buffer.width=2400;buffer.height=1350;
  const missing=await paintSeries(c,key,counts,buffer);
  if(tick!==generation)return;
  canvas.getContext('2d').drawImage(buffer,0,0);
  const progress=el.querySelector('p');
  progress.replaceChildren(missing.length?'还差 '+missing.length+' 张　':'已集齐');
  for(const x of missing){
   const label=document.createElement('span');
   label.textContent=x.name+' #'+x.serial;
   progress.append(label);
  }
  button.disabled=!!missing.length;
  button.onclick=()=>{if(!missing.length)canvas.toBlob(b=>downloadBlob(b,key+'-collection.png'))};
 }));
}
