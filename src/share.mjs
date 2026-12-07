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
  const image = new Image();
  const club = new Image();
  const arena = new Image();
  image.src = new URL('../' + card.portrait, import.meta.url).href;
  club.src = new URL('../' + team.badge, import.meta.url).href;
  arena.src = new URL(`../assets/scenes/${card.team}.png`, import.meta.url).href;
  await Promise.all([image.decode(), club.decode(), arena.decode()]);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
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
  line(card.rarity === 'UR' ? '#b28647' : team.border, 67, 74, 634, 835, 2);
  text(`KPL / ${number(card.serial)}`, 87, 124, 28, team.text, { weight: 650 });
  rect(team.primary, 581, 90, 100, 48);
  text(card.rarity, 598, 124, 30, '#fffaf0', { weight: 700 });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(arena, 87, 151, 594, 510);
  ctx.drawImage(image, 252, 278, 264, 352);
  line(team.border, 87, 151, 594, 510);
  ctx.drawImage(club, 607, 177, 51, 51);
  text(card.name, 87, 765, 72, team.text, { serif: true, weight: 700, width: 400 });
  text(stars[card.rarity], 515, 749, 26, team.primary, { width: 165 });
  text(team.name, 89, 819, 33, team.text, { weight: 650, width: 590 });
  text(`${card.season} · ${card.lane}`, 89, 866, 27, team.text, { width: 590 });
  text('赛场卡册  /  KPL GAME', 55, 971, 25, '#4b4b40', { weight: 650 });
  text('非官方粉丝游戏', 550, 971, 21, '#666054');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成 PNG')), 'image/png'));
}
