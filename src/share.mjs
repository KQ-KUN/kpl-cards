import { artFor, sceneLayout } from './art.mjs';
import { featuredHonor, number, stars, themeFor } from './render.mjs';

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
  const foil = card.rarity === 'UR' ? '#775020' : '#3e5c6a';
  const foilPaper = card.rarity === 'UR' ? '#f6e8bb' : '#ebf0ef';
  const rect = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const line = (color, x, y, w, h, width = 2) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(x, y, w, h); };
  const text = (value, x, y, size, color, { weight = 500, width } = {}) => {
    ctx.font = `${weight} ${size}px system-ui, Microsoft YaHei, sans-serif`;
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
  text('KPL  赛季收藏', 87, 124, 28, team.text, { weight: 800 });
  rect(premium ? foilPaper : team.primary, 581, 90, 100, 48);
  if (premium) line(foil, 581, 90, 100, 48);
  text(card.rarity, 598, 124, 30, premium ? foil : '#fffaf0', { weight: 750 });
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
  const titleY = art.sprite ? 583 : 719;
  text(card.name, 87, titleY, art.sprite ? 79 : 64, team.text, { weight: 850, width: 409 });
  ctx.textAlign = 'right';
  text(stars[card.rarity], 679, titleY - 12, 29, premium ? foil : team.primary, { width: 165 });
  ctx.textAlign = 'left';
  const honor = featuredHonor(card);
  if (honor && art.sprite) {
    rect(foil, 87, 617, 4, 30);
    text(honor, 102, 643, 27, foil, { weight: 700, width: 577 });
  }
  rect(team.primary, 87, 724, 594, 83);
  ctx.save();
  ctx.beginPath();
  ctx.rect(87, 724, 594, 83);
  ctx.clip();
  ctx.transform(1, 0, -.43, 1, 0, 0);
  rect('#ffffff1d', 840, 724, 18, 83);
  rect('#ffffff16', 873, 724, 21, 83);
  ctx.restore();
  text(team.name, 105, 775, 35, '#fff', { weight: 800, width: 411 });
  ctx.textAlign = 'right';
  text(card.lane, 661, 774, 28, '#fff', { weight: 650, width: 128 });
  text(`NO. ${number(card.serial)}`, 679, 862, 26, team.text, { weight: 720, width: 132 });
  ctx.textAlign = 'left';
  text(card.season, 89, 862, 28, team.text, { weight: 620, width: 438 });
  text('赛场卡册  /  KPL GAME', 55, 971, 25, '#4b4b40', { weight: 650 });
  text('非官方粉丝游戏', 550, 971, 21, '#666054');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成 PNG')), 'image/png'));
}
