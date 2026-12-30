import {readFileSync as read,writeFileSync as write,existsSync} from 'node:fs';
import {PNG} from 'pngjs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {trialCatalog} from '../level/trial.mjs';
import {artFor} from '../level/art.mjs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const out=process.argv[2],base='ef54d10309f256a98d56f7655d2f7466062b22c5';
const [preview,rows,...rest]=['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history'].map(x=>JSON.parse(read('dist/'+x+'.json')));
const c=trialCatalog(preview,rows,...rest);
const hash=data=>createHash('sha256').update(data).digest('hex');
const sheet=new PNG({width:6*384,height:10*512});
const pair=new PNG({width:3*576,height:4*288});
const candidates=JSON.parse(read('tools/candidates045.json'));
const list=['serial,name,season,team,source,path,sha256,baseline,candidate,selection,kit'];
function place(src,dst,x,y,w,h){
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const a=(Math.floor(j*src.height/h)*src.width+Math.floor(i*src.width/w))*4;
  dst.data.writeUInt32LE(src.data.readUInt32LE(a),((j+y)*dst.width+i+x)*4);
 }
}
let k=0;
for(const card of c.cards.values()){
 const n=card.serial,r=rows.find(row=>row.serial===n);
 const {portrait,image}=artFor(c,card);
 assert.ok(existsSync('dist/'+image));
 const bytes=read('dist/'+portrait);
 const face=PNG.sync.read(bytes);
 assert.equal(face.width,36);assert.equal(face.height,36);
 let old='',candidate='',selection='current';
 if(r.source==='new-draft'){
  assert.equal(r.asset,[card.playerId,card.seasonId,card.team].join('-')+'.png');
  const prior=execFileSync('git',['show',base+':'+portrait]);
  old=hash(prior);
  let next=bytes;
  if(candidates[n]){
   candidate=candidates[n];
   const path=process.env.CARDS_CANDIDATES&&join(process.env.CARDS_CANDIDATES,n+'.png');
   if(path&&existsSync(path))next=read(path);
   if(hash(next)===candidate)selection=hash(bytes)===candidate?'integrated':'local-candidate';
   else {assert.equal(hash(bytes),old);selection='pending-media'}
  }else selection='retained';
  const x=k%3*576,y=Math.floor(k/3)*288;
  place(PNG.sync.read(prior),pair,x,y,288,288);
  place(PNG.sync.read(next),pair,x+288,y,288,288);k++;
 }
 list.push([n,card.name,card.season,r.team,r.source,portrait,hash(bytes),old,candidate,selection,old?'pending':''].join(','));
 const rendered=PNG.sync.read(read(join(out,'phase2-browser','card-'+n+'.png')));
 place(rendered,sheet,(n-1)%6*384,Math.floor((n-1)/6)*512,384,512);
}
assert.equal(k,12);assert.equal(list.length,61);
write(join(out,'assets.csv'),list.join('\n')+'\n');
write(join(out,'overview.png'),PNG.sync.write(sheet));
write(join(out,'compare.png'),PNG.sync.write(pair));
console.log('60 exports, 12 pairs. Order:',list.filter(line=>line.includes('new-draft')).map(x=>x.split(',')[0]).join(' '));
