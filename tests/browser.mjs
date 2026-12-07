import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CARDS_PLAYWRIGHT ?? 'playwright');
const directory = fileURLToPath(new URL('../verification/', import.meta.url));
const artifacts = fileURLToPath(new URL('../verification/sample-cards/', import.meta.url));
const url = process.env.CARDS_URL ?? 'http://127.0.0.1:4179/cards/';
const appOrigin = new URL(url).origin;
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CARDS_CHROMIUM });
const issues = [];
const checks = [];
const state = page => page.evaluate(() => JSON.parse(localStorage.getItem('kplgame.cards.v1')));
const main = page => page.locator('main');
const screenshot = (page, file, fullPage = false) => page.screenshot({ path: resolve(directory, file + '.png'), fullPage });
const readJson = async name => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url)));
const cards = await readJson('cards');
const teams = await readJson('teams');
const originPage = [];
const packLoaded = page => page.locator('.packet-border img').first().waitFor();
const namedButton = (page, name) => page.getByRole('button', { name, exact: true });
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const download = async (page, action) => {
  const here = page.waitForEvent('download');
  await action();
  return here;
};

function monitor(page) {
  page.on('request', request => { if (!request.url().startsWith(appOrigin + '/')) issues.push('运行时外部请求 ' + request.url()); });
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', message => { if (message.type() === 'error') issues.push(message.text()); });
  page.on('requestfailed', request => issues.push(`请求失败 ${request.url()} ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) issues.push(`HTTP ${response.status()} ${response.url()}`); });
}

async function fit(page) {
  await page.waitForFunction(() => [...document.images].every(image => image.complete));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflows horizontally');
  assert.equal(await page.locator('.portrait').evaluateAll(elements => elements.filter(image => !image.complete || image.naturalWidth === 0).length), 0);
}

try {
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const desktop = await desktopContext.newPage();
  monitor(desktop);
  assert.equal((await desktop.goto(url, { waitUntil: 'networkidle' })).status(), 200);
  await packLoaded(desktop);
  await fit(desktop);
  await screenshot(desktop, '01-desktop-home');
  await namedButton(desktop, '抽卡概率').click();
  const odds = desktop.getByRole('dialog');
  assert.equal(await odds.locator('dd').first().textContent(), '68%');
  await desktop.keyboard.press('Escape');
  assert.equal(await desktop.evaluate(() => document.activeElement.textContent), '抽卡概率');

  // Observe the moving seal mid-animation using the browser's animation timeline.
  await desktop.evaluate(() => {
    window.tearCapture = new MutationObserver(() => {
      const seal = document.querySelector('.is-tearing .packet-seal');
      if (!seal) return;
      window.tearCapture.disconnect();
      for (const animation of seal.closest('.stage').getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 473;
      }
    });
    window.tearCapture.observe(document.querySelector('main'), { childList: true });
  });
  const packet = desktop.locator('button.packet');
  const packetBounds = await packet.boundingBox();
  await desktop.mouse.move(packetBounds.x + 80, packetBounds.y + 75);
  await desktop.mouse.down();
  await desktop.mouse.move(packetBounds.x + 107, packetBounds.y + 75, { steps: 4 });
  assert.match(await packet.locator('.packet-mouth').evaluate(el => el.style.clipPath), /^polygon/);
  await screenshot(desktop, 'v02-mid-gesture');
  await desktop.mouse.up();
  assert.equal(await state(desktop), null, 'a partial tear should not submit a draw');
  assert.equal(await packet.locator('.packet-mouth').evaluate(el => el.style.clipPath), '');
  await desktop.evaluate(() => {
    const next = Math.random;
    let remaining = 2;
    Math.random = () => {
      if (--remaining >= 0) return .99999;
      Math.random = next;
      return next();
    };
  });
  await desktop.mouse.move(packetBounds.x + 80, packetBounds.y + 75);
  await desktop.mouse.down();
  await desktop.mouse.move(packetBounds.x + 150, packetBounds.y + 71, { steps: 8 });
  await desktop.mouse.up();
  await desktop.locator('.is-tearing .packet-seal').waitFor();
  assert.equal((await state(desktop)).ledger.length, 1);
  assert.ok(await desktop.locator('.is-tearing .rip-trace').count());
  const deckProgress = await desktop.locator('.is-tearing .emerging-deck').evaluate(deck => ({
    opacity: Number(getComputedStyle(deck).opacity),
    duration: deck.getAnimations()[0].effect.getTiming().duration,
  }));
  assert.ok(deckProgress.opacity > .75 && deckProgress.duration >= 900);
  await screenshot(desktop, '02-desktop-tear');
  assert.ok(await desktop.locator('.is-tearing .emerging-card').isVisible());
  await desktop.locator('.is-tearing').evaluate(node => node.getAnimations({ subtree: true }).forEach(animation => animation.play()));
  await desktop.locator('button.card-back').waitFor();
  await screenshot(desktop, '03-desktop-card-back');
  await desktop.locator('button.card-back').press('Enter');
  await desktop.locator('.reveal-card .player').waitFor();
  assert.equal(await desktop.locator('.rare-reveal .card-face').getAttribute('data-tier'), 'UR');
  assert.equal(await desktop.locator('.reveal-card .card-status').textContent(), '新卡');
  await desktop.locator('.reveal-card button').click();
  assert.ok(await desktop.getByRole('dialog').isVisible());
  await desktop.keyboard.press('Escape');
  await nav(desktop, '图鉴').click();
  await desktop.getByRole('heading', { name: '收藏图鉴' }).waitFor();
  assert.equal(await desktop.locator('.cards-grid .card-face').count(), 20);
  await fit(desktop);
  await screenshot(desktop, '05-desktop-album');
  const shownPortraits = new Set();
  for (const card of cards) {
    const control = desktop.locator(`.cards-grid button[data-id="${card.id}"]`);
    const face = control.locator('.card-face');
    assert.equal(await face.getAttribute('data-team'), card.team);
    assert.equal(await face.getAttribute('data-tier'), card.rarity);
    assert.equal(await face.evaluate(el => el.style.getPropertyValue('--primary')), teams[card.team].primary);
    assert.deepEqual(await face.locator('.portrait').evaluate(img => [img.naturalWidth, img.naturalHeight]), [24, 32]);
    assert.deepEqual(await face.locator('.arena').evaluate(img => [img.naturalWidth, img.naturalHeight]), [88, 64]);
    shownPortraits.add(await face.locator('.portrait').getAttribute('src'));
    await control.click();
    if (card.serial === 2) await screenshot(desktop, '04-desktop-detail');
    const output = await download(desktop, () => desktop.getByRole('button', { name: '保存分享图' }).click());
    const path = resolve(artifacts, output.suggestedFilename());
    await output.saveAs(path);
    const png = await readFile(path);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), 768);
    assert.equal(png.readUInt32BE(20), 1024);
    await desktop.keyboard.press('Escape');
  }
  assert.equal(shownPortraits.size, 20);
  checks.push('拖动撕包与逐张翻卡、键盘操作、20 张本地头像与战队主题、20 张 768×1024 PNG 实际下载');

  await nav(desktop, '市场').click();
  await desktop.getByRole('heading', { name: '卡包市场' }).waitFor();
  assert.equal(await desktop.locator('.market-pack').count(), 19);
  await screenshot(desktop, '06-desktop-market');
  await namedButton(desktop, '特辑').click();
  await desktop.locator('button[data-id="fmvp"]').click();
  await namedButton(desktop, '开十包').click();
  await desktop.locator('button.card-back').waitFor();
  await desktop.locator('button.card-back').click();
  await namedButton(desktop, '下一张').click();
  assert.ok(await desktop.locator('button.card-back').isVisible());
  await namedButton(desktop, '全部翻开').click();
  await desktop.getByRole('heading', { name: '十连结果' }).waitFor();
  assert.equal(await desktop.locator('.cards-grid .card-tile').count(), 10);
  const initial = await state(desktop);
  assert.equal(initial.ledger.length, 2);
  assert.equal(initial.ledger[1].cards.length, 10);
  const qualified = new Set(cards.filter(card => card.tags.includes('fmvp')).map(card => card.id));
  assert.ok(initial.ledger[1].cards.every(id => qualified.has(id)));
  await screenshot(desktop, '07-desktop-ten');
  await desktop.reload({ waitUntil: 'networkidle' });
  assert.deepEqual(await state(desktop), initial);
  await nav(desktop, '记录').click();
  await desktop.locator('.history-row').first().waitFor();
  assert.equal(await desktop.locator('.history-row').count(), 2);
  assert.equal(await desktop.locator('.record-chip').count(), 11);
  const allDraws = initial.ledger.flatMap(batch => batch.cards);
  await nav(desktop, '图鉴').click();
  await desktop.locator('select[data-filter="owned"]').selectOption('owned');
  assert.equal(await desktop.locator('.cards-grid .card-tile').count(), new Set(allDraws).size);
  assert.ok((await desktop.locator('.section-head').textContent()).includes(`${11 - new Set(allDraws).size} 张重复`));

  await namedButton(desktop, '设置与存档').click();
  const save = await download(desktop, () => namedButton(desktop, '导出存档').click());
  const exported = await readFile(await save.path());
  assert.deepEqual(JSON.parse(exported), initial);
  const file = desktop.locator('#import-file');
  await file.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"version":999}') });
  await desktop.getByText('无法读取此存档。', { exact: false }).waitFor();
  assert.deepEqual(await state(desktop), initial);
  const modified = { ...initial, pack: 'base', settings: { sound: false, motion: 'reduced' } };
  await file.setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(modified)) });
  await namedButton(desktop, '覆盖当前存档').click();
  await desktop.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.deepEqual(await state(desktop), modified);
  assert.equal(await desktop.locator('html').getAttribute('data-motion'), 'reduced');
  checks.push('十连两张逐翻与全部翻开、FMVP 指定卡池、存档刷新、历史/重复数、JSON 导出和显式导入、坏存档保护');

  // Two pages share an origin and contend for the Web Lock.
  await nav(desktop, '开包').click();
  const sibling = await desktop.context().newPage();
  monitor(sibling);
  await sibling.goto(url, { waitUntil: 'networkidle' });
  const one = page => namedButton(page, '开一包').click();
  await Promise.all([one(desktop), one(sibling)]);
  await Promise.all([desktop.locator('button.card-back').waitFor(), sibling.locator('button.card-back').waitFor()]);
  const combined = await state(sibling);
  assert.equal(combined.ledger.length, 4);
  assert.equal(combined.ledger.flatMap(batch => batch.cards).length, 13);
  assert.equal(new Set(combined.ledger.map(batch => batch.id)).size, 4);
  await sibling.close();
  checks.push('同源两个标签页同时开包，13 张记录与四个批次均保留');

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  monitor(phone);
  await phone.goto(url, { waitUntil: 'networkidle' });
  await fit(phone);
  await screenshot(phone, '08-mobile-home');
  const touch = await phone.context().newCDPSession(phone);
  async function touchTap(locator) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    const tapPoint = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tapPoint] });
    await new Promise(resolve => setTimeout(resolve, 45));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const phonePack = await phone.locator('button.packet').boundingBox();
  const point = { x: Math.round(phonePack.x + phonePack.width / 2), y: Math.round(phonePack.y + 36) };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  for (const dx of [15, 35, 55, 72]) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + dx, y: point.y }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await phone.locator('button.card-back').waitFor();
  await touchTap(phone.locator('button.card-back'));
  await phone.locator('.reveal-card > button.card-tile').waitFor();
  await screenshot(phone, '09-mobile-reveal');
  await touchTap(nav(phone, '图鉴'));
  await phone.getByRole('heading', { name: '收藏图鉴' }).waitFor();
  await fit(phone);
  await screenshot(phone, '12-mobile-album');
  await touchTap(phone.locator('.cards-grid .card-tile').first());
  await phone.getByRole('dialog').waitFor();
  await screenshot(phone, '10-mobile-detail');
  await touchTap(phone.getByRole('button', { name: '关闭', exact: true }));
  await phone.getByRole('dialog').waitFor({ state: 'hidden' });
  await touchTap(nav(phone, '市场'));
  await phone.getByRole('heading', { name: '卡包市场' }).waitFor();
  await screenshot(phone, '11-mobile-market');
  checks.push('390px 竖屏触控拆包、翻牌、图鉴详情和市场');

  const adaptive = await browser.newPage({ reducedMotion: 'reduce' });
  monitor(adaptive);
  await adaptive.goto(url, { waitUntil: 'networkidle' });
  assert.equal(await adaptive.locator('html').getAttribute('data-motion'), 'reduced');
  for (const width of [320, 390, 768, 1024, 1366, 1440]) {
    await adaptive.setViewportSize({ width, height: 900 });
    for (const [tab, heading] of [['开包', '赛场卡册'], ['图鉴', '收藏图鉴'], ['市场', '卡包市场']]) {
      await nav(adaptive, tab).click();
      await main(adaptive).getByRole('heading', { name: heading }).first().waitFor();
      await fit(adaptive);
    }
  }
  await nav(adaptive, '开包').click();
  await namedButton(adaptive, '开一包').click();
  await adaptive.locator('button.card-back').waitFor();
  assert.equal(await adaptive.locator('.stage').evaluate(stage => stage.getAnimations({ subtree: true }).length), 0);
  await namedButton(adaptive, '设置与存档').click();
  await adaptive.getByLabel('开包动画').selectOption('full');
  await adaptive.waitForFunction(() => document.documentElement.dataset.motion === 'full');
  await adaptive.keyboard.press('Escape');
  await adaptive.locator('button[data-action="reset"]').click();
  await namedButton(adaptive, '开一包').click();
  await adaptive.locator('.is-tearing').waitFor();
  assert.ok(await adaptive.locator('.emerging-deck').evaluate(deck => deck.getAnimations().length > 0));
  await adaptive.locator('button.card-back').waitFor();
  assert.equal((await state(adaptive)).settings.motion, 'full');
  checks.push('320/390/768/1024/1366/1440px 主页面无横向溢出，系统减少动画和手动完整动画均生效');

  const hub = await browser.newPage();
  for (const route of ['/', '/kpl2k/', '/guessing/', '/link/']) {
    const response = await hub.goto(new URL(route, url).href, { waitUntil: 'domcontentloaded' });
    originPage.push({ route, status: response.status(), title: await hub.title() });
    assert.equal(response.status(), 200);
  }
  const smoke = await hub.evaluate(() => localStorage.getItem('kplgame.cards.v1'));
  assert.equal(smoke, null);
  assert.deepEqual(issues, []);
  checks.push('现有 Portal 与 2K、Guessing、Link 入口本地 HTTP 200，游戏运行零外部请求、控制台及网络错误');
  await writeFile(resolve(directory, 'local-result.json'), JSON.stringify({ url, userAgent: await desktop.evaluate(() => navigator.userAgent), checks, originPage, issues }, null, 2) + '\n');
  console.log(checks.join('\n'));
} finally {
  await browser.close();
}
