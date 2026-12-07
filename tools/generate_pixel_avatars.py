"""Draw original full-body player sprites and card art from hand-authored profiles.

Run with Python and Pillow from any directory. Use --samples for a sprite sheet.
"""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

from pixel_sprites import INK, make_arena, make_sprite

ROOT = Path(__file__).resolve().parents[1]
NEAREST = Image.Resampling.NEAREST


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
    entries = [
        ('yinuo', '10027', 'YINUO'), ('fly', '10001', 'FLY'),
        ('cat', '10031', 'CAT'), ('jiuwei', '10017', 'JIUWEI'),
        ('xiaopang', '10001', 'XIAOPANG'), ('nuanyang', '10003', 'NUANYANG'),
    ]
    sheet = Image.new('RGB', (840, 450), '#f6f1e7')
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=17)
    for i, (slug, team_id, text) in enumerate(entries):
        x, y = i % 3 * 280 + 8, i // 3 * 220 + 11
        team = teams[team_id]
        image = make_arena(team).resize((264, 192), NEAREST)
        sprite = make_sprite(profiles[slug], team).resize((84, 112), NEAREST)
        image.paste(sprite, (90, 63), sprite)
        sheet.paste(image, (x, y))
        draw.text((x + 10, y + 194), text, fill=INK, font=font)
    target.parent.mkdir(parents=True, exist_ok=True)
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
        make_sprite(profile, teams[card['team']]).save(output)
    scenes = ROOT / 'assets/scenes'
    scenes.mkdir(parents=True, exist_ok=True)
    for team_id, theme in teams.items():
        make_arena(theme).save(scenes / f'{team_id}.png')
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
