import {readFile} from 'node:fs/promises';
import {createCatalog,snapshot} from '../level/engine.mjs';
import {trialCatalog} from '../level/trial.mjs';
const read=async name=>JSON.parse(await readFile(new URL('../'+name+'.json',import.meta.url)));
export async function checkReleases(){
 const standard=createCatalog(...await Promise.all(['data/cards','data/teams','data/packs','level/rarities'].map(read)));
 const trial=trialCatalog(...await Promise.all(['review/preview','review/v03','data/packs','level/rarities','data/champions','review/history'].map(read)));
 for(const [series,catalog] of Object.entries({standard,trial})){
  if(catalog.published)continue;
  // Review the proposed snapshot and append it to the corresponding array.
  // Never edit, reorder or replace already released entries.
  console.error(series,JSON.stringify(snapshot(catalog)));
  throw Error('Unregistered rules in '+series+'; append a reviewed snapshot before building');
 }
}
