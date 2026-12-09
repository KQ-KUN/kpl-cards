import { artFor, sceneLayout } from './art.mjs';
import { number, stars, themeFor } from './render.mjs';

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function makeShare(card, catalog) {
  const team = themeFor(catalog, card);
  const art = artFor(catalog, card);
  const image = new Image();
  const club = new Image();
  const arena = new Image();
  image.src = new URL('../' + art.portrait, import.meta.url).href;
  club.src = new URL('../' + team.badge, import.meta.url).href;
  arena.src = new URL('../' + art.image, import.meta.url).href;
  await Promise.all([image.decode(), club.decode(), arena.decode()]);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const premium = card.rarity === 'UR' || card.rarity === 'SSR';
  const foil = card.rarity === 'UR' ? '#91623b' : '#a18c61';
  const rect = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const line = (color, x, y, w, h, width = 2) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(x, y, w, h); };
  const text = (value, x, y, size, color, { weight = 500, serif = false, width } = {}) => {
    ctx.font = `${weight} ${size}px ${serif ? 'Georgia, SimSun, serif' : 'system-ui, Microsoft YaHei, sans-serif'}`;
    ctx.fillStyle = color;
    if (width) ctx.fillText(value, x, y, width);
    else ctx.fillText(value, x, y);
  };
  rect('#f6f2e9', 0, 0, 768, 1024);
  rect('#fffaf0', 53, 60, 662, 863);
  line(team.primary, 53, 60, 662, 863, 4);
  line(premium ? foil : team.border, 67, 74, 634, 835, 2);
  if (premium) {
    line(foil, 73, 80, 622, 823, 1);
    for (const [x, y] of [[67, 74], [701, 74], [67, 909], [701, 909]]) {
      rect(foil, x - 4, y - 4, 8, 8);
    }
  }
  text(`KPL / ${number(card.serial)}`, 87, 124, 28, team.text, { weight: 650 });
  rect(team.primary, 581, 90, 100, 48);
  text(card.rarity, 598, 124, 30, '#fffaf0', { weight: 700 });
  ctx.imageSmoothingEnabled = false;
  const artX = 87;
  const artY = 151;
  const artWidth = 594;
  const artHeight = art.sprite ? artWidth / sceneLayout.ratio : 510;
  if (art.sprite) {
    const scale = Math.max(artWidth / arena.naturalWidth, artHeight / arena.naturalHeight);
    const cropWidth = artWidth / scale;
    const cropHeight = artHeight / scale;
    ctx.drawImage(arena, (arena.naturalWidth - cropWidth) / 2, (arena.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, artX, artY, artWidth, artHeight);
    const center = artX + artWidth * sceneLayout.x;
    const feet = artY + artHeight * sceneLayout.y;
    const height = artHeight * art.sprite.height;
    const width = height * art.sprite.aspect;
    ctx.fillStyle = 'rgba(85, 72, 54, .28)';
    ctx.beginPath();
    ctx.ellipse(center, feet, artWidth * .05, artHeight * .015, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.drawImage(image, Math.round(center - width * art.sprite.anchorX), Math.round(feet - height * art.sprite.anchorY),
      Math.round(width), Math.round(height));
  } else {
    ctx.drawImage(arena, artX, artY, artWidth, artHeight);
    ctx.drawImage(image, 252, 278, 264, 352);
  }
  line(team.border, artX, artY, artWidth, artHeight);
  ctx.drawImage(club, 607, 177, 51, 51);
  const titleY = art.sprite ? 625 : 765;
  text(card.name, 87, titleY, 72, team.text, { serif: true, weight: 700, width: 400 });
  text(stars[card.rarity], 515, titleY - 16, 26, premium ? foil : team.primary, { width: 165 });
  text(team.name, 89, titleY + 54, 33, team.text, { weight: 650, width: 590 });
  text(`${card.season} · ${card.lane}`, 89, titleY + 101, 27, team.text, { width: 590 });
  if (premium && art.sprite && card.honors.length) {
    rect(team.background, 87, 745, 594, 57);
    rect(foil, 87, 745, 3, 57);
    text(card.honors.join(' · '), 105, 782, 25, team.text, { weight: 650, width: 555 });
  }
  if (art.name) {
    rect(team.border, 89, 814, 590, 1);
    text(`${art.context}取材 · ${art.name}`, 89, 857, 25, team.text, { width: 590 });
  }
  text('赛场卡册  /  KPL GAME', 55, 971, 25, '#4b4b40', { weight: 650 });
  text('非官方粉丝游戏', 550, 971, 21, '#666054');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成 PNG')), 'image/png'));
}
