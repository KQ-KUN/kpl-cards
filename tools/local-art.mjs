import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const snapshot='5924d7232aae5b583331b662e9ac837063f13add';
const hash=b=>createHash('sha256').update(b).digest('hex');

export async function localArt(output){
  // Content-addressed cache outside dist. A clean checkout only needs the
  // public pinned PNGs; no Git objects or private checkout are consulted.
  const cache=resolve(process.env.CARDS_ART_CACHE||resolve(root,'node_modules/.cache/cards-art'));
  await mkdir(cache,{recursive:true});
  async function asset(expected,url,transform=bytes=>bytes){
    const file=resolve(cache,expected);
    try{
      const bytes=await readFile(file);
      if(hash(bytes)===expected)return bytes;
    }catch(error){if(error.code!=='ENOENT')throw error;}
    if(process.env.CARDS_OFFLINE==='1')throw Error('Missing verified asset '+expected);
    const raw=execFileSync('curl',['--proto','=https','--fail','--silent','--show-error',
      '--max-time','45','--retry','3',url],{maxBuffer:2000000});
    const bytes=transform(raw);
    if(hash(bytes)!==expected)throw Error('Asset checksum mismatch '+expected);
    await writeFile(file,bytes);
    return bytes;
  }
  const teamFiles={
    10036:'13894beb472e68d81a9ec5e0168d718e8a84482baa8b33166743aa98f16a08a6',
    10002:'4c859543e78efdc61ab81eae0db6963b0e89793f541f391337ee57695ad8794d',
    10010:'aad77253de23766069c0b29bc7039cfd4de89c69e7e3b1f9c61ccdad4d17ecd4',
    10032:'46c188b493a87d6cb89388874bceee0332924eb06a7346677daed6565c93c04b'
  };
  // Use the public KPL2K snapshot. Strip PNG metadata without decoding or changing pixels.
  for(const [id,expected] of Object.entries(teamFiles)){
    const path='assets/teams/'+id+'.png';
    let image;
    try { image=await readFile(resolve(root,path)); }
    catch(error){
      if(error.code!=='ENOENT')throw error;
      image=await asset(expected,'https://raw.githubusercontent.com/KQ-KUN/kpl2k/e6d65d36a03823b1be7cfd0abc206c1c676e764c/app/assets/team_icons/'+id+'.png',raw=>{
      const parts=[raw.subarray(0,8)];
      for(let pos=8;pos<raw.length;){
        const end=pos+raw.readUInt32BE(pos)+12;
        if(!['tEXt','iTXt','zTXt','eXIf'].includes(raw.toString('ascii',pos+4,pos+8)))parts.push(raw.subarray(pos,end));
        pos=end;
      }
      return Buffer.concat(parts);
      });
    }
    if(hash(image)!==expected)throw Error('Team icon checksum mismatch '+id);
    await mkdir(resolve(output,'assets/teams'),{recursive:true});
    await writeFile(resolve(output,path),image);
  }
  const index=JSON.parse(await readFile(resolve(root,'tools/portraits.lock.json')));
  const rows=JSON.parse(await readFile(resolve(root,'review/v03.json')));
  const paths=new Set();
  for(const row of rows.filter(r=>r.source==='5924d723')){
    const expected=index[row.asset];
    if(!expected || !/^avatar-library\/sprites\/[\w-]+\.png$/.test(row.asset) ||
       !/^[a-f0-9]{64}$/.test(expected))throw Error('Invalid sprite index '+row.serial);
    const bytes=await asset(expected,'https://raw.githubusercontent.com/KQ-KUN/kpl-cards/'+snapshot+'/'+row.asset);
    const dest=resolve(output,row.asset);
    await mkdir(dirname(dest),{recursive:true});
    await writeFile(dest,bytes);
    paths.add(row.asset);
  }
  if(paths.size!==25)throw Error('Expected 25 pinned sprites');
}
