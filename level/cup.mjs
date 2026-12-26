// Draw a pixel trophy on a 20 × 18 grid.
export function trophy(ctx,x,y,unit){
 const colors={d:'#70371b',b:'#c7741a',g:'#ffbe32',l:'#ffe685',w:'#fffbe1'};
 const rows=[
 '   dddddddddddddd   ',
 '   dlwwwwllllllbd   ',
 'ddddgglwwllgggbbdddd',
 'dlldgglwwllgggbbdgld',
 'dgddgglwllllggbbddbd',
 'dgd dglwlllggbbd dbd',
 ' dgddglwlllggbbddbd ',
 '  dbbdgllgggbbdbbd  ',
 '    ddgglgggbbdd    ',
 '      ddggbbdd      ',
 '        dlgd        ',
 '        dlgd        ',
 '       dlggbd       ',
 '      dllllgbd      ',
 '     dddddddddd     ',
 '     dbllllllbd     ',
 '    dgggggggggbd    ',
 '    dddddddddddd    '];
 rows.forEach((row,j)=>[...row].forEach((c,i)=>{
  if(colors[c]){ctx.fillStyle=colors[c];ctx.fillRect(x+(i-10)*unit,y+j*unit,unit,unit)}
 }));
}
export function celebrateCup(reduced,studio=false){
 document.querySelector('.cup-unlock')?.remove();
 const el=document.createElement('aside');
 el.className='cup-unlock';el.setAttribute('role','status');
 el.innerHTML='<canvas width="200" height="180"></canvas><strong>冠军纪念卡解锁</strong><span>成都 AG 超玩会 · 2024 夏季赛</span>';
 trophy(el.querySelector('canvas').getContext('2d'),100,0,10);
 document.body.append(el);
 if(!reduced){
  el.animate([{opacity:0,transform:'translate(-50%,30%) scale(.75)'},{opacity:1,transform:'translate(-50%,-6%) scale(1.04)',offset:.23},{opacity:1,transform:'translate(-50%,0)',offset:.35},{opacity:1,offset:.87},{opacity:0}],{duration:2900,easing:'ease-out',fill:'forwards'});
  for(let i=0;i<42;i++){
   const bit=document.createElement('i');
   bit.style.cssText='position:absolute;top:25%;left:50%;width:7px;height:12px;background:'+['#ffce45','#fff590','#ee5732'][i%3];
   el.append(bit);
   const dx=(i%2?1:-1)*(30+i*5);
   bit.animate([{transform:'translate(0,0)'},{transform:'translate('+dx+'px,-'+(50+i%9*15)+'px) rotate(210deg)',offset:.34},{transform:'translate('+dx*1.2+'px,255px) rotate(580deg)',opacity:0}],{duration:1350+i%7*150,fill:'both'});
  }
  if(studio)document.querySelector('#team')?.animate([{transform:'scale(.92)'},{transform:'scale(1.025)'},{transform:'none'}],800);
 }
 setTimeout(()=>el.remove(),3000);
}
