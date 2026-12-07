"""Build local-only pixel portraits from the KPL2K photo cache."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
SIZE = 64
NEAREST = Image.Resampling.NEAREST
# Optical centers and collar rows measured on the 128 × 108 cached photographs.
FRAMING = {
    '一诺': (63, 78), 'Fly': (65, 77), '清融': (64, 82),
    '暖阳': (62, 77), 'Cat': (66, 79), '花海': (63, 82),
    '无畏': (64, 81), '小胖': (65, 87), '九尾': (61, 84),
    '钎城': (63, 78), '老帅': (64, 83), '久诚': (63, 80),
    '阿豆': (62, 83), '大帅': (65, 87), '清清': (66, 83),
}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def silhouette(photo):
    alpha = np.array(photo.getchannel('A'))
    if alpha.min() < 250:
        return alpha
    rgb = np.asarray(photo.convert('RGB'))
    light = rgb.min(2) > 222
    _, labels = cv2.connectedComponents(light.astype('uint8'), connectivity=8)
    border = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
    return np.where(np.isin(labels, border[border > 0]), 0, 255).astype('uint8')


def make_portrait(photo, name, team, colors=30):
    center, collar = FRAMING[name]
    rgba = np.array(photo.convert('RGBA'))
    alpha = silhouette(photo)
    # Simplify local shading before palette reduction while retaining hard feature boundaries.
    rgb = cv2.bilateralFilter(rgba[:, :, :3].copy(), 7, 28, 3.3).astype(np.float32)
    y = np.arange(rgb.shape[0])[:, None]
    hsv = cv2.cvtColor(rgb.astype('uint8'), cv2.COLOR_RGB2HSV)
    skin = (hsv[:, :, 0] < 21) & (hsv[:, :, 1] > 48) & (hsv[:, :, 2] > 130)
    neck = (np.abs(np.arange(rgb.shape[1])[None, :] - center) < 20) & (y < collar + 7) & skin
    shirt = np.clip((y - collar) / 14, 0, .83) * (~neck)
    luminance = rgb @ np.array([.2126, .7152, .0722])
    primary = np.array(ImageColor.getrgb(team['primary']))
    highlight = np.array(ImageColor.getrgb(team['background']))
    variation = np.clip((luminance - 28) / 210, 0, 1)[..., None]
    tinted = primary * .59 * (1 - variation) + highlight * variation
    rgb = rgb * (1 - shirt[..., None]) + tinted * shirt[..., None]

    cleaned = Image.fromarray(np.dstack((rgb.round().astype('uint8'), alpha)), 'RGBA')
    left = center - 54
    # Every head uses the same native pixel canvas and nominal lens scale.
    pixel = cleaned.crop((left, 0, left + 108, 108)).resize((SIZE, SIZE), Image.Resampling.BOX)
    rgba = np.array(pixel)
    active = rgba[:, :, 3] >= 114
    subject = rgba[:, :, :3][active]
    if len(subject) < SIZE * 10:
        raise ValueError(f'掩膜有效像素不足: {name}')
    # Learn color swatches only from the foreground so transparent black cannot consume the palette.
    swatch = Image.fromarray(subject[None, :, :], 'RGB').quantize(colors=colors, method=Image.Quantize.MEDIANCUT)
    palette = np.asarray(swatch.getpalette()[:colors * 3], dtype=np.uint8).reshape(1, colors, 3)
    lab_palette = cv2.cvtColor(palette, cv2.COLOR_RGB2LAB).reshape(colors, 3).astype(np.int32)
    lab = cv2.cvtColor(rgba[:, :, :3].copy(), cv2.COLOR_RGB2LAB)[active].astype(np.int32)
    indices = ((lab[:, None, :] - lab_palette[None, :, :]) ** 2).sum(2).argmin(1)
    rgba[active, :3] = palette[0, indices]
    rgba[active, 3] = 255
    rgba[~active] = (0, 0, 0, 0)
    return ImageEnhance.Contrast(Image.fromarray(rgba, 'RGBA')).enhance(1.06)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', nargs='?', type=Path, default=ROOT.parent)
    parser.add_argument('--samples', type=Path)
    args = parser.parse_args()
    source = args.source.resolve()
    icon_root = (source / 'app' / 'assets' / 'player-icons').resolve()
    cache = read_json(source / 'data' / 'processed' / 'player_icon_cache.json')['icons']
    cards = read_json(ROOT / 'data/cards.json')
    teams = read_json(ROOT / 'data/teams.json')
    output = ROOT / 'local-portraits'
    output.mkdir(exist_ok=True)
    findings = {}
    photos = {}
    for card in cards:
        relative = cache[card['playerId']]
        original = (source / 'app' / relative).resolve()
        if not original.is_relative_to(icon_root):
            raise ValueError(f'KPL2K 头像路径越界: {relative}')
        with Image.open(original) as photo:
            copy = photo.convert('RGBA')
        name, team = card['name'], teams[card['team']]
        result = make_portrait(copy, name, team)
        file = Path(card['portrait']).name
        result.save(output / file)
        findings[file] = {'name': name, 'source': relative, 'sha256': sha256(original.read_bytes()).hexdigest()}
        if name in ('一诺', 'Fly', 'Cat') and name not in photos:
            photos[name] = (copy, team)
    (output / 'manifest.json').write_text(json.dumps(findings, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    if args.samples:
        sheet = Image.new('RGB', (696, 560), '#f9f6ef')
        draw = ImageDraw.Draw(sheet)
        headings = ('KPL2K', '18 colors', '30 colors', '40 colors')
        for col, label in enumerate(headings):
            draw.text((col * 174 + 12, 15), label, fill='#26352f')
        for row, (name, (original, team)) in enumerate(photos.items()):
            styles = [original, *(make_portrait(original, name, team, count) for count in (18, 30, 40))]
            for col, image in enumerate(styles):
                x, y = col * 174 + 12, row * 176 + 37
                draw.rectangle((x, y, x + 149, y + 149), fill=team['background'], outline=team['border'])
                image = image.resize((146, 146), NEAREST) if col else image
                sheet.paste(image, (x + (150 - image.width)//2, y + 146 - image.height), image)
        args.samples.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(args.samples)
    print(f'{len(findings)} local portraits, {len({x["source"] for x in findings.values()})} source photos')


if __name__ == '__main__':
    main()
