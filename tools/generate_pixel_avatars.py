"""Draw transparent, original pixel busts from hand-authored feature profiles.

Run with Python and Pillow from any directory. Use --samples for a comparison sheet.
"""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageColor, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
NEAREST = Image.Resampling.NEAREST
INK = '#332a2b'
PAPER = '#fff1d8'

FRINGE = {
    'sweep': [(17,25),(20,20),(20,15),(27,13),(31,11),(36,11),(43,14),(48,19),(48,28),(45,32),(43,26),(41,25),(40,20),(36,18),(32,19),(26,24),(21,26),(20,32),(17,32)],
    'brush': [(17,26),(17,18),(20,18),(20,14),(24,14),(24,11),(29,11),(30,9),(37,9),(37,11),(44,11),(44,14),(49,17),(49,29),(46,32),(44,27),(44,22),(41,20),(37,21),(33,18),(28,21),(22,21),(21,29),(18,31)],
    'split': [(17,28),(16,20),(20,13),(27,10),(34,10),(36,12),(42,12),(48,17),(49,23),(47,31),(44,28),(42,23),(39,21),(36,16),(34,17),(31,22),(27,24),(22,28),(20,32),(17,32)],
    'fringe': [(17,28),(17,19),(20,14),(24,12),(30,10),(38,10),(44,12),(49,17),(49,27),(46,33),(43,27),(39,26),(36,28),(33,25),(29,28),(25,25),(21,27),(20,32),(17,33)],
    'cropped': [(17,26),(17,20),(19,16),(23,12),(28,11),(38,11),(44,14),(47,18),(48,25),(45,29),(43,21),(39,19),(34,20),(30,18),(25,20),(22,19),(20,27),(18,30)],
    'round': [(16,26),(17,19),(20,14),(25,11),(32,10),(38,11),(44,12),(48,17),(50,23),(48,29),(45,33),(43,26),(38,27),(34,25),(31,26),(26,25),(21,27),(20,33),(17,33)],
    'side': [(17,25),(17,17),(21,13),(26,12),(28,10),(34,10),(42,12),(47,16),(48,22),(46,31),(43,28),(43,24),(40,24),(34,22),(29,19),(26,18),(23,22),(21,28),(20,31),(17,31)],
    'wave': [(16,30),(15,22),(17,17),(20,16),(20,13),(24,11),(31,11),(33,9),(38,10),(40,12),(46,13),(49,17),(49,25),(46,32),(43,27),(41,23),(37,23),(33,20),(29,21),(27,25),(22,26),(20,32),(17,33)],
}

STREAKS = {
    'sweep': [(21,21),(27,16),(35,13),(41,15),(35,15),(29,19)],
    'brush': [(21,17),(27,13),(34,11),(41,12),(44,16),(38,14),(32,15),(27,16)],
    'split': [(20,21),(24,14),(33,12),(30,16),(26,19),(23,23)],
    'fringe': [(21,19),(25,15),(31,13),(40,13),(45,16),(40,17),(36,16),(31,18),(26,18),(24,21)],
    'cropped': [(21,17),(25,14),(30,13),(38,13),(43,16),(36,15),(31,16),(25,16)],
    'round': [(20,20),(23,16),(29,13),(37,13),(43,15),(45,20),(40,17),(33,18),(29,17),(24,19)],
    'side': [(20,18),(24,14),(30,12),(35,13),(43,15),(44,19),(39,17),(34,17),(29,15),(25,17)],
    'wave': [(17,22),(21,16),(26,13),(30,14),(28,17),(24,18),(21,22),(21,25)],
}


def color_mix(a, b, weight):
    a = ImageColor.getrgb(a) if isinstance(a, str) else a
    b = ImageColor.getrgb(b) if isinstance(b, str) else b
    return tuple(round(x * (1 - weight) + y * weight) for x, y in zip(a, b))


def portrait(profile, team):
    im = Image.new('RGBA', (64, 64))
    d = ImageDraw.Draw(im)
    skin, hair = profile['skin'], profile['hairColor']
    shadow = color_mix(skin, '#a4534b', .32)
    light = color_mix(skin, '#ffe4c4', .50)
    blush = color_mix(skin, '#b95b55', .24)
    base, accent = team['primary'], team['secondary']
    uniform_dark = color_mix(base, INK, .37)
    jaw, y = profile['jaw'], profile['height']
    left, right = 32 - jaw, 32 + jaw
    d.polygon([(4,63),(6,57),(10,53),(21,50),(26,46),(39,46),(43,50),(54,53),(60,57),(61,63)], INK)
    d.polygon([(7,63),(8,58),(13,54),(25,50),(39,50),(53,54),(58,58),(59,63)], base)
    d.polygon([(7,63),(9,57),(16,54),(16,63)], uniform_dark)
    d.polygon([(46,52),(55,55),(58,58),(59,63),(51,63)], uniform_dark)
    d.polygon([(25,45),(39,45),(40,51),(35,55),(29,55),(24,51)], INK)
    d.polygon([(26,45),(38,45),(38,51),(34,54),(30,54),(26,51)], shadow)
    d.polygon([(26,50),(32,52),(37,50),(35,53),(31,53)], skin)
    for line in [[(13,55),(22,52),(26,52)],[(41,52),(47,53),(53,56)]]:
        d.line(line, fill=accent, width=2)
    if profile['kit'] == 'v':
        d.line([(24,53),(31,59),(33,59),(41,53)], fill=PAPER, width=2)
    elif profile['kit'] == 'stripe':
        d.polygon([(18,54),(21,53),(24,63),(20,63)], accent)
        d.polygon([(43,53),(46,54),(44,63),(40,63)], accent)
    else:
        d.line([(25,53),(29,57),(35,57),(39,53)], fill=accent, width=2)
    d.rectangle((45,58,48,60), fill=PAPER)
    d.point((46,61), fill=PAPER)

    # Ear and face silhouettes intentionally snap to the native pixel grid.
    d.rounded_rectangle((left-2,28+y,right+2,39+y), 3, fill=INK)
    d.rectangle((left-1,31+y,right+1,37+y), fill=shadow)
    face = [(left,23),(left+4,17),(26,14),(39,14),(right-3,18),(right,24),(right,37+y),(right-3,43+y),(38,48+y),(27,48+y),(left+4,44+y),(left,39+y)]
    d.polygon(face, skin, outline=INK, width=2)
    d.polygon([(34,20),(right-3,23),(right-2,39+y),(right-5,43+y),(38,46+y),(31,46+y),(36,43+y),(40,42+y),(42,36+y),(41,26+y)], shadow)
    d.polygon([(left+4,27+y),(28,22+y),(32,22+y),(31,27+y),(26,28+y),(25,34+y),(22,36+y),(left+3,35+y)], light)
    d.polygon([(left+3,38+y),(left+7,38+y),(left+7,40+y),(left+4,40+y)], blush)
    d.line([(38,38+y),(41,38+y)], fill=blush, width=2)
    d.line([(32,33+y),(31,37+y),(33,37+y)], fill=shadow)
    eyes = profile['eyes']
    d.line([(23,29+y),(27,28+y),(29,29+y)], fill=hair)
    d.line([(35,29+y),(40,28+y),(42,29+y)], fill=hair)
    d.line([(24,32+y),(28,32+y)], fill=INK)
    d.line([(36,32+y),(41,32+y)], fill=INK)
    d.point((26,33+y), fill=INK)
    d.point((38,33+y), fill=INK)
    if eyes == 'round':
        d.point((26,34+y), fill=INK)
        d.point((38,34+y), fill=INK)
    if eyes == 'soft':
        d.point((24,33+y), fill=INK)
        d.point((41,33+y), fill=INK)
    d.line([(31,42+y),(35,42+y)], fill='#9c5d51')
    if profile['mouth'] == 'smile':
        d.line([(29,41+y),(31,42+y),(35,42+y),(37,41+y)], fill='#90534a')
        d.line([(31,41+y),(34,41+y)], fill=PAPER)
    fringe = profile['hair']
    d.polygon(FRINGE[fringe], fill=hair, outline=INK)
    sheen = color_mix(hair, '#d7a488', .23)
    d.polygon(STREAKS[fringe], fill=sheen)
    d.line([(23,18),(26,16),(29,15)], fill=color_mix(hair, '#d7a488', .42))
    d.line([(44,20),(46,23),(46,26)], fill=color_mix(hair, '#ab8377', .16))
    if profile.get('glasses'):
        d.rounded_rectangle((21,30+y,30,35+y), 1, outline=INK)
        d.rounded_rectangle((35,30+y,44,35+y), 1, outline=INK)
        d.line([(30,32+y),(35,32+y)], fill=INK)
        d.point((22,31+y), fill='#fff2db')
        d.point((36,31+y), fill='#fff2db')
    return im


def pack_icons(target):
    im = Image.new('RGBA', (64, 64))
    d = ImageDraw.Draw(im)
    d.polygon([(18,12),(46,12),(46,15),(56,15),(56,29),(51,35),(44,35),(38,41),(35,41),(35,48),(40,48),(43,51),(43,55),(21,55),(21,51),(24,48),(29,48),(29,41),(26,41),(20,35),(13,35),(8,29),(8,15),(18,15)], '#a87742')
    d.polygon([(20,13),(44,13),(44,15),(53,15),(53,27),(48,32),(43,32),(39,38),(34,40),(34,49),(39,49),(41,53),(23,53),(25,49),(30,49),(30,40),(25,38),(21,32),(16,32),(11,27),(11,15),(20,15)], '#e3b976')
    d.polygon([(20,16),(43,16),(43,27),(38,35),(34,37),(28,37),(23,33),(20,27)], '#f5d9a1')
    d.polygon([(23,16),(28,16),(28,31),(30,35),(27,35),(23,31)], '#ffedc1')
    d.polygon([(38,16),(43,16),(43,27),(39,33),(36,35),(38,30)], '#d69b58')
    d.polygon([(14,18),(18,18),(18,27),(20,30),(16,28),(14,25)], '#28485b')
    d.polygon([(46,18),(50,18),(50,25),(48,28),(44,30),(46,27)], '#28485b')
    d.rectangle((30,40,31,48), fill='#f6dca6')
    d.line([(25,50),(39,50)], fill='#ffebbd', width=1)
    for x, y in [(7,7),(53,7),(48,45),(12,43),(18,4),(57,39)]:
        d.line((x-2,y,x+2,y), fill='#e7cf94')
        d.line((x,y-2,x,y+2), fill='#e7cf94')
    im.save(target / 'cup.png')
    marks = {
        'star': [(32,8),(37,23),(54,23),(41,34),(46,51),(32,41),(17,51),(23,34),(10,23),(27,23)],
        'flag': [(16,10),(47,10),(52,15),(52,35),(21,35),(21,54),(16,54)],
        'lanes': [(10,45),(21,45),(21,33),(31,33),(31,22),(42,22),(42,11),(54,11),(54,22),(44,22),(44,34),(33,34),(33,45),(22,45),(22,55),(10,55)],
    }
    for name, points in marks.items():
        im = Image.new('RGBA', (64, 64))
        d = ImageDraw.Draw(im)
        d.polygon(points, fill='#f4dfac', outline='#aa7850', width=2)
        d.line([points[0], points[1], points[2]], fill='#fff1cc', width=2)
        im.save(target / f'{name}.png')


def club_badges(teams, target):
    """Make club-colored collection stamps from original geometric motifs."""
    motifs = {
        'ag': [(4,10),(7,5),(9,5),(11,10),(9,10),(8,7),(6,10)],
        'cq': [(4,6),(5,6),(7,9),(8,7),(9,9),(11,6),(12,6),(10,11),(6,11)],
        'es': [(8,4),(9,7),(12,8),(9,9),(8,12),(7,9),(4,8),(7,7)],
        'wb': [(4,6),(6,6),(6,7),(8,9),(10,7),(10,6),(12,6),(12,8),(8,12),(4,8)],
        'ts': [(4,6),(12,6),(12,8),(9,8),(9,12),(7,12),(7,8),(4,8)],
        'tt': [(4,6),(12,6),(12,7),(8,11),(5,11),(7,9),(4,9)],
        'lg': [(5,5),(7,5),(7,9),(11,9),(11,11),(5,11)],
        'he': [(4,5),(6,5),(6,7),(10,7),(10,5),(12,5),(12,11),(10,11),(10,9),(6,9),(6,11),(4,11)],
        'rw': [(4,6),(7,6),(7,5),(9,5),(9,6),(12,6),(12,9),(8,12),(4,9)],
        'dy': [(5,5),(9,5),(12,8),(9,11),(5,11),(7,8)],
        'dr': [(4,7),(8,4),(12,7),(10,7),(10,10),(8,12),(6,10),(6,7)],
    }
    for team in teams.values():
        for mark in {team['mark'], *(period['mark'] for period in team['periods'].values() if 'mark' in period)}:
            im = Image.new('RGBA', (17, 17))
            d = ImageDraw.Draw(im)
            d.polygon([(2,1),(14,1),(14,3),(16,3),(16,11),(12,15),(8,16),(4,15),(0,11),(0,3),(2,3)],
                      fill=team['primary'], outline=team['text'])
            d.polygon(motifs[mark], fill='#fff5df')
            im.save(target / f'{mark}.png')


def write_samples(profiles, teams, target):
    slugs = [('yinuo', '10027'), ('fly', '10001'), ('cat', '10031')]
    sheet = Image.new('RGB', (660, 576), '#f5eee1')
    d = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=18)
    for col, (label, size, colors) in enumerate([('A  32px / 6 colors', 32, 6), ('B  48px / 12 colors', 48, 12), ('C  64px / full palette', 64, 0)]):
        d.text((col*220+15, 13), label, fill=INK, font=font)
        for row, (slug, team) in enumerate(slugs):
            img = portrait(profiles[slug], teams[team]).resize((size, size), NEAREST)
            if colors:
                mask = img.getchannel('A')
                img = img.convert('RGB').quantize(colors=colors).convert('RGBA')
                img.putalpha(mask)
            img = img.resize((156, 156), NEAREST)
            x, y = col*220+30, row*171+41
            d.rectangle((x,y,x+155,y+155), fill=teams[team]['background'], outline=teams[team]['border'])
            sheet.paste(img, (x,y), img)
    sheet.save(target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--samples', type=Path)
    args = parser.parse_args()
    read = lambda file: json.loads((ROOT / file).read_text(encoding='utf-8'))
    profiles, teams, cards = read('tools/portraits.json'), read('data/teams.json'), read('data/cards.json')
    for card in cards:
        output = ROOT / card['portrait']
        output.parent.mkdir(parents=True, exist_ok=True)
        profile = profiles[output.stem.rsplit('-', 1)[0]]
        portrait(profile, teams[card['team']]).save(output)
    art = ROOT / 'assets/pack'
    art.mkdir(parents=True, exist_ok=True)
    pack_icons(art)
    badges = ROOT / 'assets/teams'
    badges.mkdir(parents=True, exist_ok=True)
    club_badges(teams, badges)
    if args.samples:
        args.samples.parent.mkdir(parents=True, exist_ok=True)
        write_samples(profiles, teams, args.samples)


if __name__ == '__main__':
    main()
