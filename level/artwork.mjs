import {artFor} from './art.mjs';

const pending=new Map(),ready=new Map();
export const failed=new Set();
const placeholder='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><path d="M60 6L73 45L114 60L73 74L60 114L46 74L6 60L46 45Z" fill="#f9ce78" stroke="#917343" stroke-width="4"/></svg>');
const paper='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="380" height="200"><rect width="380" height="200" fill="#e9eadc"/><path d="M0 0h380v32H0zM0 160h380v40H0z" fill="#c8d7cb"/><path d="M0 48h380v8H0zM0 144h380v8H0z" fill="#fff"/></svg>');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function refresh(path){
  for(const img of document.querySelectorAll('img[data-resource]')){
    if(img.dataset.resource!==path)continue;
    if(ready.has(path))img.src=ready.get(path).src;
    img.classList.toggle('art-missing',failed.has(path));
  }
}

// Source previews have no build step. Only resolve the two pinned build inputs.
function resourceURL(path){
  const local=new URL('../'+path,import.meta.url);
  if(local.hostname!=='raw.githack.com'||!local.pathname.startsWith('/KQ-KUN/kpl-cards/'))return local;
  if(/^avatar-library\/sprites\/[\w-]+\.png$/.test(path))
    return new URL('/KQ-KUN/kpl-cards/5924d7232aae5b583331b662e9ac837063f13add/'+path,local);
  const badge=/^assets\/teams\/(10036|10002|10010|10032)\.png$/.exec(path);
  if(badge)return new URL('/KQ-KUN/kpl2k/e6d65d36a03823b1be7cfd0abc206c1c676e764c/app/assets/team_icons/'+badge[1]+'.png',local);
  return local;
}

async function load(path,priority){
  for(let i=0;i<3;i++){
    if(i)await wait(400*i);
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),path.includes("illustrations/")?25000:4500);
    let url;
    try{
      const urlPath=resourceURL(path);
      const response=await fetch(urlPath,{
        signal:controller.signal,priority,cache:i?'reload':'default'
      });
      if(!response.ok)throw new Error('artwork');
      url=URL.createObjectURL(await response.blob());
      const image=new Image();
      image.src=url;
      await image.decode();
      ready.set(path,image);
      failed.delete(path);
      refresh(path);
      return;
    }catch{
      if(url)URL.revokeObjectURL(url);
    }finally{clearTimeout(timer);}
  }
  failed.add(path);
  refresh(path);
}
export function requestImage(path,priority='high'){
  if(ready.has(path))return Promise.resolve();
  if(!pending.has(path))pending.set(path,load(path,priority).finally(()=>pending.delete(path)));
  return pending.get(path);
}
export function imageAttrs(path,arena=false){
  if(!failed.has(path))void requestImage(path);
  return `data-resource="${path}" src="${ready.get(path)?.src??(arena?paper:placeholder)}"`;
}
export async function shareImage(path){
  await requestImage(path);
  if(!ready.has(path))throw new Error('插画未就绪，请重试');
  return ready.get(path);
}
export function preload(catalog){
  const queue=new Set(),scenes=new Set();
  for(const card of catalog.cards.values()){
    const art=artFor(catalog,card);
    queue.add(art.portrait);
    for(const badge of Object.values(catalog.teams[card.team].badges))queue.add(badge);
    scenes.add(art.image);
  }
  const paths=[...queue];
  async function worker(paths){
    while(paths.length)await requestImage(paths.shift(),'low');
  }
  for(let i=0;i<4;i++)void worker(paths);
  void worker([...scenes]);
  window.addEventListener('online',()=>{for(const path of failed)void requestImage(path);});
}
