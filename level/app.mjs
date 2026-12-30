import {collection,prints} from './prints.mjs';
import {requirements} from './print-policy.mjs';
import {celebrateCup} from './cup.mjs';
import {makeRepository,sourceChoices} from './storage.mjs';
import {preload,failed,requestImage} from './artwork.mjs';
import { summarizeDraw } from './batch.mjs';
import { artFor } from './art.mjs';
import { collectionGoals } from './collections.mjs';
import { claimPack, createCatalog, draw, emptySave, levelFor, MAX_BYTES, serialize, marketStatus, parseSave, probabilities, tally } from './engine.mjs';
import { cardFace, cardTile, detailMarkup, esc, heading, packArt, packTheme, themeFor } from './render.mjs?series=1';
import { downloadBlob, makeShare } from './share.mjs';
import { playCue } from './sound.mjs';

const main = document.querySelector('main');
const dialog = document.querySelector('dialog');
const announcer = document.querySelector('#announce');
const toast = document.querySelector('#toast');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const paths = ['open', 'album', 'market'];
const getPage = () => location.hash === '#history' ? 'album' : paths.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'open';
const showcaseId = () => location.hash.match(/^#card\/([a-z0-9-]+)$/)?.[1];
const json = async file => {
  const response = await fetch(new URL((file === 'rarities' ? './' : '../data/') + file + '.json', import.meta.url));
  if (!response.ok) throw new Error('卡册资料读取失败');
  return response.json();
};
const percent = value => new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 2 }).format(value);
const shortDate = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const refreshTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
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

function collectionHint(pack,odds,counts){
  if(!trial||pack.id==='base'||pack.closed)return '';
  const {missing,chance}=missingOdds(pack,odds,counts,protectionEnabled());
  return '<span class="pack-gaps">'+(missing?'缺 '+missing+' 张 · 新卡 '+percent(chance):'已集齐')+'</span>';
}
import {missingOdds} from './missing.mjs';
const protectionKey='kplgame.cards.trial60.retry';
function protectionEnabled(){
  try { return localStorage.getItem(protectionKey)!=='off'; } catch { return false; }
}
const trial=new URLSearchParams(location.search).get('trial')==='60';
const catalog = await (trial
  ? Promise.all([import('./trial.mjs'), ...['../review/preview','../review/v03','packs','rarities','champions','../review/history'].map(json)])
      .then(([module,...args])=>module.trialCatalog(...args))
  : Promise.all(['cards', 'teams', 'packs', 'rarities', 'art', 'champions'].map(json))
  .then(([cards, teams, packs, rarities, art, champions]) => ({ ...createCatalog(cards, teams, packs, rarities), art, champions })))
  .catch(error => {
    main.innerHTML = `<p role="alert">卡册加载失败。<a href="${trial ? './level.html?trial=60' : './level.html'}">重新加载</a></p>`;
    console.error(error);
    return null;
  });

function chooseSource(items){
  return new Promise(resolve=>{
    main.innerHTML='<section class="dialog-content"><h1>选择要继续的存档</h1><p>原始存档会保留，可在设置中导出。</p></section>';
    const buttons=main.querySelector('section');
    const {choices,damaged}=sourceChoices(items);
    for(const item of choices){
      const button=document.createElement('button');
      button.className='secondary';
      button.textContent=item.label+' · '+item.total+' 张 · '+tally(item.save,catalog).xp+' XP';
      button.onclick=()=>resolve(item);
      buttons.append(button);
    }
    if(damaged)buttons.insertAdjacentHTML('beforeend','<p>有存档无法读取，原件已备份。</p>');
  });
}

if(catalog){
  try {
    const repository=await makeRepository(catalog,chooseSource);
    start(catalog,repository);
    setTimeout(()=>preload(catalog),0);
  }catch(error){
    console.error(error);
    main.innerHTML='<p role="alert">存档服务不可用，请检查浏览器存储权限后刷新。旧存档已保留。</p>';
  }
}

function start(catalog,repository) {
  let save = emptySave();
  let storageProblem = false;
  try { save = repository.read(); } catch { storageProblem = true; }
  let stats = tally(save, catalog);
  catalog.prints=save.printBook?.selected;
  let page = catalog.cards.has(showcaseId()) ? 'album' : getPage();
  let phase = 'idle';
  let launchKind = 'packet';
  let preparedCount = 1;
  let freshPack = false;
  let busy = false;
  let externalChange = false;
  let receipt = null;
  let index = 0;
  let toastTimer;
  let detailReturn = null;
  let showcaseScroll = 0;
  let historyLimit = 12;
  let marketSection = '上架';
  let marketTimer;
  let market;
  let albumSection = location.hash === '#history' ? '抽卡记录' : '卡牌';
  const expanded = new Set();
  main.addEventListener('toggle', event => {
    const section = event.target;
    if (!section.isConnected || !section.dataset.series) return;
    if (section.open) expanded.add(section.dataset.series);
    else expanded.delete(section.dataset.series);
  }, true);
  let album = { owned: 'all', rarity: 'all', team: 'all' };
  let drag = null;
  let tearFrame = 0;
  let tearProgress = 0;
  let suppressPacketClick = false;
  let packTurned = false;
  let packAngle = 0;
  const stock = id => id === 'base' ? Infinity : market.stock.get(id) ?? 0;
  const selected = () => catalog.packs.get(!market.frozen && stock(save.pack) > 0 ? save.pack : 'base');
  const openingPack = () => receipt ? catalog.packs.get(receipt.batch.pack) : selected();
  const level = () => levelFor(stats.xp, catalog.rules);
  const reduced = () => save.settings.motion === 'reduced' || (save.settings.motion === 'system' && systemMotion.matches);
  const sound = key => playCue(key, save.settings.sound);

  function setPackAngle(angle) {
    packAngle = angle;
    packTurned = Math.abs(Math.round(angle / 180)) % 2 === 1;
    const stage = main.querySelector('.is-idle');
    stage?.style.setProperty('--pack-turn', `${angle}deg`);
    stage?.classList.toggle('pack-turned', packTurned);
    main.querySelector('.rotate-pack')?.setAttribute('aria-pressed', String(packTurned));
  }

  function atSeal(packet, y) {
    const box = packet.getBoundingClientRect();
    return !packTurned && y < box.top + Math.min(56, box.height * .2);
  }

  function reload(next) {
    save = next;
    stats = tally(save, catalog);
    catalog.prints=save.printBook?.selected;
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

  function lvBadge(xp = stats.xp) {
    const progress = xp % catalog.rules.xpPerLevel;
    return `<div class="level-meter">
      <div><div class="level-label"><b>Lv. ${levelFor(xp,catalog.rules)}</b><span>${progress} / ${catalog.rules.xpPerLevel} XP</span></div>
      <progress aria-label="本级经验" max="${catalog.rules.xpPerLevel}" value="${progress}"></progress></div>
    </div>`;
  }

  function home() {
    const pack = openingPack();
    const theme = packTheme(catalog, pack);
    const common = `style="--stage:${esc(theme.theme)};--stage-ink:${esc(theme.color)};--pack-turn:${packAngle}deg"`;
    if (phase === 'summary') return resultsPage(pack, common);
    if (phase === 'idle') {
      const batchReady = preparedCount === 10 && pack.id === 'base';
      return `<section class="opening-layout pack-home" aria-label="${esc(pack.name)}">
          <h1 class="sr-only">赛场卡册</h1>
          <div class="stage is-idle${freshPack ? ' is-fresh' : ''}${packTurned ? ' pack-turned' : ''}" ${common}>
            <div class="pack-sparkles" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✧</i></div>
            <div class="stage-pack">${packArt(catalog, pack, { interactive: !storageProblem, amount: batchReady ? 10 : 1 })}</div>
          </div>
          <div class="opening-panel">
            <div class="opening-actions">
              ${storageProblem ? '<p role="alert" class="error">原存档无法读取。可从设置导入备份。</p>' : ''}
              ${batchReady ? `<button type="button" class="primary" data-action="ten" ${storageProblem ? 'disabled' : ''}>撕开十包</button>
                <button type="button" class="secondary" data-action="single" ${storageProblem ? 'disabled' : ''}>开一包</button>` : `
                <button type="button" class="primary" data-action="single" ${storageProblem ? 'disabled' : ''}>开一包</button>
                ${pack.id === 'base' ? `<button type="button" class="secondary" data-action="ten" ${storageProblem ? 'disabled' : ''}>开十包</button>` :
                  stock(pack.id) >= 2 ? `<button type="button" class="secondary" data-action="both" ${storageProblem ? 'disabled' : ''}>开两包</button>` : ''}`}
            </div>
            <div class="pack-links"><button type="button" class="text-button rotate-pack" data-action="rotate-pack" aria-pressed="${packTurned}">旋转卡包</button><button type="button" class="text-button" data-action="odds">抽卡概率</button>${pack.id !== 'base' ? `<span>余 ${stock(pack.id)} 包</span>` : ''}</div>
          </div>
        </section>`;
    }
    const result = receipt.results[index];
    const launching = phase === 'launching';
    const multiple = receipt.results.length > 1;
    const rare = ['SSR', 'UR'].includes(result.card.rarity);
    const status = result.copies === 1 ? '新卡' : `已收录 ×${result.copies}`;
    return `<section class="opening-layout" aria-label="开包结果">
        <div class="stage reveal-stage${launching ? ' is-launching' : ''}" data-reveal-tier="${esc(result.card.rarity)}"${launching ? ` data-launch="${launchKind}" aria-busy="true"` : ''} ${common}>
          ${launching ? `<div class="stage-pack" aria-hidden="true">${packArt(catalog, pack, { amount: index === 0 ? receipt.results.length : 1 })}
            ${launchKind === 'packet' ? '<span class="rip-trace"></span><span class="foil-flecks"><i></i><i></i><i></i><i></i><i></i></span>' : ''}
          </div>` : ''}
          ${rare && launching ? '<div class="rarity-effect" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}
          <div class="launch-window"><div class="reveal-card"><div class="card-turn">
            <div class="turn-back card-back" aria-hidden="true"><span>✦</span><b>赛场卡册</b><small>KPL SEASON SERIES</small></div>
            <div class="turn-front"${launching ? ' inert' : ''}>${cardTile(result.card, catalog, status)}</div>
          </div></div></div>
        </div>
        <div class="opening-panel"${launching ? ' inert' : ''}>
          ${multiple ? `<p class="pack-progress">${index + 1} / ${receipt.results.length}</p>` : ''}
          <div class="opening-actions">
            ${multiple ? `<button type="button" class="primary" data-action="next">${index + 1 < receipt.results.length ? '下一张' : '查看本次结果'} <span aria-hidden="true">→</span></button>` :
                '<button type="button" class="primary" data-action="prepare-one">再开一包 <span aria-hidden="true">↗</span></button>'}
            ${multiple ? '<button type="button" class="secondary" data-action="skip">全部揭晓</button>' : ''}
          </div>
        </div>
      </section>`;
  }

  function resultsPage(pack, common) {
    const { order, counts } = summarizeDraw(receipt.results.map(result => result.card), catalog.rules.tiers);
    const newCount = receipt.results.filter(result => result.copies === 1).length;
    return `${heading(pack.id === 'base' ? '十连结果' : '本次开包', `<span>${esc(pack.name)} · ${newCount} 张新卡</span>`)}
      <div class="result-controls" ${common}>
        <p>${counts.flatMap((count, i) => count ? [`<span>${catalog.rules.tiers[i]} ×${count}</span>`] : []).join('')}</p>
        <div><button type="button" class="primary" data-action="${pack.id === 'base' ? 'prepare-ten' : 'prepare-one'}">${pack.id === 'base' ? '再开十包' : '再开一包'}</button></div>
      </div>
      ${receipt.batch.rewards?.length ? `<button class="loot-log" data-action="inventory">已入库 · ${prizeNames(receipt.batch)} ›</button>` : ''}
      <div class="cards-grid result-spread">${order.map(({ card, index }) => cardTile(card, catalog, receipt.results[index].copies === 1 ? '新卡' : '重复')).join('')}</div>`;
  }

  function chooseOption(value, current, label) {
    return `<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(label)}</option>`;
  }

  function albumPage() {
    const pages = ['卡牌', '冠军阵容', '选手生涯', '成就', '抽卡记录'];
    const tabs = `<div class="collection-tabs" aria-label="图鉴分类">${pages.map(section =>
      `<button type="button" data-action="album-section" data-id="${section}" aria-pressed="${section === albumSection}">${section === '抽卡记录' ? '记录' : section}</button>`).join('')}</div>`;
    const title = `<div class="section-head archive-head"><h1>收藏图鉴</h1>${catalog.trial?'<a class="studio-link" href="./level/collection.html">✦ 典藏室</a>':''}<div class="archive-progress"><span><b>${stats.counts.size} / ${catalog.cards.size}</b> 已收录</span><progress aria-label="卡牌收录进度" max="${catalog.cards.size}" value="${stats.counts.size}"></progress></div></div>`;
    if (albumSection === '抽卡记录') return `${title}${tabs}${historyPage()}`;
    if (albumSection !== '卡牌') return `${title}${tabs}${collectionPage()}`;
    const output = [...catalog.cards.values()].filter(card => (album.rarity === 'all' || card.rarity === album.rarity)
      && (album.team === 'all' || card.team === album.team) && (album.owned === 'all' || stats.counts.has(card.id)));
    const filter = (key, title, choices) => {
      const active = album[key] !== 'all';
      const text = active ? choices.find(([id]) => id === album[key])?.[1] : title;
      return `<label class="filter-chip${active ? ' chosen' : ''}"><b>${esc(text)}</b>
        <select data-filter="${key}" aria-label="${title}">${chooseOption('all', album[key], '全部' + title)}
        ${choices.map(([id,name]) => chooseOption(id,album[key],name)).join('')}</select></label>`;
    };
    const toolbar = `<div class="filters" aria-label="图鉴筛选">
      ${filter('owned','收录',[['owned','已收录']])}
      ${filter('rarity','稀有度',catalog.rules.tiers.map(t => [t,t]))}
      ${filter('team','战队',Object.entries(catalog.teams).map(([id,t]) => [id,t.name]))}</div>`;
    const groups = new Map();
    for (const card of output) {
      if (!groups.has(card.year)) groups.set(card.year, []);
      groups.get(card.year).push(card);
    }
    const sections = [...groups].sort(([a],[b]) => b-a).map(([year,cards]) => {
      const collected = cards.filter(c => stats.counts.has(c.id));
      const covers = [...cards].sort((a,b) => Number(stats.counts.has(b.id))-Number(stats.counts.has(a.id))).slice(0,3);
      return `<details class="series" data-series="${year}"${expanded.has(String(year)) ? ' open' : ''}>
        <summary><span class="deck-art" aria-hidden="true">${covers.map(c => cardFace(c,catalog)).join('')}</span>
        <span class="series-title"><strong>${year} 赛季</strong>
        <span>已收录 ${collected.length} / ${cards.length}</span></span>
        <span class="series-toggle" aria-hidden="true"></span></summary>
        <div class="cards-grid">${cards.map(card => cardTile(card, catalog,
          stats.counts.has(card.id) ? '×' + stats.counts.get(card.id) : '未收录')).join('')}</div>
      </details>`;
    }).join('');
    return `${title}${tabs}${toolbar}<div class="series-list">${sections || '<p class="empty">暂无匹配卡片</p>'}</div>`;
  }

  function collectionPage() {
    const { roster, careers, achievements } = collectionGoals(catalog, stats.counts);
    const owned = (cardId, label) => `<button class="collection-entry" type="button" data-action="detail" data-id="${esc(cardId)}"><b>${esc(label)}</b><span>${stats.counts.has(cardId) ? '已收录' : '未收录'}</span></button>`;
    if (albumSection === '冠军阵容') return `<div class="collection-list">${roster.map(event => `<section class="collection-group">
      <h2>${esc(event.name)} <small>${esc(event.team)}</small></h2>
      <p>${event.owned} / ${event.available} 已收录 · 本期开放 ${event.available} / 5 位</p>
      <ul>${event.players.map(player => `<li>${player.card ? owned(player.card, player.name) : `<span class="collection-entry"><b>${esc(player.name)}</b><span>待发行</span></span>`}</li>`).join('')}</ul></section>`).join('')}</div>`;
    if (albumSection === '选手生涯') return `<div class="collection-list">${careers.map(career => `<section class="collection-group">
      <h2>${esc(career.name)}</h2><p>${career.owned} / ${career.cards.length} 已收录</p>
      <ul>${career.cards.map(card => `<li>${owned(card.id, `${card.season} · ${themeFor(catalog, card).name}`)}</li>`).join('')}</ul></section>`).join('')}</div>`;
    return `<ul class="collection-list achievements">${achievements.map(row => `<li class="collection-group"${row.unlocked ? ' data-unlocked="true"' : ''}>
      <h2>${esc(row.title)}</h2><p>${esc(row.task)}</p><span>${row.unlocked ? '已达成' : `${Math.min(row.goal, row.value)} / ${row.goal}`}</span></li>`).join('')}</ul>`;
  }

  function marketPage() {
    const all = [...catalog.packs.values()];
    const sections = ['上架', '库存', '全部', '特辑', '战队', '分路'];
    const hasBase = marketSection === '上架' || marketSection === '全部';
    const themes = all.filter(pack => pack.id !== 'base' && (
      (marketSection === '库存' && stock(pack.id) > 0) || marketSection === '全部' || (marketSection === '上架' ? market.offered.has(pack.id) : pack.section === marketSection)
    ));
    const count = catalog.rules.market.claims;
    return `<div class="section-head market-head">
      <h1>卡包市场</h1><button type="button" class="market-quota" data-action="market-rules" aria-label="领取规则，本轮可领取 ${market.remaining} / ${count}"><span>可领 <b>${market.remaining}/${count}</b></span><i aria-hidden="true">i</i></button>
      </div>
      <div class="market-filters" aria-label="卡包分类">${sections.map(section =>
        `<button type="button" data-action="market-filter" data-id="${section}" aria-pressed="${section === marketSection}">${section}</button>`).join('')}</div>
      ${hasBase ? marketPack(catalog.packs.get('base'), true) : ''}
      <section class="shelf">
        <div class="shelf-heading"><h2>${hasBase ? '主题卡包' : marketSection}</h2><span>${marketSection === '库存' ? '共 ' + themes.reduce((sum,p) => sum + stock(p.id),0) + ' 包' : market.frozen ? '校准设备时间后可领' : `${refreshTime.format(market.next)} 轮换`}</span></div>
        ${!themes.length ? '<p class="empty">暂无库存，去上架区免费领取。</p>' : ''}
        <div class="packs-grid">${themes.map(pack => marketPack(pack)).join('')}</div>
      </section>`;
  }

  function marketPack(pack, base = false) {
    const theme = packTheme(catalog, pack);
    const quantity = stock(pack.id);
    const offered = market.offered.has(pack.id);
    const claimable = offered && market.remaining > 0 && !pack.closed;
    const available = base || quantity > 0;
    const name = esc(pack.name);
    const id = esc(pack.id);
    const disabled = storageProblem ? ' disabled' : '';
    const status = base ? '不限量' : quantity ? `库存 ${quantity} 包` : pack.closed || (offered ? claimable ? '本轮上架' : '本轮领完' : '等候轮换');
    const claim = `<button type="button" data-action="claim" data-id="${id}"${disabled}${available ? ' aria-label="领取一包"' : ''}>${available ? '<span aria-hidden="true">+</span>' : '领取一包'}</button>`;
    return `<article class="market-pack${base ? ' base-shelf' : ''}" data-market-state="${available ? 'owned' : claimable ? 'available' : 'unavailable'}" style="--mini:${esc(theme.theme)};--shelf-ink:${esc(theme.color)}">
      <div class="mini-stage">${packArt(catalog, pack, { mini: true })}</div>
      <div class="market-caption"><h3>${name}</h3><span>${esc(status)}</span>${collectionHint(pack,probabilities(catalog,pack,level()),stats.counts)}</div>
      <div class="market-actions">
        ${available ? `<button type="button" data-action="choose" data-id="${id}"${disabled}>去开包 <span aria-hidden="true">›</span></button>` : ''}
        ${claimable && !base ? claim : ''}
      </div>
    </article>`;
  }

  function prizeNames(batch) {
    const counts = new Map();
    for (const id of batch.rewards ?? []) counts.set(id,(counts.get(id) ?? 0)+1);
    return [...counts].map(([id,n]) => esc(catalog.packs.get(id).name) + (n > 1 ? ' ×' + n : '')).join('、');
  }

  function historyPage() {
    const rows = save.ledger.slice(-historyLimit).reverse();
    const batches = rows.map(batch => `<li class="history-row">
      <div><b>${esc(catalog.packs.get(batch.pack).name)}</b><time datetime="${new Date(batch.at).toISOString()}">${shortDate.format(batch.at)}</time></div>
      ${batch.rewards?.length ? `<small class="loot-log">宝箱 · ${prizeNames(batch)}</small>` : ''}
      <div class="history-cards">${batch.cards.map(id => {
        const card = catalog.cards.get(id);
        return `<button type="button" class="record-chip" data-action="detail" data-id="${esc(id)}"><b>${esc(card.name)}</b><span>${card.rarity}</span></button>`;
      }).join('')}</div>
    </li>`).join('');
    return `<p class="record-total">${stats.total} 张 · ${stats.duplicates} 张重复 · ${save.ledger.length} 次开包</p>
      ${rows.length ? `<ol class="history-list">${batches}</ol>` : '<p class="empty">还没有抽卡记录。<a href="#open">开第一包</a></p>'}
      ${save.ledger.length > historyLimit ? '<button type="button" class="secondary" data-action="more">加载更早记录</button>' : ''}`;
  }

  let effect;
  function render() {
    effect?.abort();
    cancelAnimationFrame(tearFrame);
    tearFrame = 0;
    tearProgress = 0;
    drag = null;
    market = marketStatus(save, catalog);
    clearTimeout(marketTimer);
    marketTimer = setTimeout(() => {
      if (busy || dialog.open) { scheduleRefresh(); return; }
      render();
    }, Math.max(250, Math.min(2_147_000_000, market.next - Date.now() + 100)));
    document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full';
    document.body.dataset.page = page;
    document.querySelector('#player-level').innerHTML = lvBadge(phase === 'launching' && index === 0 ? receipt.xpBefore : stats.xp);
    for (const link of document.querySelectorAll('[data-route]')) {
      if (link.dataset.route === page) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    main.innerHTML = { open: home, album: albumPage, market: marketPage }[page]();
  }

  function scheduleRefresh() {
    marketTimer = setTimeout(() => busy || dialog.open ? scheduleRefresh() : render(), 1000);
  }

  function present(markup, opener) {
    detailReturn = opener;
    dialog.className = '';
    dialog.innerHTML = `<button class="close" type="button" data-action="close" aria-label="关闭" autofocus>×</button>${markup}`;
    dialog.showModal();
  }

  function showCard(card, opener) {
    if (opener) {
      history.pushState({ cardsShowcase: true }, '', '#card/' + card.id);
    }
    detailReturn = opener;
    showcaseScroll = window.scrollY;
    dialog.className = 'showcase';
    dialog.innerHTML = detailMarkup(card, catalog, stats.counts.get(card.id));
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function closeCard() {
    if (history.state?.cardsShowcase) history.back();
    else {
      history.replaceState(null, '', '#' + page);
      dialog.close();
    }
  }

  function captureMode(active) {
    dialog.classList.toggle('capture-mode', active);
    const exit = dialog.querySelector('.capture-exit');
    exit.hidden = !active;
    if (active) {
      dialog.scrollTop = 0;
      dialog.querySelector('.showcase-export').open = false;
      exit.focus({ preventScroll: true });
    } else dialog.querySelector('[data-action=capture]').focus({ preventScroll: true });
  }

  function overlays(action, opener) {
    if (action === 'detail') {
      const card = catalog.cards.get(opener.dataset.id);
      showCard(card, opener);
    } else if (action === 'odds') {
      const pack = catalog.packs.get(opener.dataset.id) ?? selected();
      const odds = probabilities(catalog, pack, level());
      present(`<div class="dialog-content"><h2 id="dialog-title">抽卡概率</h2><p>${esc(pack.name)} · Lv. ${level()}</p>
        <dl class="odds-list">${catalog.rules.tiers.map((tier, i) => `<div><dt>${tier}</dt><dd>${percent(odds[i])}</dd></div>`).join('')}</dl>
        <p class="feedback">${pack.id === 'base' ? 'N / R / SR / SSR / UR 分别获得 1 / 2 / 4 / 8 / 16 XP。每 10 XP 升一级，基础包掉率随等级提升至 25 级。' : '本包使用固定掉率，每张提供 1 XP。'}</p>
        ${trial?`<p class="feedback">主题包重复保护已${protectionEnabled()?'开启':'关闭'}。开启时，主题包抽到已有卡会在同一稀有度内重抽一次，仍可能重复。基础包不参与。</p>`:''}</div>`, opener);
    } else if (action === 'market-rules') {
      present(`<div class="dialog-content"><h2 id="dialog-title">领取规则</h2>${trial?'<p>新卡概率按当前收藏计算。开启重复保护时，主题包抽到已有卡会在同档重抽一次，仍可能重复。</p>':''}<p>基础包免费不限量。主题包每 ${catalog.rules.market.hours} 小时轮换，每轮可免费领取 ${catalog.rules.market.claims} 包，已领卡包永久保留。每升一级自动开一个宝箱，每逢 5 的倍数级加赠冠军或 FMVP 包。</p><p>主题卡每张提供 ${catalog.rules.market.xpPerCard} XP。空卡池的档位不参与抽取，卡池太小的主题包会暂停上架。</p></div>`, opener);
    } else {
      const last = save.ledger.at(-1);
      present(`<div class="dialog-content"><h2 id="dialog-title">设置与存档</h2>
        <label class="check-row"><input type="checkbox" data-setting="sound" ${save.settings.sound ? 'checked' : ''}> 交互音效</label>
        ${trial ? `<label class="check-row"><input type="checkbox" data-retry ${protectionEnabled()?'checked':''}> 主题包重复保护（同档重抽一次）</label>` : ''}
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
        <button class="secondary" data-action="backups">导出历史备份</button>
        <div id="backups"></div>
        ${failed.size?'<button class="secondary" data-action="retry-art">重新加载缺失插画</button>':''}
        <details class="about-game"><summary>关于游戏</summary><p class="feedback">KPL 非官方粉丝游戏</p></details>
      </div>`, opener);
    }
  }

  async function waitAnimation(selector, fallbackMs = 0) {
    if (reduced()) return;
    const element = main.querySelector(selector);
    if (!element) return;
    // Force style resolution after replacing the DOM, including on repeat opens.
    element.getBoundingClientRect();
    const animations = element.getAnimations?.() ?? [];
    if (animations.length) await Promise.allSettled(animations.map(animation => animation.finished));
    else if (fallbackMs) await new Promise(resolve => setTimeout(resolve, fallbackMs));
  }

  function paintTear(packet, progress) {
    tearProgress = progress;
    const wrapper = packet.closest('.stage-pack');
    const seal = packet.querySelector('.packet-seal');
    const mouth = packet.querySelector('.packet-mouth');
    if (progress === 0) {
      if (!drag) packet.closest('.stage')?.classList.remove('is-gripped');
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

  function startOpening(stage, from) {
    const first = tearPose(from);
    const last = tearPose(1);
    stage.style.setProperty('--tear-angle', first.angle);
    stage.style.setProperty('--seal-pose', first.lift);
    stage.style.setProperty('--seal-start', first.seal);
    stage.style.setProperty('--seal-end', last.seal);
    stage.style.setProperty('--mouth-start', first.mouth);
    stage.style.setProperty('--mouth-end', last.mouth);
    const mouth = stage.querySelector('.packet-mouth').getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    const card = stage.querySelector('.reveal-card');
    const openingX = mouth.left + mouth.width / 2 - bounds.left;
    const openingY = mouth.top + mouth.height * .52 - bounds.top;
    const scale = Math.max(.37, Math.min(.53, (openingY - 2) / card.offsetHeight));
    stage.style.setProperty('--mouth-x', `${openingX}px`);
    stage.style.setProperty('--mouth-y', `${openingY}px`);
    card.style.setProperty('--launch-x', `${openingX - card.offsetLeft}px`);
    card.style.setProperty('--launch-y', `${openingY - card.offsetTop}px`);
    card.style.setProperty('--extract-scale', scale);
    stage.classList.add('play-launch');
  }

  async function open(count, keyboard = false) {
    if (busy || storageProblem || phase !== 'idle') return;
    const from = tearProgress;
    cancelAnimationFrame(tearFrame);
    busy = true;
    const packId = selected().id;
    effect?.abort();
    try {
      if (packTurned) {
        setPackAngle(packAngle - 180);
        await waitAnimation('.is-idle .packet');
      }
      packTurned = false;
      packAngle = 0;
      sound('tear');
      let completed;
      const next = await repository.update(fresh => {
        completed = draw(fresh, catalog, { packId, count, protect: trial && protectionEnabled() });
        if(catalog.trial){
          const before=tally(fresh,catalog).counts,after=new Map(before);
          for(const {card,copies} of completed.results)after.set(card.id,copies);
          completed.cup=!collection(catalog,before).unlocked&&collection(catalog,after).unlocked;
        }
        return completed.save;
      });
      reload(next);
      receipt = completed;
      index = 0;
      await launchCard('packet', keyboard, from, count);
      if(catalog.trial){
        const messages=[];
        for(const {card,copies} of completed.results){
          const k=requirements(card,next.printBook).indexOf(copies);
          if(k>0)messages.push(card.name+' · '+prints[k]);
        }
        if(messages.length)say('印刷解锁　'+messages.slice(0,2).join(' / ')+(messages.length>2?' 等 '+messages.length+' 项':''));
        if(completed.cup)celebrateCup(reduced());
      }
    } catch (error) {
      const packet = main.querySelector('button.packet.under-tension');
      if (packet) relaxTear(packet);
      else main.querySelector('.is-gripped')?.classList.remove('is-gripped');
      if (externalChange) { synchronize(); render(); }
      say(error.message || '写入存档失败，请重试');
    } finally { busy = false; }
  }

  async function launchCard(kind, keyboard, from = 1, opened = 0) {
    const { card, copies } = receipt.results[index];
    const cue = card.rarity === 'UR' ? 'ultra' : card.rarity === 'SSR' ? 'rare' : 'flip';
    launchKind = kind;
    phase = reduced() || page !== 'open' ? 'revealed' : 'launching';
    render();
    const stage = main.querySelector('.is-launching');
    if (stage) {
      startOpening(stage, from);
      const cueTimer = setTimeout(() => { if (stage.isConnected) sound(cue); }, 390);
      await waitAnimation('.play-launch .reveal-card');
      clearTimeout(cueTimer);
    } else if (page === 'open') sound(cue);
    phase = 'revealed';
    if (externalChange) { synchronize(); render(); }
    else if (page === 'open') {
      // The front that lands is the same element that left the wrapper.
      const current = main.querySelector('.is-launching');
      current?.classList.remove('is-launching', 'play-launch');
      current?.removeAttribute('aria-busy');
      current?.removeAttribute('data-launch');
      current?.querySelector('.stage-pack')?.remove();
      current?.querySelector('.rarity-effect')?.remove();
      current?.querySelector('.turn-front')?.removeAttribute('inert');
      main.querySelector('.opening-panel')?.removeAttribute('inert');
    }
    if (keyboard && page === 'open') focus('.reveal-card .card-tile');
    const gained = opened && receipt && page === 'open' ? celebrate(receipt) : '';
    announcer.textContent = `${gained}${card.name}，${card.rarity}，${copies === 1 ? '新卡' : '已收录 ' + copies + ' 张'}`;
  }

  function celebrate({ xpBefore, xpAfter, batch }) {
    const before = levelFor(xpBefore,catalog.rules);
    const after = levelFor(xpAfter,catalog.rules);
    const up = after - before;
    const rewards = batch.rewards ?? [];
    const bonus = rewards.length - up;
    const xp = xpAfter - xpBefore;
    const meter = document.querySelector('#player-level');
    const banner = document.createElement('div');
    banner.className = 'xp-award' + (up ? ' rank-up' : '');
    banner.setAttribute('aria-hidden','true');
    const packName = id => catalog.packs.get(id).name.replace(/卡包$|专属包$/, '包').replaceAll(' ', '');
    const label = rewards.length === 1 ? packName(rewards[0]) :
      rewards.length === 2 && bonus ? packName(rewards[0]) + ' · 加赠' + packName(rewards[1]) :
      rewards.length + ' 包' + (bonus > 0 ? ' · 含 ' + bonus + ' 包加赠' : '');
    banner.innerHTML = up ? `
      <div class="loot-art">
        <svg viewBox="0 0 80 74" fill="none" stroke="#733d1e" stroke-width="2.6" stroke-linejoin="round">
          <path fill="#ffe49b" stroke="none" d="M40 44 9 6l26 14L41 0l7 21L72 7 55 45Z"/>
          <g class="loot-foil"><path fill="#18614e" d="M27 8h26v36H27z"/><path stroke="#ffdb82" d="M28 12h24M28 39h24"/><path fill="#fff6bd" stroke="none" d="m40 16 3 7 6 2-6 3-3 7-3-7-6-3 6-2z"/></g>
          <g class="loot-lid"><path fill="#ffb438" d="M10 41V30q0-9 10-9h40q10 0 10 9v11Z"/><path stroke="#fff2aa" stroke-width="4" d="M15 31q0-5 6-5h39"/><path fill="#b54e21" d="M21 22h7v18h-7zm31 0h7v18h-7z"/></g>
          <path fill="#c95120" d="M11 42h58v23H11z"/><path fill="#ffb92f" d="M10 41h60v7H10zm3 19h54v6H13z"/><path fill="#fff3a6" d="m40 39 9 9-9 10-9-10z"/>
        </svg><i>✦</i><i>✦</i>
      </div>
      <div class="loot-copy"><b>Lv. ${before} → ${after} <em>+${xp} XP</em></b>
      <span>${esc(label)} · 已入库</span></div>` : `<b>+${xp} XP</b>`;
    document.body.append(banner);
    effect = new AbortController();
    const signal = effect.signal;
    const finish = () => { banner.remove(); meter.innerHTML = lvBadge(); };
    signal.addEventListener('abort',finish,{ once:true });
    const motion = !reduced();
    const duration = motion ? (up ? 2350 : 950) : 1700;
    const timeout = setTimeout(() => { if (!signal.aborted) finish(); },duration);
    signal.addEventListener('abort',() => clearTimeout(timeout),{ once:true });
    if (!motion) {
      meter.innerHTML = lvBadge();
      sound(up ? 'level' : 'charge');
    } else {
      const origin = main.querySelector('.reveal-card').getBoundingClientRect();
      const target = meter.getBoundingClientRect();
      for (let i=0;i<Math.min(10,xp+2);i++) {
        const spark = document.createElement('i');
        spark.className = 'xp-spark';
        document.body.append(spark);
        const x = origin.x + origin.width/2, y = origin.y + origin.height*.27;
        const drift = (i%2 ? -1 : 1)*(42+i*9);
        const flight = spark.animate([{ transform:`translate(${x}px,${y}px) scale(.4)` },
          { transform:`translate(${x+drift}px,${y*.65}px) scale(1.3)`,offset:.44 },
          { transform:`translate(${target.x+target.width*.5}px,${target.bottom}px) scale(.5)` }],
          { duration:390, delay:17*i, easing:'cubic-bezier(.15,.56,.42,1)' });
        flight.onfinish = () => spark.remove();
        signal.addEventListener('abort',() => spark.remove(),{ once:true });
      }
      const start = performance.now();
      let last = xpBefore;
      function tick(now) {
        if (signal.aborted) return;
        const t = Math.min(1,Math.max(0,(now-start-275)/480));
        const value = xpBefore + Math.floor(xp*(1-(1-t)**2));
        if (value !== last) {
          if (last === xpBefore) sound('charge');
          if (levelFor(last,catalog.rules) === before && levelFor(value,catalog.rules) > before) {
            sound('level');
            meter.animate([{transform:'scale(1)'},{transform:'scale(1.15)',color:'#b56a00'},{transform:'scale(1)'}],{duration:420});
          }
          meter.innerHTML = lvBadge(value);
          last = value;
        }
        if (t < 1) requestAnimationFrame(tick);
        else if (up) sound('loot');
      }
      requestAnimationFrame(tick);
    }
    return `已开启 ${batch.cards.length} 包，获得 ${xp} XP。${up ? '升至 ' + after + ' 级，' + label + '已入库。' : ''}`;
  }

  async function nextCard(keyboard) {
    if (busy || phase !== 'revealed') return;
    if (index + 1 === receipt.results.length) {
      phase = 'summary';
      render();
      if (keyboard) focus('.result-controls button');
      return;
    }
    busy = true;
    index++;
    try { await launchCard('opened', keyboard); }
    finally { busy = false; }
  }

  async function choosePack(id) {
    if (busy || storageProblem) return;
    busy = true;
    try {
      reload(await repository.update(fresh => {
        if (id !== 'base' && (marketStatus(fresh, catalog).stock.get(id) ?? 0) < 1) throw new Error('这个卡包尚未领取');
        return { ...fresh, pack: id };
      }));
      reset();
      go('open');
    } catch (error) {
      say(error.message || '无法选用卡包');
    } finally { busy = false; }
  }

  async function claim(id) {
    if (busy || storageProblem) return;
    const index = `[data-action="choose"][data-id="${id}"]`;
    busy = true;
    try {
      reload(await repository.update(fresh => claimPack(fresh, catalog, id)));
      reset();
      if (externalChange) synchronize();
      render();
      focus(index);
      say('已领取一包');
    } catch (error) {
      synchronize();
      render();
      say(error.message || '领取失败');
    } finally { busy = false; }
  }

  function reset() {
    receipt = null;
    phase = 'idle';
    index = 0;
    packTurned = false;
    packAngle = 0;
    preparedCount = 1;
    freshPack = false;
  }

  function prepareNext(count, keyboard) {
    if (busy) return;
    reset();
    preparedCount = count;
    freshPack = true;
    render();
    if (keyboard) focus('.packet');
  }

  function act(action, control, keyboard) {
    if (['settings', 'odds', 'detail', 'market-rules'].includes(action)) { if (!busy) overlays(action, control); return; }
    switch (action) {
      case 'close': if (dialog.matches('.showcase')) closeCard(); else dialog.close(); break;
      case 'capture': captureMode(!dialog.matches('.capture-mode')); break;
      case 'rotate-pack': {
        if (busy || phase !== 'idle') break;
        setPackAngle(packAngle + (packTurned ? -180 : 180));
        break;
      }
      case 'tear': void open(selected().id === 'base' ? preparedCount : 1, keyboard); break;
      case 'single': void open(1, keyboard); break;
      case 'prepare-one': prepareNext(1, keyboard); break;
      case 'prepare-ten': prepareNext(10, keyboard); break;
      case 'ten': void open(10, keyboard); break;
      case 'both': void open(2, keyboard); break;
      case 'next': void nextCard(keyboard); break;
      case 'skip': if (!busy) { sound('flip'); phase = 'summary'; render(); focus('.result-controls button'); } break;
      case 'choose': void choosePack(control.dataset.id); break;
      case 'claim': void claim(control.dataset.id); break;
      case 'inventory': marketSection = '库存'; go('market'); break;
      case 'market-filter': marketSection = control.dataset.id; render(); focus('[aria-pressed="true"]'); break;
      case 'album-section': albumSection = control.dataset.id; render(); focus('[aria-pressed="true"]'); break;
      case 'more': historyLimit += 12; render(); focus('.history-row:nth-child(' + (historyLimit - 11) + ') button'); break;
      case 'export':
        downloadBlob(new Blob([serialize(save)], { type: 'application/json' }), 'kpl-cards-save.json');
        break;
      case 'backups': {
        const list=dialog.querySelector('#backups');
        repository.backups().then(items=>{
          list.replaceChildren();
          if(!items.length)list.textContent='暂无历史备份';
          for(const {label,text} of items){
            const button=document.createElement('button');
            button.className='secondary';
            button.textContent=label;
            button.onclick=()=>downloadBlob(new Blob([text],{type:'application/json'}),'kpl-'+label+'.json');
            list.append(button);
          }
        }).catch(()=>{list.textContent='备份读取失败';});
        break;
      }
      case 'retry-art':
        control.disabled=true;
        Promise.all([...failed].map(path=>requestImage(path))).finally(()=>{
          control.disabled=false;
          control.textContent=failed.size?'重试剩余 '+failed.size+' 张':'插画已恢复';
        });
        break;
      case 'file': dialog.querySelector('#import-file').click(); break;
      case 'share': {
        const card = catalog.cards.get(control.dataset.id);
        const status = dialog.querySelector('#share-status');
        const format = control.dataset.format;
        control.disabled = true;
        makeShare(card, catalog, format).then(blob => {
          downloadBlob(blob, `kpl-card-${String(card.serial).padStart(3, '0')}${format === 'poster' ? '-poster' : ''}.png`);
          control.closest('details').open = false;
          status.textContent = '分享图已生成';
        }).catch(() => { status.textContent = '分享图生成失败，请重试'; }).finally(() => { control.disabled = false; });
        break;
      }
    }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('.skip')) {
      event.preventDefault();
      main.focus();
      return;
    }
    if (suppressPacketClick && event.detail && event.target.closest('.packet, .reveal-card')) {
      suppressPacketClick = false;
      return;
    }
    const control = event.target.closest('[data-action]');
    if (control?.matches('.packet') && event.detail) {
      if (!atSeal(control, event.clientY)) {
        if (!busy) setPackAngle(packAngle + (packTurned ? -180 : 180));
        return;
      }
    }
    if (control) act(control.dataset.action, control, event.detail === 0);
  });
  document.addEventListener('change', async event => {
    const changed = event.target;
    if (trial && changed.hasAttribute('data-retry')) {
      try { localStorage.setItem(protectionKey, changed.checked?'on':'off'); }
      catch { changed.checked=protectionEnabled(); dialog.querySelector('#import-feedback').textContent='无法保存重复保护设置'; }
      return;
    }
    const filter = changed.dataset.filter;
    const setting = changed.dataset.setting;
    if (filter) {
      album[filter] = changed.value;
      expanded.clear();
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
        if (file.size > MAX_BYTES) throw new Error('存档文件过大');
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
    suppressPacketClick = false;
    const packet = event.target.closest('button.packet');
    if (!packet || event.button !== 0 || !event.isPrimary || busy || drag) return;
    cancelAnimationFrame(tearFrame);
    tearFrame = 0;
    const mode = atSeal(packet, event.clientY) ? 'tear' : 'rotate';
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, base: tearProgress, travel: packet.offsetWidth * .60, packet, mode };
    packet.setPointerCapture(event.pointerId);
  });
  main.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) {
      if (event.pointerType !== 'mouse' || reduced()) return;
      const packet = event.target.closest('.is-idle .packet');
      if (packet) {
        const rect = packet.closest('.stage-pack').getBoundingClientRect();
        packet.style.setProperty('--tilt-y', `${Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1)) * 14}deg`);
        packet.style.setProperty('--tilt-x', `${Math.max(-1, Math.min(1, 1 - (event.clientY - rect.top) / rect.height * 2)) * 10}deg`);
      }
      return;
    }
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) {
      const grip = drag;
      drag = null;
      if (grip.mode === 'rotate') settleRotation(grip.packet, 0);
      else relaxTear(grip.packet);
      suppressPacketClick = true;
      return;
    }
    if (reduced()) return;
    const { packet, base, travel, mode } = drag;
    if (mode === 'rotate') {
      if (Math.abs(dx) < 5) return;
      const stage = packet.closest('.stage');
      stage.classList.add('is-rotating');
      const offset = Math.max(-195, Math.min(195, dx / travel * 160));
      packet.style.setProperty('--pack-drag', `${offset}deg`);
      return;
    }
    if (dx < 5 && !base && !tearProgress) return;
    packet.closest('.stage').classList.add('is-gripped');
    cancelAnimationFrame(tearFrame);
    tearFrame = requestAnimationFrame(() => { tearFrame = 0; paintTear(packet, clampProgress(base + dx / travel)); });
  });
  main.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const { packet, startX, startY, mode } = drag;
    drag = null;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    suppressPacketClick = Math.hypot(dx, dy) > 10;
    if (mode === 'rotate') {
      settleRotation(packet, Math.abs(dx) >= 44 && Math.abs(dy) < 48 ? Math.sign(dx) * 180 : 0);
    } else if (dx > 44 && Math.abs(dy) < 48) {
      void open(selected().id === 'base' ? preparedCount : 1);
    } else {
      relaxTear(packet);
    }
  });
  function settleRotation(packet, offset) {
    const stage = packet.closest('.stage');
    stage?.classList.remove('is-rotating');
    packet.style.removeProperty('--pack-drag');
    setPackAngle(packAngle + offset);
  }
  function cancelGrip(event) {
    if (drag?.id === event.pointerId) {
      const { packet, mode } = drag;
      drag = null;
      if (mode === 'rotate') settleRotation(packet, 0);
      else relaxTear(packet);
    }
  }
  main.addEventListener('pointerout', event => {
    const packet = event.target.closest('.is-idle .packet');
    if (packet && !packet.contains(event.relatedTarget)) {
      packet.style.removeProperty('--tilt-x');
      packet.style.removeProperty('--tilt-y');
    }
  });
  function tiltCard(event) {
    const card = event.target.closest('.showcase-face');
    if (!card || reduced() || dialog.matches('.capture-mode')) return;
    const rect = card.parentElement.getBoundingClientRect();
    const x = clampProgress((event.clientX - rect.left) / rect.width);
    const y = clampProgress((event.clientY - rect.top) / rect.height);
    card.style.setProperty('--card-y', `${(x - .5) * 20}deg`);
    card.style.setProperty('--card-x', `${(.5 - y) * 16}deg`);
    card.style.setProperty('--foil-x', `${x * 100}%`);
    card.style.setProperty('--foil-y', `${y * 100}%`);
    card.style.setProperty('--foil-angle', `${111 + x * 61 - y * 18}deg`);
  }
  function releaseCard(event) {
    const card = event.target.closest('.showcase-face');
    if (card && !card.contains(event.relatedTarget)) {
      card.style.removeProperty('--card-x');
      card.style.removeProperty('--card-y');
      card.style.removeProperty('--foil-x');
      card.style.removeProperty('--foil-y');
      card.style.removeProperty('--foil-angle');
    }
  }
  dialog.addEventListener('pointerdown', tiltCard);
  dialog.addEventListener('pointermove', tiltCard);
  dialog.addEventListener('pointerout', releaseCard);
  dialog.addEventListener('pointercancel', releaseCard);
  dialog.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') releaseCard(event); });
  main.addEventListener('pointercancel', cancelGrip);
  main.addEventListener('lostpointercapture', cancelGrip);
  dialog.addEventListener('cancel', event => {
    if (!dialog.matches('.showcase')) return;
    event.preventDefault();
    if (dialog.matches('.capture-mode')) captureMode(false);
    else closeCard();
  });
  dialog.addEventListener('close', () => {
    if (detailReturn?.isConnected) detailReturn.focus({ preventScroll: true });
    if (dialog.matches('.showcase')) window.scrollTo(0, showcaseScroll);
    dialog.className = '';
  });
  window.addEventListener('hashchange', () => {
    const card = catalog.cards.get(showcaseId());
    if (card) { showCard(card); return; }
    if (dialog.matches('.showcase') && dialog.open) {
      dialog.close();
      if (page === getPage()) return;
    }
    if (location.hash === '#history') albumSection = '抽卡记录';
    toast.hidden = true;
    page = getPage();
    render();
    main.focus();
    window.scrollTo(0, 0);
  });
  async function refreshFromStorage(){
    try { await repository.refresh(); }
    catch { say('无法同步存档，请刷新'); return; }
    if (dialog.matches('.showcase[open]')&&!busy){
      synchronize();
      const id=showcaseId();
      if(catalog.cards.has(id)){
        const face=dialog.querySelector('.card-face');
        if(face)face.outerHTML=cardFace(catalog.cards.get(id),catalog,true);
      }
      render();
      return;
    }
    if (busy) { externalChange = true; return; }
    synchronize();
    render();
  }
  repository.listen(refreshFromStorage);
  window.addEventListener('pageshow',event=>{if(event.persisted)void refreshFromStorage()});
  systemMotion.addEventListener('change', () => { document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full'; });
  render();
  if (catalog.cards.has(showcaseId())) showCard(catalog.cards.get(showcaseId()));
}
