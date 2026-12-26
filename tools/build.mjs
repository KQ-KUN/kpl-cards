import {checkReleases} from './check-releases.mjs';
import {localArt} from './local-art.mjs';
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'dist');
await checkReleases();
// Each build replaces only the owned build directory.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const name of ['index.html', 'level.html', 'original.html', 'level', 'style.css', 'assets', 'data', 'src', 'licenses']) {
  await cp(resolve(root, name), resolve(output, name), { recursive: true });
}
for(const file of ['preview.json','v03.json','history.json','media']){
  await cp(resolve(root,'review',file),resolve(output,'review',file),{recursive:true});
}
await localArt(output);
console.log('Built dist/');
