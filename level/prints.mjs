export const prints=['普通','银色','折射','金色镭射','典藏'];
export {control as thresholds} from './print-policy.mjs';
export function collection(catalog,counts){
 const roster=catalog.champions.find(x=>x.id==='KPL2024S2'&&x.teamId==='10027');
 const cards=roster.players.map(p=>catalog.cards.get(p.card));
 if(cards.length!==5||new Set(cards).size!==5||cards.some((c,i)=>!c||c.playerId!==roster.players[i].playerId||
   c.team!==roster.teamId||c.seasonId!==roster.seasonId))throw Error('冠军阵容不匹配');
 const missing=cards.filter(c=>!counts.get(c.id));
 return {cards,missing,unlocked:!missing.length};
}

export function printFace(canvas,image,index,offset=0){
 const ctx=canvas.getContext('2d');
 if(image)ctx.drawImage(image,0,0);
 if(!index)return;
 const colors=[[],['#66889e','#ffffff','#b6d0e2','#ffffff','#7b93ad'],
 ['#30c4fc','#c5fcff','#ce98ff','#ff98a8','#93ffec'],
 ['#ae5615','#ffcb51','#fff9cd','#f4a525','#ffed87'],
 ['#1c5376','#4df4d2','#fff3b8','#f991da','#6553ce','#70eafc']][index];
 ctx.save();
 const g=ctx.createLinearGradient(-180+offset,950,890+offset,0);
 colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
 ctx.beginPath();ctx.roundRect(5,5,758,1014,36);ctx.clip();
 ctx.globalAlpha=.18;ctx.fillStyle=g;ctx.fillRect(0,0,768,1024);
 ctx.globalAlpha=.96;ctx.strokeStyle=g;ctx.lineWidth=42;ctx.stroke();
 ctx.globalAlpha=.65;ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.strokeRect(28,28,712,968);
 if(index>1){
  ctx.beginPath();
  ctx.rect(0,0,768,125);ctx.rect(0,125,100,899);ctx.rect(668,125,100,899);
  ctx.rect(100,918,568,106);ctx.clip();
  ctx.globalAlpha=.46;
  ctx.globalCompositeOperation='screen';ctx.strokeStyle=g;ctx.lineWidth=3;
  for(let x=-1100;x<900;x+=index===3?22:90){
   ctx.beginPath();ctx.moveTo(x,1024);ctx.lineTo(x+880,0);ctx.stroke();
  }
 }
 if(index===4){
  ctx.globalAlpha=1;
  for(let i=0;i<44;i++){
   const x=42+(i*177)%690,y=40+(i*383)%940,r=5+i%11;
   ctx.fillStyle='#fff';ctx.fillRect(x-r,y-2,r*2,4);ctx.fillRect(x-2,y-r,4,2*r);
  }
 }
 ctx.restore();
}
