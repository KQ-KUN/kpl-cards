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
const art = await readJson('art');
const recordTab = page => namedButton(page, '记录');
const originPage = [];
const packLoaded = page => page.locator('.packet-border img').first().waitFor();
const namedButton = (page, name) => page.getByRole('button', { name, exact: true });
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const download = async (page, action) => {
  const here = page.waitForEvent('download');
  await action();
  return here;
};
const exportCard = async (page, label) => {
  await page.locator('.showcase-export summary').click();
  return download(page, () => namedButton(page, label).click());
};

async function measureOpeningHandoff(deck) {
  return deck.evaluate(el => {
    const animation = el.getAnimations()[0];
    const { duration } = animation.effect.getTiming();
    animation.currentTime = duration - 1;
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });
}

function assertSameCard(before, after) {
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(before[key] - after[key]) < 1, `card ${key} jumped from ${before[key]} to ${after[key]}`);
  }
}

function monitor(page) {
  page.setDefaultTimeout(10_000);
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
  await desktop.clock.setFixedTime(new Date('2026-12-08T12:00:00+08:00'));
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
        animation.currentTime = 0;
      }
    });
    window.tearCapture.observe(document.querySelector('main'), { childList: true });
  });
  const packet = desktop.locator('button.packet');
  const packetBounds = await packet.boundingBox();
  await desktop.mouse.move(packetBounds.x + 80, packetBounds.y + 30);
  await desktop.mouse.down();
  await desktop.mouse.move(packetBounds.x + 107, packetBounds.y + 30, { steps: 4 });
  await desktop.waitForFunction(() => document.querySelector('button.packet').classList.contains('under-tension'));
  assert.match(await packet.locator('.packet-mouth').evaluate(el => el.style.clipPath), /^polygon/);
  await screenshot(desktop, 'v02-mid-gesture');
  await desktop.mouse.up();
  assert.equal(await state(desktop), null, 'a partial tear should not submit a draw');
  await desktop.waitForFunction(() => !document.querySelector('button.packet').classList.contains('under-tension'));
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
  await desktop.mouse.move(packetBounds.x + 80, packetBounds.y + 30);
  await desktop.mouse.down();
  await desktop.mouse.move(packetBounds.x + 150, packetBounds.y + 27, { steps: 8 });
  await desktop.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  const releasedPose = await packet.locator('.packet-seal').evaluate(seal => {
    const style = getComputedStyle(seal);
    return [style.clipPath, style.transform];
  });
  await desktop.mouse.up();
  await desktop.locator('.is-tearing .packet-seal').waitFor();
  assert.deepEqual(await desktop.locator('.is-tearing .packet-seal').evaluate(seal => {
    const style = getComputedStyle(seal);
    return [style.clipPath, style.transform];
  }), releasedPose, 'the committed tear must begin from the displayed grip');
  assert.equal((await state(desktop)).ledger.length, 1);
  assert.ok(await desktop.locator('.is-tearing .rip-trace').count());
  await desktop.locator('.is-tearing').evaluate(node => node.getAnimations({ subtree: true }).forEach(animation => {
    animation.currentTime = animation.effect.getTiming().duration * .57;
  }));
  const deckProgress = await desktop.locator('.is-tearing .emerging-deck').evaluate(deck => ({
    opacity: Number(getComputedStyle(deck).opacity),
    duration: deck.getAnimations()[0].effect.getTiming().duration,
  }));
  assert.ok(deckProgress.opacity > .75 && deckProgress.duration >= 870 && deckProgress.duration <= 980);
  await screenshot(desktop, '02-desktop-tear');
  assert.ok(await desktop.locator('.is-tearing .emerging-card').isVisible());
  const landed = await measureOpeningHandoff(desktop.locator('.emerging-deck'));
  await desktop.locator('.is-tearing').evaluate(node => node.getAnimations({ subtree: true }).forEach(animation => animation.play()));
  await desktop.locator('button.card-back').waitFor();
  const standing = await desktop.locator('button.card-back').boundingBox();
  assertSameCard(landed, standing);
  await screenshot(desktop, '03-desktop-card-back');
  await desktop.evaluate(() => {
    const observer = new MutationObserver(() => {
      const card = document.querySelector('.is-revealing .reveal-card');
      if (!card) return;
      observer.disconnect();
      const animation = card.getAnimations()[0];
      animation.pause();
      animation.currentTime = 0;
    });
    observer.observe(document.querySelector('main'), { childList: true });
  });
  await desktop.locator('button.card-back').press('Enter');
  const turning = desktop.locator('.is-revealing .reveal-card');
  const flip = await turning.evaluate(card => {
    const animation = card.getAnimations()[0];
    const duration = animation.effect.getTiming().duration;
    const angles = [.06, .18, .38, .60, .82, .98].map(fraction => {
      animation.currentTime = fraction * duration;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(card).transform);
      return Math.atan2(-matrix.m13, matrix.m11) * 180 / Math.PI;
    });
    animation.currentTime = duration * .64;
    return { duration, angles };
  });
  assert.equal(flip.duration, 710);
  assert.ok(flip.angles.every((angle, index) => angle < 0 && (!index || angle < flip.angles[index - 1])));
  await screenshot(desktop, '13-desktop-mid-flip');
  await turning.evaluate(card => card.getAnimations()[0].play());
  await desktop.locator('.reveal-card > button.card-tile').waitFor();
  assert.ok(await desktop.locator('.reveal-card > button.card-tile').evaluate(button => button === document.activeElement));
  assertSameCard(standing, await desktop.locator('.reveal-card > button.card-tile').boundingBox());
  assert.equal(await desktop.locator('.rare-reveal .card-face').getAttribute('data-tier'), 'UR');
  assert.equal(await desktop.locator('.reveal-card .card-status').textContent(), '新卡');
  await desktop.locator('.reveal-card button').click();
  assert.ok(await desktop.getByRole('dialog').isVisible());
  await desktop.keyboard.press('Escape');
  await nav(desktop, '图鉴').click();
  await desktop.getByRole('heading', { name: '收藏图鉴' }).waitFor();
  assert.equal(await desktop.locator('.cards-grid .card-face').count(), 20);
  assert.deepEqual(await desktop.locator('.bottom-nav a').allTextContents(), ['市场', '开包', '图鉴']);
  const stocks = await desktop.locator('.cards-grid .card-face').evaluateAll(faces => {
    const swatches = new Map();
    for (const face of faces) {
      const surface = getComputedStyle(face).backgroundImage;
      if (swatches.has(face.dataset.tier) && swatches.get(face.dataset.tier) !== surface) return [];
      swatches.set(face.dataset.tier, surface);
    }
    return [...swatches.values()];
  });
  assert.equal(new Set(stocks).size, 5);
  assert.ok(stocks.every(surface => surface.includes('linear-gradient')));
  await fit(desktop);
  await screenshot(desktop, '05-desktop-album');
  const shownPortraits = new Set();
  const shownScenes = new Set();
  for (const card of cards) {
    const control = desktop.locator(`.cards-grid button[data-id="${card.id}"]`);
    const face = control.locator('.card-face');
    assert.equal(await face.getAttribute('data-team'), card.team);
    assert.equal(await face.getAttribute('data-tier'), card.rarity);
    assert.equal(await face.evaluate(el => el.style.getPropertyValue('--primary')), teams[card.team].primary);
    const custom = art.cards[card.id];
    const scene = custom && art.scenes[custom.scene];
    const portrait = face.locator('.portrait');
    const background = face.locator('.arena');
    const portraitSrc = await portrait.getAttribute('src');
    assert.equal(portraitSrc, `./${custom?.portrait ?? card.portrait}`);
    assert.deepEqual(await portrait.evaluate(img => [img.naturalWidth, img.naturalHeight]), custom?.box.slice(0, 2) ?? [24, 32]);
    shownPortraits.add(portraitSrc);
    if (custom) {
      assert.equal(await background.getAttribute('src'), `./${scene.image}`);
      assert.ok(await background.evaluate(img => img.naturalWidth > 1000));
      const [[, height, , top, , bottom], frame, sprite] = [custom.box, await background.boundingBox(), await portrait.boundingBox()];
      assert.ok(Math.abs(frame.width / frame.height - 1.9) < .07);
      assert.ok(Math.abs(sprite.height * (bottom - top) / height / frame.height - .28) < .015);
      shownScenes.add(custom.scene);
    } else {
      assert.deepEqual(await background.evaluate(img => [img.naturalWidth, img.naturalHeight]), [88, 64]);
    }
    await control.click();
    const detail = desktop.getByRole('dialog');
    assert.equal(await detail.getByRole('heading', { name: card.name, exact: true }).count(), 1);
    assert.equal(await detail.locator('.showcase-face').count(), 1);
    assert.equal(await detail.locator('.showcase-games b').textContent(), card.games + ' 局');
    assert.deepEqual(await detail.locator('.showcase-facts section li').allTextContents(), card.heroes);
    assert.deepEqual(await detail.locator('.detail-awards li').allTextContents(), card.honors);
    assert.equal(await detail.locator('a[href^="http"]').count(), 0);
    if (card.serial === 2) await screenshot(desktop, '04-desktop-detail');
    const output = await exportCard(desktop, '3∶4 单卡');
    const path = resolve(artifacts, output.suggestedFilename());
    await output.saveAs(path);
    const png = await readFile(path);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), 768);
    assert.equal(png.readUInt32BE(20), 1024);
    if (card.serial === 2 || card.serial === 17) {
      const poster = await exportCard(desktop, '9∶16 海报');
      const posterPath = resolve(artifacts, poster.suggestedFilename());
      await poster.saveAs(posterPath);
      const rendered = await readFile(posterPath);
      assert.equal(rendered.readUInt32BE(16), 1080);
      assert.equal(rendered.readUInt32BE(20), 1920);
    }
    await desktop.keyboard.press('Escape');
    await detail.waitFor({ state: 'hidden' });
  }
  assert.equal(shownPortraits.size, 20);
  assert.equal(shownScenes.size, Object.keys(art.scenes).length);
  checks.push('拖动松手回位、连续撕口、出卡接续、单方向翻面、键盘操作、20 张本地头像与战队主题、横幅场馆与 28% 人物比例、20 张 768×1024 PNG 和两张 1080×1920 海报实际下载');

  await namedButton(desktop, '冠军阵容').click();
  assert.equal(await desktop.locator('.collection-group').count(), 9);
  assert.ok(await desktop.getByText('待发行').first().isVisible());
  await namedButton(desktop, '选手生涯').click();
  assert.ok(await desktop.getByRole('heading', { name: 'Fly', exact: true }).isVisible());
  await namedButton(desktop, '成就').click();
  assert.equal(await desktop.locator('.achievements li').count(), 6);
  assert.equal(await desktop.locator('.achievements [data-unlocked]').count(), 2);
  await namedButton(desktop, '卡牌').click();
  await nav(desktop, '市场').click();
  await desktop.getByRole('heading', { name: '卡包市场' }).waitFor();
  await desktop.locator('.skip').press('Enter');
  assert.match(desktop.url(), /#market$/);
  assert.ok(await main(desktop).evaluate(content => content === document.activeElement && getComputedStyle(content).outlineStyle === 'none'));
  await desktop.keyboard.press('Tab');
  assert.ok(await desktop.evaluate(() => document.activeElement.matches('main button:focus-visible')));
  assert.equal(await desktop.locator('.market-pack').count(), 5);
  assert.equal(await desktop.locator('main [data-action="odds"]').count(), 0);
  await namedButton(desktop, '全部').click();
  assert.equal(await desktop.locator('.market-pack').count(), 19);
  assert.ok(await desktop.locator('.market-pack').filter({ hasText: '重庆狼队专属包' }).getByText('待扩充', { exact: true }).isVisible());
  await screenshot(desktop, '06-desktop-market');
  await namedButton(desktop, '特辑').click();
  const fmvp = desktop.locator('.market-pack').filter({ hasText: 'FMVP 卡包' });
  assert.equal(await fmvp.getByRole('button').count(), 1);
  const claim = fmvp.getByRole('button', { name: '领取一包' });
  await claim.click();
  await fmvp.getByText('已领 1 包', { exact: false }).waitFor();
  await claim.click();
  await fmvp.getByText('已领 2 包', { exact: false }).waitFor();
  assert.equal(await fmvp.getByRole('button', { name: '领取一包' }).count(), 0);
  await fmvp.getByRole('button', { name: '去开包' }).click();
  await namedButton(desktop, '抽卡概率').click();
  assert.deepEqual(await desktop.getByRole('dialog').locator('dd').allTextContents(), ['0%', '0%', '90%', '9%', '1%']);
  await desktop.keyboard.press('Escape');
  await namedButton(desktop, '开两包').click();
  await desktop.locator('button.card-back').waitFor();
  await namedButton(desktop, '全部翻开').click();
  await desktop.getByRole('heading', { name: '本次开包' }).waitFor();
  assert.equal(await desktop.locator('.cards-grid .card-tile').count(), 2);
  const qualified = new Set(cards.filter(card => card.tags.includes('fmvp')).map(card => card.id));
  assert.ok((await state(desktop)).ledger[1].cards.every(id => qualified.has(id)));
  await desktop.clock.setFixedTime(new Date('2026-12-08T16:00:00+08:00'));
  await nav(desktop, '市场').click();
  await fmvp.getByText('等候轮换', { exact: true }).waitFor();
  await namedButton(desktop, '上架').click();
  await desktop.locator('.base-shelf [data-action=choose]').click();
  await namedButton(desktop, '开十包').click();
  await desktop.locator('button.card-back').waitFor();
  await desktop.locator('button.card-back').click();
  await namedButton(desktop, '下一张').click();
  assert.ok(await desktop.locator('button.card-back').isVisible());
  await namedButton(desktop, '全部翻开').click();
  await desktop.getByRole('heading', { name: '十连结果' }).waitFor();
  assert.equal(await desktop.locator('.cards-grid .card-tile').count(), 10);
  const initial = await state(desktop);
  assert.equal(initial.ledger.length, 3);
  assert.equal(initial.ledger[2].cards.length, 10);
  await screenshot(desktop, '07-desktop-ten');
  await desktop.reload({ waitUntil: 'networkidle' });
  assert.deepEqual(await state(desktop), initial);
  await nav(desktop, '图鉴').click();
  await recordTab(desktop).click();
  await desktop.locator('.history-row').first().waitFor();
  assert.equal(await desktop.locator('.history-row').count(), 3);
  assert.equal(await desktop.locator('.record-chip').count(), 13);
  const allDraws = initial.ledger.flatMap(batch => batch.cards);
  assert.ok((await desktop.locator('.record-total').textContent()).includes(`${13 - new Set(allDraws).size} 张重复`));
  await desktop.goto(url + '#history');
  await desktop.locator('.history-row').first().waitFor();
  assert.equal(await nav(desktop, '图鉴').getAttribute('aria-current'), 'page');
  await namedButton(desktop, '卡牌').click();
  await desktop.locator('select[data-filter="owned"]').selectOption('owned');
  assert.equal(await desktop.locator('.cards-grid .card-tile').count(), new Set(allDraws).size);
  assert.ok((await desktop.locator('.archive-progress').textContent()).includes(`${new Set(allDraws).size} / 20`));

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
  checks.push('9 套冠军阵容、选手生涯、6 项成就、19 个市场条目、固定掉率、限领与过期、FMVP 卡池、基础十连、历史与存档迁移流程');
  checks.push('键盘跳到主要内容保留当前页面，后续控件仍显示焦点提示');

  // Two pages share an origin and contend for the Web Lock.
  await nav(desktop, '开包').click();
  const sibling = await desktop.context().newPage();
  monitor(sibling);
  await sibling.goto(url, { waitUntil: 'networkidle' });
  const one = page => namedButton(page, '开一包').click();
  await Promise.all([one(desktop), one(sibling)]);
  await Promise.all([desktop.locator('button.card-back').waitFor(), sibling.locator('button.card-back').waitFor()]);
  const combined = await state(sibling);
  assert.equal(combined.ledger.length, 5);
  assert.equal(combined.ledger.flatMap(batch => batch.cards).length, 15);
  assert.equal(new Set(combined.ledger.map(batch => batch.id)).size, 5);
  await sibling.close();
  checks.push('同源两个标签页同时开包，15 张记录与五个批次均保留');

  const claimContext = await browser.newContext();
  const claimPages = await Promise.all([claimContext.newPage(), claimContext.newPage()]);
  await Promise.all(claimPages.map(async page => {
    monitor(page);
    await page.clock.setFixedTime(new Date('2026-12-08T12:00:00+08:00'));
    await page.goto(url + '#market', { waitUntil: 'networkidle' });
  }));
  const claimOne = page => page.locator('button[data-action="claim"][data-id="fmvp"]').click({ timeout: 2500 });
  await claimOne(claimPages[0]);
  const quota = (page, remaining) => page.locator(`.market-quota[aria-label$="${remaining} / 2"]`);
  await Promise.all(claimPages.map(page => quota(page, 1).waitFor()));
  await Promise.all(claimPages.map(page => claimOne(page).catch(async error => {
    if (!await quota(page, 0).isVisible()) throw error;
  })));
  await Promise.all(claimPages.map(page => quota(page, 0).waitFor()));
  assert.deepEqual((await state(claimPages[0])).market.claims, ['fmvp', 'fmvp']);
  await claimContext.close();
  checks.push('两个标签页争抢最后一个主题配额，最多记录两次领取');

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
  async function touchSwipe(fraction, deltas, onDrag) {
    const phonePack = await phone.locator('button.packet').boundingBox();
    const point = { x: Math.round(phonePack.x + phonePack.width / 2), y: Math.round(phonePack.y + phonePack.height * fraction) };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    for (const dx of deltas) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + dx, y: point.y }] });
    if (onDrag) await onDrag();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await touchSwipe(.52, [16, 35, 56, 84], async () => {
    assert.ok(await phone.locator('.is-rotating .packet').count());
    assert.notEqual(await phone.locator('.packet').evaluate(el => Number(new DOMMatrixReadOnly(getComputedStyle(el).transform).m11.toFixed(2))), 1);
  });
  const phoneRotate = namedButton(phone, '旋转卡包');
  assert.equal(await phoneRotate.getAttribute('aria-pressed'), 'true');
  assert.equal(await state(phone), null);
  await phone.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.is-idle .packet')).transform).m11 < -.95);
  await touchSwipe(.52, [-16, -35, -56, -84]);
  assert.equal(await phoneRotate.getAttribute('aria-pressed'), 'false');
  assert.equal(await state(phone), null);
  await phone.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.is-idle .packet')).transform).m11 > .98);
  await touchSwipe(.11, [15, 35, 55, 72]);
  const phoneDeck = await measureOpeningHandoff(phone.locator('.emerging-deck'));
  await phone.locator('button.card-back').waitFor();
  assertSameCard(phoneDeck, await phone.locator('button.card-back').boundingBox());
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
  assert.equal(await phone.locator('.bottom-nav').isVisible(), false);
  await touchTap(phone.locator('[data-action=capture]').first());
  assert.equal(await phone.locator('.showcase-tools').isVisible(), false);
  assert.ok(await phone.locator('.showcase-brand').isVisible());
  await screenshot(phone, '14-mobile-clean-card');
  await touchTap(phone.locator('.capture-exit'));
  await touchTap(phone.locator('.showcase [data-action=close]'));
  await phone.getByRole('dialog').waitFor({ state: 'hidden' });
  await touchTap(nav(phone, '市场'));
  await phone.getByRole('heading', { name: '卡包市场' }).waitFor();
  await screenshot(phone, '11-mobile-market');
  await phone.setViewportSize({ width: 430, height: 932 });
  assert.equal((await phone.goto(url + '?visual=1#card/fly-kpl2023s1-10001')).status(), 200);
  const fullCard = phone.locator('.showcase-face');
  await fullCard.waitFor();
  const foilPos = () => fullCard.evaluate(el => getComputedStyle(el, '::after').backgroundPosition);
  const originalFoil = await foilPos();
  const box = await fullCard.boundingBox();
  const point = { x: Math.round(box.x + box.width * .25), y: Math.round(box.y + box.height * .4) };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + 35, y: point.y - 2 }] });
  assert.notEqual(await fullCard.evaluate(el => el.style.getPropertyValue('--card-y')), '');
  assert.notEqual(await foilPos(), originalFoil);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await phone.locator('.showcase-tools [data-action=capture]').press('Enter');
  await phone.locator('.capture-mode').waitFor();
  assert.equal(await fullCard.evaluate(el => getComputedStyle(el).transform), 'none');
  await phone.keyboard.press('Escape');
  assert.ok(await phone.locator('.showcase-tools').isVisible());
  await phone.locator('.showcase [data-action=close]').tap();
  assert.match(phone.url(), /#album$/);
  checks.push('390/430px 触屏拖包身观察正反面不抽卡，划封口才拆包；支持卡牌深链接、触屏偏光、纯净截图与恢复控件');
  await phone.emulateMedia({ reducedMotion: 'reduce' });
  await nav(phone, '开包').tap();
  // A direct navigation clears the prior reveal for a fresh reduced-motion draw.
  await phone.reload({ waitUntil: 'networkidle' });
  await namedButton(phone, '开一包').tap();
  await phone.locator('button.card-back').tap();
  const tappedFace = phone.locator('.reveal-card > .card-tile');
  await tappedFace.waitFor();
  assert.equal(await phone.getByRole('dialog').count(), 0);
  await tappedFace.tap();
  await phone.getByRole('dialog').waitFor();
  checks.push('减少动画模式下，第一次触屏点按只翻面，第二次点按才进入卡牌展示');

  // Priming a pack must consume neither randomness nor stock until the player tears it.
  const repeatPage = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  monitor(repeatPage);
  await repeatPage.goto(url, { waitUntil: 'networkidle' });
  const floating = repeatPage.locator('.is-idle .stage-pack');
  await floating.waitFor();
  assert.ok(await floating.evaluate(el => el.getAnimations().some(animation => animation.animationName === 'packet-float')));
  assert.equal(await repeatPage.locator('.pack-sparkles i').count(), 4);
  assert.equal(await repeatPage.locator('.bottom-nav').evaluate(el => getComputedStyle(el).position), 'fixed');
  assert.equal(await repeatPage.locator('.site-footer a[href*="licenses"]').count(), 0);
  const rotate = namedButton(repeatPage, '旋转卡包');
  await rotate.click();
  assert.equal(await rotate.getAttribute('aria-pressed'), 'true');
  await repeatPage.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.is-idle .packet')).transform).m11 < -.9);
  await rotate.click();
  assert.equal(await rotate.getAttribute('aria-pressed'), 'false');
  await namedButton(repeatPage, '开一包').click();
  await repeatPage.locator('button.card-back').waitFor();
  await repeatPage.locator('button.card-back').click();
  await repeatPage.locator('.reveal-card > button.card-tile').waitFor();
  const afterFirst = await state(repeatPage);
  const rngCalls = await repeatPage.evaluateHandle(() => {
    const log = { count: 0 };
    const random = Math.random;
    Math.random = () => { log.count++; return random(); };
    return log;
  });
  await namedButton(repeatPage, '再开一包').click();
  await repeatPage.locator('.is-idle.is-fresh button.packet').waitFor();
  await repeatPage.waitForTimeout(1050);
  assert.deepEqual(await state(repeatPage), afterFirst);
  assert.equal(await rngCalls.evaluate(log => log.count), 0);
  assert.equal(await repeatPage.locator('.is-tearing, .reveal-card').count(), 0);
  await repeatPage.locator('button.packet').press('Enter');
  await repeatPage.locator('.is-tearing .packet-seal').waitFor();
  await repeatPage.locator('button.card-back').waitFor();
  assert.equal((await state(repeatPage)).ledger.length, 2);
  await repeatPage.locator('button.card-back').click();
  await namedButton(repeatPage, '再开一包').click();
  await namedButton(repeatPage, '开十包').click();
  await repeatPage.locator('button.card-back').waitFor();
  await repeatPage.locator('button.card-back').click();
  const firstCard = repeatPage.locator('.reveal-card > button.card-tile');
  await firstCard.waitFor();
  const firstId = await firstCard.getAttribute('data-id');
  const beforeDetails = await state(repeatPage);
  await firstCard.click();
  await repeatPage.locator('.showcase [data-action=close]').click();
  await firstCard.waitFor();
  assert.equal(await firstCard.getAttribute('data-id'), firstId);
  assert.equal(await repeatPage.locator('.pack-progress').textContent(), '1 / 10');
  assert.deepEqual(await state(repeatPage), beforeDetails);
  await namedButton(repeatPage, '下一张').click();
  await repeatPage.locator('button.card-back').waitFor();
  await namedButton(repeatPage, '全部翻开').click();
  const results = await repeatPage.locator('.result-spread .card-tile').evaluateAll(nodes => nodes.map(node => node.dataset.id));
  await repeatPage.locator('.result-spread .card-tile').first().click();
  await repeatPage.goBack();
  await repeatPage.locator('.showcase').waitFor({ state: 'hidden' });
  assert.deepEqual(await repeatPage.locator('.result-spread .card-tile').evaluateAll(nodes => nodes.map(node => node.dataset.id)), results);
  const afterTen = await state(repeatPage);
  await namedButton(repeatPage, '再开十包').click();
  await repeatPage.locator('.is-idle .packet-amount').waitFor();
  assert.deepEqual(await state(repeatPage), afterTen);
  await repeatPage.locator('button.packet').press('Enter');
  await repeatPage.locator('.is-tearing .emerging-deck.stacked').waitFor();
  await repeatPage.locator('button.card-back').waitFor();
  assert.deepEqual((await state(repeatPage)).ledger.map(batch => batch.cards.length), [1, 1, 10, 10]);
  assert.equal(await repeatPage.getByText('返回卡包', { exact: true }).count(), 0);
  await repeatPage.close();
  checks.push('再次准备一包和十包均回到悬浮，等待期间不生成抽卡结果、不消耗随机数或记账，手动撕封后才抽卡');

  const adaptive = await browser.newPage({ reducedMotion: 'reduce' });
  monitor(adaptive);
  await adaptive.goto(url, { waitUntil: 'networkidle' });
  assert.equal(await adaptive.locator('html').getAttribute('data-motion'), 'reduced');
  for (const [width, height] of [[320, 667], [390, 844], [430, 932], [768, 900], [1440, 930]]) {
    await adaptive.setViewportSize({ width, height });
    for (const [tab, heading] of [['开包', '赛场卡册'], ['图鉴', '收藏图鉴'], ['市场', '卡包市场']]) {
      await nav(adaptive, tab).click();
      await main(adaptive).getByRole('heading', { name: heading }).first().waitFor();
      await fit(adaptive);
      if (tab === '开包') {
        assert.ok(await adaptive.locator('.opening-panel').evaluate(panel => panel.getBoundingClientRect().bottom < document.querySelector('.bottom-nav').getBoundingClientRect().top));
      } else if (tab === '图鉴') {
        const testCard = adaptive.locator('.cards-grid [data-id="qiancheng-kpl2021s1-10017"]');
        assert.equal(await testCard.evaluate(el => {
          const card = el.querySelector('.card-face');
          const fields = [card.querySelector('.player'), card.querySelector('.card-team b'), card.querySelector('.card-season')];
          const content = ['QianchengSeasonSpecial', '广州TTG电子竞技俱乐部', '2024年王者荣耀职业联赛年度总决赛'];
          const restore = fields.map(field => field.textContent);
          fields.forEach((field, i) => { field.textContent = content[i]; });
          const box = card.getBoundingClientRect();
          const fits = fields.every(field => field.scrollWidth - field.clientWidth <= 1 && field.getBoundingClientRect().bottom < box.bottom);
          fields.forEach((field, i) => { field.textContent = restore[i]; });
          return fits;
        }), true, `long card text fits at ${width}px`);
        await testCard.click();
        const detail = adaptive.getByRole('dialog');
        await detail.getByRole('heading', { name: '钎城', exact: true }).waitFor();
        assert.ok(await detail.locator('.showcase-face').evaluate(card => {
          const tags = card.querySelector('.showcase-facts section ul');
          tags.firstElementChild.textContent = '赛季使用英雄长标签：不知火舞与上官婉儿';
          const box = card.getBoundingClientRect();
          return [...tags.children].every(tag => tag.scrollWidth <= tag.clientWidth && tag.getBoundingClientRect().bottom < box.bottom);
        }), `long showcase tags fit at ${width}px`);
        await detail.evaluate(layout => { layout.scrollTop = layout.scrollHeight; });
        const close = detail.locator('[data-action=close]');
        assert.ok(await close.evaluate(button => document.elementFromPoint(button.getBoundingClientRect().x + 20, button.getBoundingClientRect().y + 20) === button));
        await close.click();
        await detail.waitFor({ state: 'hidden' });
      }
    }
  }
  await nav(adaptive, '图鉴').click();
  await adaptive.setViewportSize({ width: 390, height: 844 });
  await adaptive.locator('[data-filter="rarity"]').selectOption('R');
  const filtered = adaptive.locator('.cards-grid .card-tile').last();
  await filtered.scrollIntoViewIfNeeded();
  const scroll = await adaptive.evaluate(() => scrollY);
  await filtered.click();
  await adaptive.locator('.showcase [data-action=close]').click();
  await adaptive.locator('.showcase').waitFor({ state: 'hidden' });
  assert.equal(await adaptive.locator('[data-filter="rarity"]').inputValue(), 'R');
  assert.ok(Math.abs((await adaptive.evaluate(() => scrollY)) - scroll) < 3);
  checks.push('翻牌进度、十连结果、存档、图鉴筛选和滚动位置在全屏卡牌展示返回后保留');
  await nav(adaptive, '开包').click();
  await namedButton(adaptive, '开一包').click();
  await adaptive.locator('button.card-back').waitFor();
  assert.equal(await adaptive.locator('.stage').evaluate(stage => stage.getAnimations({ subtree: true }).length), 0);
  await namedButton(adaptive, '设置与存档').click();
  await adaptive.getByText('关于游戏', { exact: true }).click();
  assert.ok(await adaptive.getByText('KPL 非官方粉丝游戏', { exact: true }).isVisible());
  assert.equal(await adaptive.locator('.site-footer').count(), 0);
  await adaptive.getByLabel('开包动画').selectOption('full');
  await adaptive.waitForFunction(() => document.documentElement.dataset.motion === 'full');
  await adaptive.keyboard.press('Escape');
  await adaptive.locator('button.card-back').click();
  await namedButton(adaptive, '再开一包').click();
  await namedButton(adaptive, '开一包').click();
  await adaptive.locator('.is-tearing').waitFor();
  assert.ok(await adaptive.locator('.emerging-deck').evaluate(deck => deck.getAnimations().length > 0));
  await adaptive.locator('button.card-back').waitFor();
  assert.equal((await state(adaptive)).settings.motion, 'full');
  checks.push('320/390/430/768/1440px 主页面无横向溢出，底部导航不挡开包操作，长文字和滚动详情可关闭，系统减少动画和手动完整动画均生效');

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
