import { artFor, sceneLayout } from './art.mjs';

const escapeChars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => escapeChars[char]);
export const number = value => String(value).padStart(3, '0');
export const stars = { N: '✦', R: '✦✦', SR: '✦✦✦', SSR: '✦✦✦✦', UR: '✦✦✦✦✦' };

export function themeFor(catalog, card) {
  const team = catalog.teams[card.team];
  const period = team.periods[card.seasonId];
  return { ...team, ...period, badge: team.badges[period?.mark ?? team.mark] };
}

export function packTheme(catalog, pack) {
  const team = catalog.teams[pack.team];
  return team ? { color: team.primary, accent: team.secondary, theme: team.background } : pack;
}

export function cardFace(card, catalog) {
  const team = themeFor(catalog, card);
  const art = artFor(catalog, card);
  const layout = art.sprite ? ' data-layout="scene"' : '';
  const percent = value => `${value * 100}%`;
  const spriteStyle = art.sprite ? ` style="--sprite-height:${percent(art.sprite.height)};--sprite-left:${percent(-art.sprite.anchorX)};--sprite-top:${percent(-art.sprite.anchorY)}"` : '';
  const pictureStyle = art.sprite ? ` style="--scene-ratio:${sceneLayout.ratio};--scene-x:${percent(sceneLayout.x)};--scene-y:${percent(sceneLayout.y)}"` : '';
  const colors = `--primary:${team.primary};--secondary:${team.secondary};--team-bg:${team.background};--team-border:${team.border};--team-text:${team.text}`;
  return `<div class="card-face" data-tier="${esc(card.rarity)}" data-team="${esc(card.team)}"${layout} style="${esc(colors)}">
    <div class="card-top"><span class="card-code">KPL / ${number(card.serial)}</span><span class="tier">${esc(card.rarity)}</span></div>
    <div class="card-picture"${pictureStyle}>
      <img class="arena" src="./${esc(art.image)}" alt="">
      <img class="club-seal" src="./${esc(team.badge)}" alt="">
      <img class="portrait" src="./${esc(art.portrait)}" alt=""${spriteStyle}>
    </div>
    <div class="card-caption">
      <b class="player">${esc(card.name)}</b><span class="card-stars" aria-hidden="true">${stars[card.rarity]}</span>
      <span class="card-team">${esc(team.name)}</span>
      <span class="card-season">${esc(card.season)} · ${esc(card.lane)}</span>
    </div>
    ${art.name ? `<p class="card-venue">${esc(art.name)}</p>` : ''}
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
  return `<${tag} class="packet${mini ? ' mini' : ''}" ${interactive ? 'type="button" data-action="tear" aria-label="撕开卡包，点击或向右拖动"' : 'aria-hidden="true"'}
    style="--packet-ink:${esc(theme.color)};--packet-foil:${esc(theme.accent)}">
    <span class="packet-body">
      <span class="packet-border">
        <span class="packet-edition">赛季收藏 / 01</span>
        <img src="./assets/pack/${esc(pack.mark)}.png" alt="" draggable="false">
        <b>${esc(pack.name)}</b>
        <span class="packet-stars" aria-hidden="true">KPL CARDS</span>
      </span>
    </span>
    <span class="packet-mouth" aria-hidden="true"><i class="packet-crease"></i></span>
    <span class="packet-seal" aria-hidden="true"><span>⇢</span></span>
  </${tag}>`;
}

export function heading(title, right = '') {
  return `<div class="section-head"><h1>${title}</h1>${right}</div>`;
}

export function detailMarkup(card, catalog, count) {
  const team = themeFor(catalog, card);
  const art = artFor(catalog, card);
  const sources = card.source.report ? `<a href="${esc(card.source.report)}" target="_blank" rel="noopener noreferrer">赛事报道 ↗</a>` : '';
  return `<div class="detail-layout">
    ${cardFace(card, catalog)}
    <div class="detail-data">
      <p class="detail-serial">KPL / ${number(card.serial)} <span>${count ? `已收录 ×${count}` : '未收录'}</span></p>
      <h2 id="dialog-title">${esc(card.name)}</h2>
      <p class="detail-team">${esc(team.name)} · ${esc(card.lane)}</p>
      <dl>
        <div><dt>赛季</dt><dd>${esc(card.season)}</dd></div>
        ${art.source ? `<div><dt>${esc(art.context)}取材</dt><dd><a href="${esc(art.source)}" target="_blank" rel="noopener noreferrer">${esc(art.name)} ↗</a></dd></div>` : ''}
        <div><dt>出场局数</dt><dd>${esc(card.games)}</dd></div>
        ${card.honors.length ? `<div><dt>赛季荣誉</dt><dd>${card.honors.map(esc).join('、')}</dd></div>` : ''}
        ${card.heroes.length ? `<div><dt>赛季使用英雄</dt><dd>${card.heroes.map(esc).join('、')}</dd></div>` : ''}
      </dl>
      ${card.story ? `<p class="story">${esc(card.story)} ${sources}</p>` : ''}
      <button class="primary" data-action="share" data-id="${esc(card.id)}" type="button">保存分享图 <span aria-hidden="true">↓</span></button>
      <p id="share-status" class="feedback" role="status"></p>
    </div>
  </div>`;
}
