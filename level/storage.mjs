import {migratePrints} from './print-policy.mjs';
import {emptySave,parseSave,serialize,STORE,tally} from './engine.mjs';

const sources=[['kplgame.cards.v1','原版'],['kplgame.cards.level-preview.v1','宝箱预览版']];

export function sourceChoices(items) {
  const valid = items.filter(item => item.save);
  return {
    choices: valid.length ? valid : [{label:'新建存档',save:emptySave(),total:0}],
    damaged: items.length - valid.length,
  };
}

function openDatabase(slot){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(slot,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('saves');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}

// Read/modify/write within one transaction, including across tabs without Web Locks.
function transaction(db,mode,fn){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('saves',mode);
    const store=tx.objectStore('saves');
    const request=store.get('current');
    let result,problem;
    request.onsuccess=()=>{
      try { result=fn(request.result,store); }
      catch(error){ problem=error; tx.abort(); }
    };
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(problem??new Error('存档写入失败，请检查可用空间'));
  });
}

export async function makeRepository(catalog,choose){
  const slot=catalog.trial?'kplgame.cards.v03.trial':STORE;
  const db=await openDatabase(slot);
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(slot):null;
  let cache,raw;
  function read(text){
    if(text===undefined)return emptySave();
    return raw===text && cache ? cache : parseSave(text,catalog);
  }
  function accept(text,save){
    raw=text;
    cache=save;
    return save;
  }
  const current=await transaction(db,'readonly',text=>text);
  if(current===undefined){
    const items=(catalog.trial?[]:sources).map(([key,label])=>{
      const text=localStorage.getItem(key);
      if(text===null)return null;
      try {
        const save=parseSave(text,catalog);
        return {key,label,text,save,total:tally(save,catalog).total};
      }catch{return {key,label,text};}
    }).filter(Boolean);
    if(items.length){
      // A write-once snapshot precedes selection and any write to the new slot.
      await transaction(db,'readwrite',(_,store)=>{
        for(const item of items){
          const key='source:'+item.key;
          const req=store.get(key);
          req.onsuccess=()=>{if(req.result===undefined)store.add(item.text,key);};
        }
      });
      const selected=items.length===1&&items[0].save?items[0]:await choose(items);
      if(!selected?.save)throw new Error('未选择有效存档');
      const text=await transaction(db,'readwrite',(existing,store)=>{
        if(existing!==undefined)return existing;
        const next=serialize(selected.save);
        store.add(next,'current');
        return next;
      });
      accept(text,read(text));
    }else accept(undefined,emptySave());
  }else accept(current,read(current));

  function migrate(save){
    if(!catalog.trial||save.printBook)return save;
    return migratePrints(save,tally(save,catalog).counts,key=>{
      try{return localStorage.getItem(key)}catch{return null}
    });
  }
  if(catalog.trial&&!cache.printBook){
    const text=await transaction(db,'readwrite',(old,store)=>{
      const save=read(old);
      if(save.printBook)return old;
      const next=serialize(migrate(save));
      if(old!==undefined)store.put(old,'before-prints');
      store.put(next,'current');
      return next;
    });
    accept(text,read(text));
  }
  async function refresh(){
    const text=await transaction(db,'readonly',value=>value);
    return accept(text,read(text));
  }
  async function update(change,{replacing=false}={}){
    const [text,next]=await transaction(db,'readwrite',(previous,store)=>{
      if(replacing && previous!==raw)throw new Error('其他页面已更新存档，请刷新后重试');
      const next=migrate(change(replacing?null:read(previous)));
      const text=serialize(next);
      if(replacing && previous!==undefined)store.put(previous,'before-import');
      store.put(text,'current');
      return [text,next];
    });
    accept(text,next);
    channel?.postMessage('changed');
    return next;
  }
  async function backups(){
    const tx=db.transaction('saves','readonly');
    const store=tx.objectStore('saves');
    const list=[...sources.map(([k,label])=>['source:'+k,label]),['before-import','上次导入前'],['before-prints','印刷升级前']];
    return (await Promise.all(list.map(([key,label])=>new Promise((resolve,reject)=>{
      const req=store.get(key);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result===undefined?null:{label,text:req.result});
    })))).filter(Boolean);
  }
  return {read:()=>cache,refresh,update,backups,listen(fn){if(channel)channel.onmessage=fn;}};
}
