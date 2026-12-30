export async function settle(page, selector) {
 await page.locator(selector).first().waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForFunction(sel=>{
  const roots=[...document.querySelectorAll(sel)].filter(x=>x.getClientRects().length);
  return roots.length && roots.every(el=>{
   for(let node=el;node;node=node.parentElement){
    if(+getComputedStyle(node).opacity<.999)return false;
   }
   if(el.getAnimations({subtree:true}).some(a=>Number.isFinite(a.effect.getTiming().iterations)&&a.playState==='running'))return false;
   return [...el.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth&&!img.classList.contains('art-missing'));
  });
 },selector,{timeout:15000});
 await page.evaluate(async sel=>{
  const images=[...document.querySelectorAll(sel)].flatMap(el=>[...el.querySelectorAll('img')]);
  await Promise.all(images.filter(i=>i.getClientRects().length).map(i=>i.decode()));
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
 },selector);
}
