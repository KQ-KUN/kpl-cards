import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const readJson = async file => JSON.parse(await readFile(resolve(root, file), 'utf8'));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CARDS_PLAYWRIGHT ?? 'playwright');
const [index, cards, teams, art] = await Promise.all([
  'avatar-library/sprites.json', 'data/cards.json', 'data/teams.json', 'data/art.json',
].map(readJson));
const output = resolve(process.argv[2] ?? resolve(root, 'local-portraits/v10/browser'));
await mkdir(output, { recursive: true });
const sampleByTeam = new Map();
const batch = process.env.CARDS_AVATAR_BATCH;
const rank = asset => createHash('sha256').update(`v10-preview/${asset.key}`).digest('hex');
for (const asset of index.sort((a, b) => b.batch.localeCompare(a.batch) || rank(a).localeCompare(rank(b)))) {
  if ((!batch || batch === asset.batch) && teams[asset.teamId] &&
      asset.review === 'pending_visual_review' && !sampleByTeam.has(asset.teamId)) {
    sampleByTeam.set(asset.teamId, asset);
  }
}
const samples = [...sampleByTeam.values()].slice(0, 4);
assert.ok(samples.length > 0, 'Expected at least one indexed sprite with an existing team theme');

const contentTypes = { '.css': 'text/css', '.mjs': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><title>赛场卡册素材抽检</title><body><main class="showcase-stage capture-mode"></main>');
    return;
  }
  try {
    const allowed = /^(?:style\.css|(?:src|assets|avatar-library\/sprites)\/[\p{L}\p{N}_ ./-]+)$/u;
    const file = decodeURIComponent(url.pathname.slice(1));
    const type = contentTypes[extname(file)];
    if (!allowed.test(file) || file.split('/').includes('..') || !type) throw new Error('Invalid resource path');
    const payload = await readFile(resolve(root, file));
    res.writeHead(200, { 'Content-Type': type }).end(payload);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CARDS_CHROMIUM });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const issues = [];
  page.on('pageerror', error => issues.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) issues.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const report = [];
  for (const [i, asset] of samples.entries()) {
    const donor = cards.find(card => card.team === asset.teamId && card.seasonId === asset.seasonId)
      ?? cards.find(card => card.team === asset.teamId);
    const scene = art.cards[donor?.id]?.scene ?? 'arena';
    const card = { id: asset.key, name: asset.name, team: asset.teamId, seasonId: asset.seasonId,
      season: asset.season, lane: asset.lane, rarity: asset.rarity || 'N', games: asset.games || '—', serial: i + 1, honors: [], heroes: [] };
    const team = teams[asset.teamId];
    const period = { ...team.periods?.[asset.seasonId], name: asset.team };
    const previewTeam = { ...team, periods: { ...team.periods, [asset.seasonId]: period } };
    const catalog = { teams: { ...teams, [asset.teamId]: previewTeam },
      art: { scenes: art.scenes, cards: { [card.id]: { scene, portrait: asset.asset, box: asset.box } } } };
    const measured = await page.evaluate(async ({ card, catalog, asset }) => {
      const { cardFace } = await import('/src/render.mjs');
      const { artFor, sceneLayout } = await import('/src/art.mjs');
      const stage = document.querySelector('main');
      stage.innerHTML = cardFace(card, catalog, true);
      await Promise.all([...stage.querySelectorAll('img')].map(img => img.decode()));
      await document.fonts.ready;
      const portrait = stage.querySelector('.portrait');
      const scene = stage.querySelector('.card-picture');
      const effectiveRatio = portrait.offsetHeight * (asset.box[5] - asset.box[3]) / asset.box[1] / scene.clientHeight;
      return { width: portrait.naturalWidth, height: portrait.naturalHeight, effectiveRatio, targetRatio: sceneLayout.sprite,
        nearest: getComputedStyle(portrait).imageRendering, underFrame: portrait.getBoundingClientRect().bottom <= scene.getBoundingClientRect().bottom,
        correctAsset: artFor(catalog, card).portrait === asset.asset };
    }, { card, catalog, asset });
    assert.equal(measured.width, 36);
    assert.equal(measured.height, 36);
    assert.equal(measured.nearest, 'pixelated');
    assert.ok(measured.underFrame && measured.correctAsset);
    assert.ok(Math.abs(measured.effectiveRatio - measured.targetRatio) < 0.025);
    await page.screenshot({ path: resolve(output, `${i + 1}-card.png`), animations: 'disabled' });
    const exports = [];
    for (const [format, width, height] of [['card', 768, 1024], ['poster', 1080, 1920]]) {
      const data = await page.evaluate(async ({ card, catalog, format }) => {
        const { makeShare } = await import('/src/share.mjs');
        const blob = await makeShare(card, catalog, format);
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      }, { card, catalog, format });
      const png = Buffer.from(data, 'base64');
      assert.equal(png.readUInt32BE(16), width);
      assert.equal(png.readUInt32BE(20), height);
      const file = `${i + 1}-${format === 'card' ? 'share' : 'poster'}.png`;
      await writeFile(resolve(output, file), png);
      exports.push({ file, width, height });
    }
    report.push({ name: asset.name, key: asset.key, team: asset.team, scene, measured, exports });
  }
  assert.deepEqual(issues, []);
  await writeFile(resolve(output, 'report.json'), JSON.stringify({ viewport: [390, 844], samples: report, issues }, null, 2) + '\n');
  console.log(`${report.length} samples rendered at 390×844, with ${report.length * 2} PNG exports`);
} finally {
  await browser?.close();
  server.close();
}
