// Render the independent review set with the production share renderer.
// Start tools/serve.mjs --dist --port=4241. Pass the reviewed media directory and output directory.
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.CARDS_PLAYWRIGHT??'playwright');
const [media,output]=process.argv.slice(2);
assert(media && output,'Expected media and output directories');
const load=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url)));
const checksums=JSON.parse(await readFile(resolve(media,'checksums.json'),'utf8'));
const rows=await load('review/v03.json');
const catalog=await load('review/preview.json');
const old=await load('data/cards.json');
assert.deepEqual(catalog.cards.slice(0,20),old);
assert.equal(new Set(catalog.cards.map(c=>[c.playerId,c.seasonId,c.team].join('-'))).size,60);
assert.equal(new Set(rows.map(r=>r.id)).size,60);
assert.equal(rows.length,60);
assert.equal(catalog.cards.length,60);
const images=new Map();
for (const [i,row] of rows.entries()){
  const card=catalog.cards[i];
  assert.equal(card.serial,i+1);
  assert.equal(row.id,card.id);
  assert.equal(row.grade,card.rarity);
  assert.equal(row.name,card.name);
  const art=catalog.art.cards[row.id];
  assert.equal(art.scene,row.scene);
  for(const [path,hash] of [[art.portrait,checksums[row.id][0]],[row.background,checksums[row.id][1]]]){
    if(!path.startsWith('assets/review/') && !path.startsWith('assets/venues/'))continue;
    assert.match(hash,/^[a-f0-9]{64}$/);
    const body=await readFile(resolve(media,hash+(path.endsWith('.png')?'.png':'.webp')));
    assert.equal(createHash('sha256').update(body).digest('hex'),hash);
    images.set(path,body);
  }
}
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CARDS_CHROMIUM});
try{
  const page=await browser.newPage();
  await page.route('**/cards/assets/**',route=>{
    const key=new URL(route.request().url()).pathname.slice('/cards/'.length);
    return images.has(key)?route.fulfill({body:images.get(key),contentType:key.endsWith('.png')?'image/png':'image/webp'}):route.continue();
  });
  await page.goto('http://127.0.0.1:4241/cards/');
  await page.waitForSelector('[data-action=single]');
  await page.evaluate(c=>globalThis.catalogReview=c,catalog);
  for(const card of catalog.cards){
    const bytes=await page.evaluate(async card=>{
      const {makeShare}=await import('./level/share.mjs');
      const blob=await makeShare(card,globalThis.catalogReview);
      return await new Promise(resolve=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(blob);
      });
    },card);
    await writeFile(resolve(output,'card-'+card.serial+'.png'),Buffer.from(bytes,'base64'));
  }
  console.log('60 cards exported');
}finally{await browser.close()}
