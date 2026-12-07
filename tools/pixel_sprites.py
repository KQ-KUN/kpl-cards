"""Draw original 24 × 32 player sprites and miniature arena scenes."""
from PIL import Image, ImageColor, ImageDraw

INK = '#252637'
PAPER = '#fff5db'

# Hair rows are drawn at the native pixel size. H marks the main highlight.
HAIR = {
    'bowl': [
        '....XXXXX....', '..XXHHHHXXX..', '.XHHHXXXXXXX.', 'XXXXXXXXXXXXX',
        'XXXXXXXXXXXXX', 'XXXX.XXX.XXXX', 'XX....X....XX',
    ],
    'feather': [
        '....XXXXXX...', '...XXHHXXXX..', '.XXHHHHXXXXX.', 'XXHXXX.XXXXXX',
        'XXXXX....XXXX', 'XXX..X.....XX', 'XX.........XX',
    ],
    'split': [
        '...XX.XXXX...', '..XHHXHHHXX..', '.XHHX.XXXHXX.', 'XXXX...XXXXXX',
        'XXX.....XXXXX', 'XX.......XXXX', 'X..........XX',
    ],
    'part': [
        '...XXXXXX....', '..XHHHHXXXX..', '.XHHHH.XXXXX.', 'XXHHH...XXXXX',
        'XXXX.X....XXX', 'XX...X.....XX', 'X..........XX',
    ],
    'tuft': [
        '...XX.X......', '..XXHXXXXXX..', 'XXHHHHXXXXXX.', '.XXHHXXXXXXX.',
        'XXXXXXX.XXXXX', 'XX..X.....XXX', 'X..........XX',
    ],
    'crop': [
        '...XXXXXXX...', '..XXHHHHXXX..', '.XHXXXXXXHXX.', 'XXXXXXXXXXXXX',
        'XX.........XX', 'X...........X',
    ],
    'shag': [
        '...X.XXX.....', '.XXXHHHXXX...', 'XXHHXXXXHXXX.', 'XXXXXXXXXXXXX',
        '.XXXXX..XXXXX', 'XX.XX....XXXX', '.X...X.....XX',
    ],
    'round': [
        '....XXXXX....', '..XXHHHHXXX..', '.XHHXXXXXXXX.', 'XXXHHXXXXXXXX',
        'XXX.XXXXX.XXX', 'XX...XXX...XX', 'XX.........XX',
    ],
}


def blend(a, b, weight):
    a, b = (ImageColor.getrgb(c) if isinstance(c, str) else c for c in (a, b))
    return tuple(round(x + (y - x) * weight) for x, y in zip(a, b))


def make_sprite(profile, team):
    im = Image.new('RGBA', (24, 32))
    draw = ImageDraw.Draw(im)
    skin = profile['skin']
    skin_shade = blend(skin, '#a14d56', .36)
    skin_light = blend(skin, PAPER, .42)
    hair = profile['hairColor']
    hair_light = blend(hair, '#dcac83', .26)
    primary = team['primary']
    light = blend(primary, team['secondary'], .78)
    shade = blend(primary, INK, .48)
    broad = profile.get('broad', False)
    left, right = (5, 18) if broad else (6, 17)
    pose = profile['pose']

    # Draw shoes, trousers and separate hands before the jersey silhouette.
    draw.polygon([(7,20),(17,20),(17,27),(18,29),(18,30),(13,30),(12,28),(11,25),(10,28),(10,30),(5,30),(5,28),(7,26)], INK)
    draw.rectangle((8,22,10,26), '#505570')
    draw.rectangle((13,22,15,26), '#444a63')
    draw.line([(8,23),(8,27)], fill='#68728a')
    draw.line([(15,24),(15,27)], fill='#646b82')
    draw.line([(6,29),(9,29)], fill=PAPER)
    draw.line([(14,29),(17,29)], fill=PAPER)
    if pose == 'wave':
        draw.polygon([(16,16),(18,14),(19,11),(21,10),(22,11),(22,15),(20,18),(18,20),(16,19)], INK)
        draw.rectangle((20,12,21,14), skin)
        draw.line([(17,17),(20,15)], fill=light, width=2)
    elif pose == 'hip':
        draw.polygon([(17,16),(20,17),(21,19),(19,22),(17,22),(16,20),(18,19)], INK)
        draw.line([(19,18),(20,19),(18,21)], fill=skin)
    else:
        draw.rounded_rectangle((right - 1,16,right + 2,23), 1, fill=INK)
        draw.rectangle((right,19,right + 1,22), skin_shade)
    draw.rounded_rectangle((left - 2,16,left + 1,23), 1, fill=INK)
    draw.rectangle((left - 1,19,left,22), skin)
    draw.polygon([(left-1,17),(left+1,15),(9,14),(14,14),(right-1,15),(right+1,17),(right,20),(16,20),(16,23),(7,23),(7,20),(left,20)], primary, outline=INK)
    draw.line([(left,17),(left+2,16),(9,16)], fill=light)
    draw.line([(15,16),(right-1,16),(right,17)], fill=light)
    draw.rectangle((14,18,15,19), PAPER)
    draw.line([(8,21),(15,21),(15,22),(8,22)], fill=shade)
    if profile['kit'] == 'stripe':
        draw.line([(8,17),(8,20)], fill=light)
    elif profile['kit'] == 'wide':
        draw.line([(9,16),(10,17),(12,17),(14,16)], fill=PAPER)
    else:
        draw.line([(9,16),(11,18),(12,18),(14,16)], fill=PAPER)
    if pose == 'fold':
        draw.line([(6,19),(8,21),(13,21),(17,19)], fill=INK, width=2)
        draw.line([(8,20),(12,20),(14,19)], fill=skin)
        draw.line([(13,21),(16,20)], fill=light)

    # Face and accessories are discrete pixels, drawn independently of any photo.
    jaw_left, jaw_right = (6, 17) if broad else (7, 16)
    neck = 15
    draw.rectangle((10,13,13,neck), fill=skin_shade, outline=INK)
    draw.polygon([(6,6),(9,4),(15,4),(18,6),(18,11),(17,12),(17,13),(14,15),(9,15),(6,13),(6,11),(5,10),(5,8)], skin, outline=INK)
    draw.polygon([(jaw_right,8),(17,9),(16,10),(16,12),(14,14),(10,14),(jaw_left,12),(jaw_left,11),(8,12),(10,13),(14,13),(15,11)], skin_shade)
    draw.line([(8,9),(8,10),(9,11)], fill=skin_light)
    for y, row in enumerate(HAIR[profile['hair']], start=2):
        for x, value in enumerate(row, start=5):
            if value == 'X':
                draw.point((x, y), fill=hair)
            elif value == 'H':
                draw.point((x, y), fill=hair_light)
    if profile.get('glasses'):
        draw.rectangle((7,9,10,11), outline=INK)
        draw.rectangle((13,9,16,11), outline=INK)
        draw.line([(10,10),(13,10)], fill=INK)
        draw.point((8,10), fill=skin_light)
        draw.point((14,10), fill=skin_light)
    else:
        draw.point((9,10), fill=INK)
        draw.point((14 if pose != 'hip' else 15,10), fill=INK)
    draw.line([(11,13),(12,13)], fill='#935b57')
    if profile.get('smile'):
        draw.point((13,12), fill=skin_light)
    return im


def make_arena(team):
    im = Image.new('RGB', (88, 64), blend(team['background'], PAPER, .62))
    draw = ImageDraw.Draw(im)
    primary, secondary, back = team['primary'], team['secondary'], team['background']
    stand = blend(secondary, back, .43)
    aisle = blend(primary, back, .79)
    tile = blend(back, '#d7be92', .34)
    draw.rectangle((0,0,87,23), fill=blend(back, '#d5e7df', .42))
    draw.polygon([(0,0),(23,0),(23,3),(65,3),(65,0),(87,0),(87,5),(65,7),(23,7),(0,5)], fill=blend(primary, back, .66))
    draw.line([(3,6),(23,8),(65,8),(84,6)], fill=PAPER)
    for base in [8, 19, 65, 76]:
        draw.rectangle((base,2,base+3,3), PAPER)
    for x, top, size in [(8,11,8),(20,12,7),(62,12,7),(73,11,8)]:
        draw.polygon([(x,top),(x+size,top),(x+size,top+7),(x+size//2,top+10),(x,top+7)], fill=stand)
        draw.line([(x+2,top+3),(x+size-2,top+3)], fill=primary)
    draw.rectangle((31,13,56,23), fill=aisle, outline=stand)
    for start in [34, 42, 50]:
        draw.rectangle((start,17,start+3,19), PAPER)
    draw.polygon([(0,22),(29,24),(29,37),(0,37)], fill=stand)
    draw.polygon([(58,24),(87,22),(87,37),(58,37)], fill=stand)
    for y in range(25, 36, 4):
        for x in [0,3,7,12,17,22,26,59,63,69,74,80,85]:
            draw.rectangle((x,y,x+1,y+1), fill=blend(primary, back, .65 if (x+y)%3 else .85))
        draw.line([(0,y+2),(29,y+2)], fill=aisle)
        draw.line([(58,y+2),(87,y+2)], fill=aisle)
    draw.rectangle((34,24,53,36), fill=blend(primary, back, .57))
    draw.rectangle((38,26,49,37), fill=aisle)
    draw.polygon([(0,38),(27,36),(61,36),(87,38),(87,63),(0,63)], fill=tile)
    draw.polygon([(32,37),(56,37),(78,63),(10,63)], fill=blend(tile, PAPER, .58))
    draw.line([(0,54),(87,54)], fill=blend(primary, tile, .78))
    draw.line([(25,38),(11,62)], fill=PAPER)
    draw.line([(63,38),(77,62)], fill=PAPER)
    draw.ellipse((26,44,62,59), outline=blend(primary, tile, .65))
    draw.rectangle((2,57,8,58), fill=aisle)
    draw.rectangle((79,57,85,58), fill=aisle)
    return im
