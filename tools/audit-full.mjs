import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,existsSync,mkdtempSync,readdirSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';

const env=process.env,ci=env.GITHUB_ACTIONS==='true';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha=git('rev-parse','HEAD'),short=sha.slice(0,8);
const version=JSON.parse(readFileSync('package.json')).version;
const name='kpl-cards-audit-'+version+'-'+short;
const root=resolve(env.CARDS_AUDIT_ROOT||tmpdir());
mkdirSync(root,{recursive:true});
const work=mkdtempSync(join(root,name+'-')),out=join(work,'audit'),publish=join(work,'public');
for(const path of [out,publish])mkdirSync(path);
const base='ef54d10309f256a98d56f7655d2f7466062b22c5';
const run=ci?'https://github.com/KQ-KUN/kpl-cards/actions/runs/'+env.GITHUB_RUN_ID:'local';
const preview='https://raw.githack.com/KQ-KUN/kpl-cards/'+sha+'/level.html?trial=60';
const checks=[],pending=['Season-specific uniforms for 12 drafts remain unverified.','Four candidate images await path-specific approval. Public artifacts exclude unapproved media.'];
if(git('status','--porcelain','--untracked-files=no'))pending.push('Local tracked changes present during tests.');
const log=s=>String(s).replaceAll(process.cwd(),'<repo>').replaceAll(work,'<work>')
 .replace(/(?:[a-z]:[\\/]|\/home\/|\/Users\/|\/tmp\/)[^\r\n]*/ig,'<path>')
 .replace(/(?:gh[pousr]_|github_pat_|bearer\s+|token[=:])\S+/ig,'[redacted]');
function step(id,task){
 const start=Date.now();
 let message='',pass=false;
 try{message=task()||'OK';pass=true}catch(error){message=error.message;process.exitCode=1}
 const result=pass?'PASS':'FAIL';
 const seconds=((Date.now()-start)/1000).toFixed(1);
 writeFileSync(join(out,id+'.log'),log(message));
 console.log(id,result,seconds);
 if(!pass)console.error(log(message).slice(-1100));
 checks.push([id,result,seconds]);
 return pass;
}
function cmd(bin,args,extra={}){
 const r=spawnSync(bin,args,{windowsHide:true,timeout:600000,maxBuffer:12e6,encoding:'utf8',env:{...env,...extra}});
 const text=(r.stdout||'')+(r.stderr||'');
 if(r.status!==0)throw Error(text+' '+(r.error?.code||r.signal||r.status));
 return text;
}
const node=(args,e)=>cmd(process.execPath,args,e);
const servers=[];
async function serve(dir,dist){
 const probe=createServer();
 await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
 const port=probe.address().port;
 await new Promise(resolve=>probe.close(resolve));
 const server=spawn(process.execPath,['tools/serve.mjs','--port='+port,...(dist?['--dist']:[])],{cwd:dir,stdio:'ignore',windowsHide:true});
 servers.push(server);
 const url='http://127.0.0.1:'+port+'/cards/';
 for(let i=0;i<70;i++){
  if(server.exitCode!==null)throw Error('server exited');
  if(await fetch(url+'level.html').then(x=>x.ok,()=>false))return url;
  await wait(100);
 }
 throw Error('server timeout');
}
function movie(list,dest){
 return cmd('ffmpeg',['-loglevel','error','-f','concat','-safe','1','-i',list,'-vf','fps=30,format=yuv420p','-c:v','libx264','-crf','17','-movflags','+faststart',join(out,dest+'.mp4')]);
}
try{
 step('unit',()=>node(['--test','tests/*.test.mjs']));
 step('history',()=>node(['--test','tests/history.test.mjs','tests/migration.test.mjs','tests/releases.test.mjs','tests/source.test.mjs','tests/phase4.test.mjs']));
 const built=step('build',()=>node(['tools/build.mjs']));
 step('economy',()=>{
  node(['tools/economy045.mjs',out]);
  for(const [key,size] of Object.entries({stats:72,last:720,tiers:60,usage:6})){
   const rows=readFileSync(join(out,key+'.csv'),'utf8').trim().split('\n').slice(1);
   assert.equal(rows.length,size);
   for(const row of rows){
    assert.doesNotMatch(row,/NaN|Infinity/);
    if(key==='stats')assert.equal(row.split(',')[2],'10000');
   }
  }
  return '6 x 10000';
 });
 if(!built)throw Error('Build failed; browser checks incomplete');
 step('dist',()=>{
  const files=readdirSync('dist',{recursive:true}).map(x=>x.replaceAll('\\','/'));
  for(const f of files){
   assert.doesNotMatch(f,/(^|\/)(tests?|tools|verification|node_modules|debug|\.git)(\/|$)|\.map$/);
   if(f.endsWith('.mjs'))assert.doesNotMatch(readFileSync(join('dist',f),'utf8'),/\bdebugger\b|localhost:\d+|127\.0\.0\.1:/);
  }
  assert.deepEqual(files.filter(x=>x.endsWith('.html')).sort(),['index.html','level.html','level/collection.html','original.html']);
  return 'Allowlisted HTML entries, no test runner or debug endpoint';
 });
 const baseline=join(work,'baseline');mkdirSync(baseline);
 execFileSync('git',['archive','--format=tar','-o',join(work,'base.tar'),base]);
 cmd('tar',['-xf',join(work,'base.tar'),'-C',baseline]);
 const url=await serve(process.cwd(),true),old=await serve(baseline,false);
 const trial=url+'level.html?trial=60';
 const suite=(id,file=id,site=trial,args=[],extra={})=>step(id,()=>node(['tests/'+file+'.mjs',...args],{
  CARDS_URL:site,PRINT_URL:url+'level/collection.html',BASELINE:old+'level.html',CARDS_FRAMES:join(work,id),...extra
 }));
 for(const id of ['phase2-browser','share043','collection-browser','prints-browser','random045'])suite(id,id,trial,[join(out,id)]);
 step('raw-video',()=>{
  const video=join(out,'random045','random-ten.webm');
  const duration=Number(cmd('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',video]));
  assert.ok(duration>=8);
  return duration+' seconds';
 });
 step('art',()=>node(['tools/art045.mjs',out]));
 suite('timing');
 suite('performance','perf045',url,[join(out,'perf.csv')]);
 suite('loading','loading',url);
 suite('large-browser','large-browser',url);
 suite('stability','stability',url);
 suite('trial','stability',trial,['390']);
 for(const dir of ['trial','stability','loading','large-browser']){
  const folder=join(work,dir);
  if(existsSync(folder))for(const f of readdirSync(folder).filter(x=>/\.(png|json)$/.test(x)))copyFileSync(join(folder,f),join(out,dir+'-'+f));
 }
 step('ten-video',()=>movie(join(work,'trial','frames.txt'),'open'));
 step('cup-video',()=>movie(join(out,'collection-browser','frames','list.txt'),'unlock'));
 if(existsSync(env.CARDS_PORTAL||'../kplgame/dist'))suite('original','browser',url);
 else pending.push('Legacy cross-project portal smoke requires the sibling portal build. Run locally with CARDS_PORTAL.');
}catch(e){step('runner',()=>{throw e})}
finally{for(const child of servers)child.kill()}
const failed=checks.filter(row=>row[1]==='FAIL').map(row=>row[0]);
const report=['KPL Cards '+version,'Commit '+sha,'Run '+run,'Preview '+preview,'Failed '+(failed.join(', ')||'none'),'Pending',...pending,'Checks (seconds)',...checks.map(row=>row.join(' '))].join('\n');
writeFileSync(join(out,'report.txt'),report);
writeFileSync(join(out,'results.csv'),['suite,result,seconds',...checks.map(x=>x.join(','))].join('\n'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function inventory(folder){
 const files=readdirSync(folder,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>join(x.parentPath,x.name)).sort();
 writeFileSync(join(folder,'SHA256SUMS'),files.map(f=>digest(readFileSync(f))+'  '+f.slice(folder.length+1).replaceAll('\\','/')).join('\n')+'\n');
}
// Only purpose-built summaries are eligible. Never recursively upload the work tree.
for(const file of ['report.txt','results.csv','perf.csv','assets.csv','stats.csv','last.csv','tiers.csv','usage.csv']){
 const path=join(out,file);
 if(!existsSync(path))continue;
 const text=readFileSync(path,'utf8');
 if(file.endsWith('.csv'))assert.doesNotMatch(text,/(^|,)[=+@]|(^|,)-(?![0-9])/m);
 assert.doesNotMatch(text,/\x00|[A-Za-z]:[\\/](?!\/)|\/home\/|\/Users\/|github_pat_|gh[pousr]_|@|bearer\s/i);
 copyFileSync(path,join(publish,file));
}
inventory(publish);
if(ci){
 assert.equal(sha,env.GITHUB_SHA);
 assert.match(name,/^kpl-cards-audit-\d+\.\d+\.\d+-[a-f0-9]{8}$/);
 cmd('gitleaks',['dir','--no-banner','--redact','--ignore-gitleaks-allow',publish]);
 const {appendFileSync}=await import('node:fs');
 appendFileSync(env.GITHUB_OUTPUT,'name='+name+'\npath='+publish+'\n');
}
inventory(out);
if(!ci){
 const archive=join(work,name+'.zip');
 cmd('python',['-m','zipfile','-c',archive,out]);
 cmd('python',['-m','zipfile','-t',archive]);
 console.log(archive);
}
