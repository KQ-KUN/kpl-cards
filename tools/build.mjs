import { access, cp, mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'dist');
const localPortraits = process.argv.includes('--local-portraits');
const photoDirectory = resolve(root, 'local-portraits');
const photos = localPortraits
  ? JSON.parse(await readFile(resolve(root, 'data/cards.json'), 'utf8')).map(card => card.portrait.split('/').at(-1))
  : [];
await Promise.all(photos.map(name => access(resolve(photoDirectory, name))));
// Each build replaces only the owned build directory.
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const name of ['index.html', 'style.css', 'assets', 'data', 'src', 'licenses']) {
  await cp(resolve(root, name), resolve(output, name), { recursive: true });
}
for (const name of photos) await cp(resolve(photoDirectory, name), resolve(output, 'assets', 'portraits', name));
console.log('Built dist/');
