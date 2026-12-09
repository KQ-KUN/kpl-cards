import { artFor, sceneLayout } from './art.mjs';

const escapeChars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => escapeChars[char]);
export const number = value => String(value).padStart(3, '0');
export const stars = { N: '✦', R: '✦✦', SR: '✦✦✦', SSR: '✦✦✦✦', UR: '✦✦✦✦✦' };

export function featuredHonor(card) {
  if (card.rarity !== 'UR' && card.rarity !== 'SSR') return '';
  return card.honors.find(honor => honor.includes('最有价值')) ?? card.honors[0] ?? '';
}

export function themeFor(catalog, card) {
  const team = catalog.teams[card.team];
  const period = team.periods[card.seasonId];
  return { ...team, ...period, badge: team.badges[period?.mark ?? team.mark] };
}

export function packTheme(catalog, pack) {
  const team = catalog.teams[pack.team];
  return team ? { color: team.primary, accent: team.secondary, theme: team.background } : pack;
}

export function cardFace(card, catalog, titleId = '') {
  const team = themeFor(catalog, card);
  const art = artFor(catalog, card);
  const layout = art.sprite ? ' data-layout="scene"' : '';
  const percent = value => `${value * 100}%`;
  const spriteStyle = art.sprite ? ` style="--sprite-height:${percent(art.sprite.height)};--sprite-left:${percent(-art.sprite.anchorX)};--sprite-top:${percent(-art.sprite.anchorY)}"` : '';
  const pictureStyle = art.sprite ? ` style="--scene-ratio:${sceneLayout.ratio};--scene-x:${percent(sceneLayout.x)};--scene-y:${percent(sceneLayout.y)}"` : '';
  const colors = `--primary:${team.primary};--secondary:${team.secondary};--team-bg:${team.background};--team-border:${team.border};--team-text:${team.text}`;
  const honor = featuredHonor(card);
  return `<div class="card-face" data-tier="${esc(card.rarity)}" data-team="${esc(card.team)}"${layout} style="${esc(colors)}">
    <div class="card-top"><span class="card-series">KPL<span>赛季收藏</span></span><span class="tier">${esc(card.rarity)}</span></div>
    <div class="card-picture"${pictureStyle}>
      <img class="arena" src="./${esc(art.image)}" alt="">
      <img class="club-seal" src="./${esc(team.badge)}" alt="">
      <img class="portrait" src="./${esc(art.portrait)}" alt=""${spriteStyle}>
    </div>
    <div class="card-caption">
      <div class="card-identity">${titleId ? `<h2 class="player" id="${esc(titleId)}">${esc(card.name)}</h2>` : `<b class="player">${esc(card.name)}</b>`}<span class="card-stars" aria-hidden="true">${stars[card.rarity]}</span></div>
      ${honor ? `<p class="card-honor">${esc(honor)}</p>` : ''}
    </div>
    <div class="card-credit">
      <div class="card-team"><b>${esc(team.name)}</b><span>${esc(card.lane)}</span></div>
      <div class="card-imprint"><span class="card-season">${esc(card.season)}</span><span class="card-code">NO. ${number(card.serial)}</span></div>
    </div>
  </div>`;
}

export function cardTile(card, catalog, status = '') {
  const team = themeFor(catalog, card);
  return `<button class="card-tile" type="button" data-action="detail" data-id="${esc(card.id)}" aria-label="${esc([card.name, team.name, card.season, card.rarity, status].filter(Boolean).join('，'))}">
    ${cardFace(card, catalog)}${status ? `<span class="card-status">${esc(status)}</span>` : ''}
  </button>`;
}

export function packArt(catalog, pack, { mini = false, interactive = false } = {}) {
  const theme = packTheme(catalog, pack);
  const tag = interactive ? 'button' : 'div';
  return `<${tag} class="packet${mini ? ' mini' : ''}" ${interactive ? 'type="button" data-action="tear" aria-label="撕开卡包，点击封口或向右划动"' : 'aria-hidden="true"'}
    style="--packet-ink:${esc(theme.color)};--packet-foil:${esc(theme.accent)}">
    <span class="packet-body">
      <span class="packet-border">
        <span class="packet-edition">赛季收藏 / 01</span>
        <img src="./assets/pack/${esc(pack.mark)}.png" alt="" draggable="false">
        <b>${esc(pack.name)}</b>
        <span class="packet-stars" aria-hidden="true">KPL CARDS</span>
      </span>
    </span>
    ${!mini ? '<span class="packet-back" aria-hidden="true"><b>KPL<br>SEASON SERIES</b><span>✦</span><small>赛场卡册 / 01</small><i></i></span>' : ''}
    <span class="packet-mouth" aria-hidden="true"><i class="packet-crease"></i></span>
    <span class="packet-seal" aria-hidden="true"><span>⇢</span></span>
  </${tag}>`;
}

export function heading(title, right = '') {
  return `<div class="section-head"><h1>${title}</h1>${right}</div>`;
}

export function detailMarkup(card, catalog, count) {
  const art = artFor(catalog, card);
  const awards = card.honors.filter(honor => honor !== featuredHonor(card));
  const sources = card.source.report ? `<a href="${esc(card.source.report)}" target="_blank" rel="noopener noreferrer">赛事报道 ↗</a>` : '';
  return `<div class="detail-layout" data-detail-tier="${esc(card.rarity)}">
    ${cardFace(card, catalog, 'dialog-title')}
    <div class="detail-data">
      <div class="detail-meta"><div><span>收藏</span><b>${count ? `${count} 张` : '未收录'}</b></div><div><span>赛季出场</span><b>${esc(card.games)} 局</b></div></div>
      ${awards.length ? `<ul class="detail-tags detail-awards" aria-label="其他赛季荣誉">${awards.map(honor => `<li>${esc(honor)}</li>`).join('')}</ul>` : ''}
      ${card.heroes.length ? `<section class="detail-section"><h3>赛季使用英雄</h3><ul class="detail-tags">${card.heroes.map(hero => `<li>${esc(hero)}</li>`).join('')}</ul></section>` : ''}
      ${card.story ? `<section class="detail-section"><h3>赛季回顾</h3><p class="story">${esc(card.story)} ${sources}</p></section>` : ''}
      ${art.source ? `<a class="detail-source" href="${esc(art.source)}" target="_blank" rel="noopener noreferrer">${esc(art.context)}取材 · ${esc(art.name)} ↗</a>` : ''}
      <div class="detail-share"><button class="primary" data-action="share" data-id="${esc(card.id)}" type="button">保存分享图 <span aria-hidden="true">↓</span></button>
      <p id="share-status" class="feedback" role="status"></p></div>
    </div>
  </div>`;
}
