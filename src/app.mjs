import { summarizeDraw } from './batch.mjs';
import { artFor } from './art.mjs';
import { createCatalog, draw, emptySave, levelFor, makeRepository, parseSave, probabilities, STORE, tally } from './engine.mjs';
import { cardTile, detailMarkup, esc, heading, packArt, packTheme, themeFor } from './render.mjs';
import { downloadBlob, makeShare } from './share.mjs';
import { playCue } from './sound.mjs';

const main = document.querySelector('main');
const dialog = document.querySelector('dialog');
const announcer = document.querySelector('#announce');
const toast = document.querySelector('#toast');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const paths = ['open', 'album', 'market', 'history'];
const getPage = () => paths.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'open';
const json = async file => {
  const response = await fetch(new URL('../data/' + file + '.json', import.meta.url));
  if (!response.ok) throw new Error('卡册资料读取失败');
  return response.json();
};
const percent = value => new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 2 }).format(value);
const shortDate = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const dateWithYear = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const clampProgress = value => Math.max(0, Math.min(1, value));

function tearPose(progress) {
  const tip = progress * 100;
  const fold = Math.max(0, tip - 5);
  return {
    angle: `${-7 * (1 - clampProgress(progress * 2))}deg`,
    lift: `translate(${progress * 5}px, ${-progress * 8}px) rotate(${progress * 5}deg)`,
    seal: `polygon(var(--seal-edge), 100% 100%, ${tip}% 100%, ${fold}% ${100 - 24 * progress}%, ${fold * .45}% ${100 - 38 * progress}%, 0 ${100 - 50 * progress}%)`,
    mouth: `polygon(0 12%, ${tip}% 12%, ${fold}% 32%, ${fold * .7}% 78%, 0 92%)`,
  };
}

const catalog = await Promise.all(['cards', 'teams', 'packs', 'rarities', 'art'].map(json))
  .then(([cards, teams, packs, rarities, art]) => ({ ...createCatalog(cards, teams, packs, rarities), art }))
  .catch(error => {
    main.innerHTML = `<p role="alert">卡册加载失败。<a href="./">重新加载</a></p>`;
    console.error(error);
    return null;
  });

if (catalog) start(catalog);

function start(catalog) {
  const repository = makeRepository(catalog);
  let save = emptySave();
  let storageProblem = false;
  try { save = repository.read(); } catch { storageProblem = true; }
  let stats = tally(save, catalog);
  let page = getPage();
  let phase = 'idle';
  let busy = false;
  let externalChange = false;
  let receipt = null;
  let index = 0;
  let toastTimer;
  let detailReturn = null;
  let historyLimit = 12;
  let marketSection = '全部';
  let album = { owned: 'all', rarity: 'all', team: 'all' };
  let drag = null;
  let tearFrame = 0;
  let tearProgress = 0;
  let suppressPacketClick = false;
  let touchFlip = null;
  const selected = () => catalog.packs.get(save.pack);
  const openingPack = () => receipt ? catalog.packs.get(receipt.batch.pack) : selected();
  const level = () => levelFor(stats.xp, catalog.rules);
  const reduced = () => save.settings.motion === 'reduced' || (save.settings.motion === 'system' && systemMotion.matches);
  const sound = key => playCue(key, save.settings.sound);

  function reload(next) {
    save = next;
    stats = tally(save, catalog);
  }

  function synchronize() {
    externalChange = false;
    try { reload(repository.read()); storageProblem = false; }
    catch { storageProblem = true; }
  }

  function say(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    announcer.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3600);
  }

  function focus(selector) {
    main.querySelector(selector)?.focus({ preventScroll: true });
  }

  function go(route) {
    if (route === page) render();
    else location.hash = route;
  }

  function lvBadge() {
    const progress = stats.xp % catalog.rules.xpPerLevel;
    return `<div class="level-meter">
      <div><div class="level-label"><b>Lv. ${level()}</b><span>${progress} / ${catalog.rules.xpPerLevel} XP</span></div>
      <progress aria-label="本级经验" max="${catalog.rules.xpPerLevel}" value="${progress}"></progress></div>
    </div>`;
  }

  function heroTitle() {
    return `<div class="hero-head"><div><h1>赛场卡册</h1><p>首刊 · KPL 选手赛季卡</p></div>${lvBadge()}</div>`;
  }

  function home() {
    const pack = openingPack();
    const theme = packTheme(catalog, pack);
    const common = `style="--stage:${esc(theme.theme)};--stage-ink:${esc(theme.color)}"`;
    if (phase === 'summary') return resultsPage(pack, common);
    const back = '<span aria-hidden="true">✦</span><b>赛场卡册</b><small>KPL SEASON SERIES</small>';
    if (phase === 'tearing' || phase === 'idle') {
      const tearing = phase === 'tearing';
      const openingRare = tearing && receipt.results.some(({ card }) => ['SSR', 'UR'].includes(card.rarity));
      return `${heroTitle()}
        <section class="opening-layout" aria-label="${esc(pack.name)}">
          <div class="stage ${tearing ? 'is-tearing' : ''} ${openingRare ? 'opening-rare' : ''}" ${common}>
            ${tearing ? `<div class="emerging-deck${receipt.results.length > 1 ? ' stacked' : ''}" aria-hidden="true"><div class="emerging-card card-back">${back}</div></div>` : ''}
            <div class="stage-pack">${packArt(catalog, pack, { interactive: !tearing && !storageProblem })}
              ${tearing ? '<span class="rip-trace" aria-hidden="true"></span><span class="foil-flecks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' : ''}
            </div>
            <p class="stage-hint">${tearing ? '正在开包' : '向右划开封口'}</p>
          </div>
          <div class="opening-panel ${tearing ? 'during-tear' : ''}">
            <div class="opening-actions">
              ${storageProblem ? '<p role="alert" class="error">原存档无法读取。可从设置导入备份。</p>' : ''}
              <button type="button" class="primary" data-action="tear" ${tearing || storageProblem ? 'disabled' : ''}>开一包</button>
              <button type="button" class="secondary" data-action="ten" ${tearing || storageProblem ? 'disabled' : ''}>开十包</button>
            </div>
            <div class="pack-links"><a href="#market">更换卡包</a><button type="button" class="text-button" data-action="odds">抽卡概率</button></div>
          </div>
        </section>`;
    }
    const result = receipt.results[index];
    const revealed = phase === 'revealed' || phase === 'revealing';
    const frozen = phase === 'revealing' ? ' disabled' : '';
    const multiple = receipt.results.length > 1;
    const rare = ['SSR', 'UR'].includes(result.card.rarity) && revealed;
    const status = result.copies === 1 ? '新卡' : `已收录 ×${result.copies}`;
    const front = cardTile(result.card, catalog, status);
    const card = phase === 'revealing'
      ? `<div class="turn-back card-back" inert>${back}</div><div class="turn-front" inert>${front}</div>`
      : revealed ? front : `<button class="card-back" type="button" data-action="flip" aria-label="翻开第 ${index + 1} 张卡">${back}</button>`;
    return `${heroTitle()}
      <section class="opening-layout">
        <div class="stage reveal-stage ${phase === 'revealing' ? 'is-revealing' : ''} ${rare ? 'rare-reveal' : ''}" ${common}>
          <div class="reveal-card">${card}</div>
          ${revealed ? '' : '<p class="stage-hint">点击卡片翻面</p>'}
        </div>
        <div class="opening-panel">
          ${multiple ? `<p class="pack-progress">${index + 1} / ${receipt.results.length}</p>` : ''}
          <div class="opening-actions">
            ${!revealed ? '<button type="button" class="primary" data-action="flip">翻开卡片 <span aria-hidden="true">↗</span></button>' :
              multiple ? `<button type="button" class="primary" data-action="next"${frozen}>${index + 1 < receipt.results.length ? '下一张' : '查看本次结果'} <span aria-hidden="true">→</span></button>` :
                `<button type="button" class="primary" data-action="tear"${frozen}>再开一包 <span aria-hidden="true">↗</span></button><a class="secondary button-link" href="#album">查看图鉴</a>`}
            ${multiple ? `<button type="button" class="secondary" data-action="skip"${frozen}>全部翻开</button>` : ''}
          </div>
          <button type="button" class="text-button" data-action="reset"${frozen}>返回卡包</button>
        </div>
      </section>`;
  }

  function resultsPage(pack, common) {
    const { order, counts } = summarizeDraw(receipt.results.map(result => result.card), catalog.rules.tiers);
    const newCount = receipt.results.filter(result => result.copies === 1).length;
    return `${heading('十连结果', `<span>${esc(pack.name)} · ${newCount} 张新卡</span>`)}
      <div class="result-controls" ${common}>
        <p>${counts.flatMap((count, i) => count ? [`<span>${catalog.rules.tiers[i]} ×${count}</span>`] : []).join('')}</p>
        <div><button type="button" class="secondary" data-action="reset">返回卡包</button>
        <button type="button" class="primary" data-action="ten">再开十包</button></div>
      </div>
      <div class="cards-grid result-spread">${order.map(({ card, index }) => cardTile(card, catalog, receipt.results[index].copies === 1 ? '新卡' : '重复')).join('')}</div>`;
  }

  function chooseOption(value, current, label) {
    return `<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(label)}</option>`;
  }

  function albumPage() {
    const output = [...catalog.cards.values()].filter(card => (album.rarity === 'all' || card.rarity === album.rarity)
      && (album.team === 'all' || card.team === album.team) && (album.owned === 'all' || stats.counts.has(card.id)));
    const toolbar = `<div class="filters" aria-label="图鉴筛选">
      <label>收录<select data-filter="owned">${chooseOption('all', album.owned, '全部')}${chooseOption('owned', album.owned, '已收录')}</select></label>
      <label>稀有度<select data-filter="rarity">${chooseOption('all', album.rarity, '全部')}${catalog.rules.tiers.map(tier => chooseOption(tier, album.rarity, tier)).join('')}</select></label>
      <label>战队<select data-filter="team">${chooseOption('all', album.team, '全部')}${Object.entries(catalog.teams).map(([id, team]) => chooseOption(id, album.team, team.name)).join('')}</select></label>
    </div>`;
    return `${heading('收藏图鉴', `<span>${stats.counts.size} / ${catalog.cards.size} 已收录 · ${stats.duplicates} 张重复</span>`)}
      ${toolbar}<div class="cards-grid">${output.map(card => cardTile(card, catalog, stats.counts.has(card.id) ? '×' + stats.counts.get(card.id) : '未收录')).join('')}</div>
      ${output.length ? '' : '<p class="empty">这个筛选下还没有卡片。<a href="#open">去开包</a></p>'}`;
  }

  function marketPage() {
    const all = [...catalog.packs.values()];
    const sections = ['基础', '特辑', '战队', '分路'];
    const shelves = marketSection === '全部' ? ['常用卡包', '战队', '分路'] : [marketSection];
    return `${heading('卡包市场', '<span>所有卡包免费</span>')}
      <div class="filters market-filters" aria-label="卡包分类">${['全部', ...sections].map(section =>
        `<button type="button" class="secondary" data-action="market-filter" data-id="${section}" aria-pressed="${section === marketSection}">${section}</button>`).join('')}</div>
      ${shelves.map(section => `<section class="shelf">
        <h2>${section}</h2><div class="packs-grid">${all.filter(pack => section === '常用卡包' ? ['基础', '特辑'].includes(pack.section) : pack.section === section).map(pack => `
          <article class="market-pack">
            <div class="mini-stage" style="--mini:${esc(packTheme(catalog, pack).theme)}">${packArt(catalog, pack, { mini: true })}</div>
            <div class="market-caption"><h3>${esc(pack.name)}</h3><p>${pack.eligible.length} 款赛季卡</p></div>
            <button type="button" class="secondary" data-action="choose" data-id="${esc(pack.id)}" ${storageProblem ? 'disabled' : ''}>${save.pack === pack.id ? '继续开包' : '选用卡包'} <span aria-hidden="true">↗</span></button>
          </article>`).join('')}</div></section>`).join('')}`;
  }

  function historyPage() {
    const rows = save.ledger.slice(-historyLimit).reverse();
    const batches = rows.map(batch => `<li class="history-row">
      <div><b>${esc(catalog.packs.get(batch.pack).name)}</b><time datetime="${new Date(batch.at).toISOString()}">${shortDate.format(batch.at)}</time></div>
      <div class="history-cards">${batch.cards.map(id => {
        const card = catalog.cards.get(id);
        return `<button type="button" class="record-chip" data-action="detail" data-id="${esc(id)}"><b>${esc(card.name)}</b><span>${card.rarity}</span></button>`;
      }).join('')}</div>
    </li>`).join('');
    return `${heading('抽卡记录', `<span>共 ${stats.total} 张 · ${save.ledger.length} 次开包</span>`)}
      ${rows.length ? `<ol class="history-list">${batches}</ol>` : '<p class="empty">还没有抽卡记录。<a href="#open">开第一包</a></p>'}
      ${save.ledger.length > historyLimit ? '<button type="button" class="secondary" data-action="more">加载更早记录</button>' : ''}`;
  }

  function render() {
    cancelAnimationFrame(tearFrame);
    tearFrame = 0;
    tearProgress = 0;
    drag = null;
    touchFlip = null;
    document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full';
    for (const link of document.querySelectorAll('[data-route]')) {
      if (link.dataset.route === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    main.innerHTML = { open: home, album: albumPage, market: marketPage, history: historyPage }[page]();
  }

  function present(markup, opener) {
    detailReturn = opener;
    dialog.innerHTML = `<button class="close" type="button" data-action="close" aria-label="关闭" autofocus>×</button>${markup}`;
    dialog.showModal();
  }

  function overlays(action, opener) {
    if (action === 'detail') {
      const card = catalog.cards.get(opener.dataset.id);
      present(detailMarkup(card, catalog, stats.counts.get(card.id)), opener);
    } else if (action === 'odds') {
      const pack = selected();
      const odds = probabilities(catalog, pack, level());
      present(`<div class="dialog-content"><h2 id="dialog-title">抽卡概率</h2><p>${esc(pack.name)} · Lv. ${level()}</p>
        <dl class="odds-list">${catalog.rules.tiers.map((tier, i) => `<div><dt>${tier}</dt><dd>${percent(odds[i])}</dd></div>`).join('')}</dl>
        ${pack.weights ? '' : '<p class="feedback">等级越高，高稀有度卡牌的概率越高。</p>'}</div>`, opener);
    } else {
      const last = save.ledger.at(-1);
      present(`<div class="dialog-content"><h2 id="dialog-title">设置与存档</h2>
        <label class="check-row"><input type="checkbox" data-setting="sound" ${save.settings.sound ? 'checked' : ''}> 交互音效</label>
        <label class="motion-row">开包动画<select data-setting="motion">
          ${chooseOption('system', save.settings.motion, systemMotion.matches ? '跟随系统（简化）' : '跟随系统（完整）')}
          ${chooseOption('full', save.settings.motion, '完整动画')}
          ${chooseOption('reduced', save.settings.motion, '减少动画')}
        </select></label>
        <h3>本地存档</h3>
        <p class="feedback">${last ? `最近开包 ${esc(dateWithYear.format(last.at))}` : '进度保存在当前浏览器。'}</p>
        <div class="dialog-actions"><button type="button" class="secondary" data-action="export" ${storageProblem ? 'disabled' : ''}>导出存档</button>
        <button type="button" class="secondary" data-action="file">选择存档</button></div>
        <input id="import-file" type="file" accept=".json,application/json" aria-label="选择存档文件" hidden>
        <p id="import-feedback" class="feedback" role="status"></p>
        <button type="button" id="replace" class="primary" hidden>覆盖当前存档</button>
      </div>`, opener);
    }
  }

  async function waitAnimation(selector) {
    if (reduced()) return;
    const element = main.querySelector(selector);
    const animations = element?.getAnimations?.() ?? [];
    await Promise.allSettled(animations.map(animation => animation.finished));
  }

  function paintTear(packet, progress) {
    tearProgress = progress;
    const wrapper = packet.closest('.stage-pack');
    const seal = packet.querySelector('.packet-seal');
    const mouth = packet.querySelector('.packet-mouth');
    if (progress === 0) {
      seal.style.removeProperty('clip-path');
      seal.style.removeProperty('transform');
      mouth.style.removeProperty('clip-path');
      wrapper.style.removeProperty('transform');
      packet.classList.remove('under-tension');
      return;
    }
    const pose = tearPose(progress);
    packet.classList.add('under-tension');
    wrapper.style.transform = `rotate(${pose.angle})`;
    seal.style.clipPath = pose.seal;
    seal.style.transform = pose.lift;
    mouth.style.clipPath = pose.mouth;
  }

  function relaxTear(packet) {
    cancelAnimationFrame(tearFrame);
    const from = tearProgress;
    if (reduced() || from === 0) { paintTear(packet, 0); return; }
    const start = performance.now();
    const settle = now => {
      const progress = from * (1 - clampProgress((now - start) / 180)) ** 3;
      paintTear(packet, progress);
      tearFrame = progress > 0 ? requestAnimationFrame(settle) : 0;
    };
    tearFrame = requestAnimationFrame(settle);
  }

  function startOpening(from) {
    const stage = main.querySelector('.is-tearing');
    if (!stage || reduced()) return;
    const first = tearPose(from);
    const last = tearPose(1);
    stage.style.setProperty('--tear-from', from);
    stage.style.setProperty('--tear-angle', first.angle);
    stage.style.setProperty('--seal-pose', first.lift);
    stage.style.setProperty('--seal-start', first.seal);
    stage.style.setProperty('--seal-end', last.seal);
    stage.style.setProperty('--mouth-start', first.mouth);
    stage.style.setProperty('--mouth-end', last.mouth);
  }

  function prepareCard(card) {
    const art = artFor(catalog, card);
    for (const path of [art.image, art.portrait, themeFor(catalog, card).badge]) {
      const image = new Image();
      image.src = new URL('../' + path, import.meta.url).href;
      void image.decode().catch(() => {});
    }
  }

  async function open(count) {
    if (busy || storageProblem || !['idle', 'revealed', 'summary'].includes(phase)) return;
    const from = tearProgress;
    cancelAnimationFrame(tearFrame);
    busy = true;
    const packId = openingPack().id;
    const beforeLevel = level();
    sound('tear');
    try {
      let completed;
      const next = await repository.update(fresh => {
        completed = draw(fresh, catalog, { packId, count });
        return completed.save;
      });
      reload(next);
      receipt = completed;
      index = 0;
      prepareCard(receipt.results[0].card);
      phase = 'tearing';
      render();
      startOpening(from);
      await waitAnimation('.is-tearing .emerging-deck');
      phase = 'sealed-card';
      if (externalChange) synchronize();
      render();
      focus('.card-back');
      announcer.textContent = `已开启 ${count} 包。${level() > beforeLevel ? '升至 ' + level() + ' 级。' : ''}`;
    } catch (error) {
      const packet = main.querySelector('button.packet.under-tension');
      if (packet) relaxTear(packet);
      say(error.message || '写入存档失败，请重试');
    } finally { busy = false; }
  }

  async function flip() {
    if (busy || phase !== 'sealed-card') return;
    busy = true;
    const { card, copies } = receipt.results[index];
    if (receipt.results[index + 1]) prepareCard(receipt.results[index + 1].card);
    sound(['SSR', 'UR'].includes(card.rarity) ? 'rare' : 'flip');
    phase = 'revealing';
    render();
    await waitAnimation('.is-revealing .reveal-card');
    phase = 'revealed';
    busy = false;
    if (externalChange) synchronize();
    render();
    focus('.reveal-card .card-tile');
    announcer.textContent = `${card.name}，${card.rarity}，${copies === 1 ? '新卡' : '已收录 ' + copies + ' 张'}`;
  }

  async function choosePack(id) {
    if (busy || storageProblem) return;
    busy = true;
    try {
      reload(await repository.update(fresh => ({ ...fresh, pack: id })));
      reset();
      go('open');
    } catch (error) {
      say(error.message || '无法选用卡包');
    } finally { busy = false; }
  }

  function reset() { receipt = null; phase = 'idle'; index = 0; }

  function act(action, control) {
    if (['settings', 'odds', 'detail'].includes(action)) { if (!busy) overlays(action, control); return; }
    switch (action) {
      case 'close': dialog.close(); break;
      case 'tear': void open(1); break;
      case 'ten': void open(10); break;
      case 'flip': void flip(); break;
      case 'next':
        if (busy) break;
        sound('next');
        if (index + 1 === receipt.results.length) { phase = 'summary'; render(); focus('.result-controls button'); }
        else { index++; phase = 'sealed-card'; render(); focus('.card-back'); }
        break;
      case 'skip': if (!busy) { sound('flip'); phase = 'summary'; render(); focus('.result-controls button'); } break;
      case 'reset': if (!busy) { reset(); render(); focus('.packet'); } break;
      case 'choose': void choosePack(control.dataset.id); break;
      case 'market-filter': marketSection = control.dataset.id; render(); focus('[aria-pressed="true"]'); break;
      case 'more': historyLimit += 12; render(); focus('.history-row:nth-child(' + (historyLimit - 11) + ') button'); break;
      case 'export':
        downloadBlob(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }), 'kpl-cards-save.json');
        break;
      case 'file': dialog.querySelector('#import-file').click(); break;
      case 'share': {
        const card = catalog.cards.get(control.dataset.id);
        const status = dialog.querySelector('#share-status');
        control.disabled = true;
        makeShare(card, catalog).then(blob => {
          downloadBlob(blob, `kpl-card-${String(card.serial).padStart(3, '0')}.png`);
          status.textContent = '分享图已生成';
        }).catch(() => { status.textContent = '分享图生成失败，请重试'; }).finally(() => { control.disabled = false; });
        break;
      }
    }
  }

  document.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (control?.matches('.packet') && event.detail && suppressPacketClick) {
      suppressPacketClick = false;
      return;
    }
    if (control) act(control.dataset.action, control);
  });
  document.addEventListener('change', async event => {
    const changed = event.target;
    const filter = changed.dataset.filter;
    const setting = changed.dataset.setting;
    if (filter) {
      album[filter] = changed.value;
      render();
      focus(`[data-filter="${filter}"]`);
    }
    if (setting) {
      const value = setting === 'sound' ? changed.checked : changed.value;
      try {
        reload(await repository.update(fresh => ({ ...fresh, settings: { ...fresh.settings, [setting]: value } })));
        render();
      } catch {
        if (setting === 'sound') changed.checked = save.settings.sound;
        else changed.value = save.settings.motion;
        dialog.querySelector('#import-feedback').textContent = '无法保存设置';
      }
    }
    if (changed.id === 'import-file') {
      const feedback = dialog.querySelector('#import-feedback');
      const replace = dialog.querySelector('#replace');
      replace.hidden = true;
      replace.onclick = null;
      const file = changed.files[0];
      if (!file) return;
      try {
        if (file.size > 4_000_000) throw new Error('存档文件过大');
        const imported = parseSave(await file.text(), catalog);
        feedback.textContent = `导入将覆盖当前进度。该存档有 ${tally(imported, catalog).total} 张卡。`;
        replace.hidden = false;
        replace.onclick = async () => {
          replace.disabled = true;
          try {
            reload(await repository.update(() => imported, { replacing: true }));
            storageProblem = false;
            reset();
            dialog.close();
            render();
            say('存档已导入');
          } catch (error) { feedback.textContent = error.message; }
          finally { replace.disabled = false; }
        };
      } catch (error) { feedback.textContent = '无法读取此存档。' + (error instanceof SyntaxError ? '请选择有效的 JSON 文件。' : error.message); }
      finally { changed.value = ''; }
    }
  });
  main.addEventListener('pointerdown', event => {
    const back = event.target.closest('button.card-back');
    if (back && event.pointerType === 'touch' && event.isPrimary) {
      touchFlip = { id: event.pointerId, x: event.clientX, y: event.clientY, button: back };
      return;
    }
    const packet = event.target.closest('button.packet');
    if (!packet || event.button !== 0 || !event.isPrimary || busy || drag) return;
    suppressPacketClick = false;
    cancelAnimationFrame(tearFrame);
    tearFrame = 0;
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, base: tearProgress, travel: packet.offsetWidth * .60, packet };
    packet.setPointerCapture(event.pointerId);
  });
  main.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dy) > 24 && Math.abs(dy) > dx) {
      relaxTear(drag.packet);
      suppressPacketClick = true;
      drag = null;
      return;
    }
    if (reduced()) return;
    const { packet, base, travel } = drag;
    cancelAnimationFrame(tearFrame);
    tearFrame = requestAnimationFrame(() => { tearFrame = 0; paintTear(packet, clampProgress(base + dx / travel)); });
  });
  main.addEventListener('pointerup', event => {
    if (touchFlip?.id === event.pointerId) {
      const { x, y, button } = touchFlip;
      touchFlip = null;
      if (button.contains(event.target) && Math.hypot(event.clientX - x, event.clientY - y) < 12) void flip();
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const { packet, startX, startY } = drag;
    drag = null;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    suppressPacketClick = Math.hypot(dx, dy) > 10;
    if (dx > 44 && Math.abs(dy) < 48) {
      void open(1);
    } else {
      relaxTear(packet);
    }
  });
  function cancelGrip(event) {
    if (touchFlip?.id === event.pointerId) touchFlip = null;
    if (drag?.id === event.pointerId) { relaxTear(drag.packet); drag = null; }
  }
  main.addEventListener('pointercancel', cancelGrip);
  main.addEventListener('lostpointercapture', cancelGrip);
  dialog.addEventListener('close', () => { if (detailReturn?.isConnected) detailReturn.focus(); });
  window.addEventListener('hashchange', () => {
    page = getPage();
    render();
    main.focus();
    window.scrollTo(0, 0);
  });
  window.addEventListener('storage', event => {
    if (event.key !== STORE) return;
    if (busy) { externalChange = true; return; }
    synchronize();
    render();
  });
  systemMotion.addEventListener('change', () => { document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full'; });
  render();
}
