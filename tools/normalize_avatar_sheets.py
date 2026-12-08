"""Build private photo-reference boards or export approved transparent sprites."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def export_reference_boards(directory, photos, references, orders):
    directory.mkdir(parents=True, exist_ok=True)
    font = ImageFont.load_default(size=26)
    for number, order in enumerate(orders, 1):
        board = Image.new("RGB", (240 * len(order), 268), "#f5eee2")
        labels = ImageDraw.Draw(board)
        for column, key in enumerate(order):
            image = Image.open(photos / references[key + ".png"]["source"]).convert("RGBA")
            image.thumbnail((216, 218), Image.Resampling.LANCZOS)
            board.paste(image, (column * 240 + (240 - image.width) // 2, (223 - image.height) // 2), image)
            labels.text((column * 240 + 120, 244), str(column + 1), font=font, fill="black", anchor="mm")
        board.save(directory / f"board-{number}.png")


def normalize(image):
    if "A" not in image.getbands():
        raise ValueError("Sheet has no alpha channel")
    image = image.convert("RGBA")
    mask = image.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
    bounds = mask.getbbox()
    if not bounds or bounds[0] == 0 or bounds[2] == image.width or bounds[3] == image.height:
        raise ValueError(f"Empty or clipped sprite in cell {bounds}")
    image.putalpha(mask)
    image = image.crop(bounds)
    width = round(image.width * 32 / image.height)
    if not 12 <= width <= 32:
        raise ValueError(f"Unexpected sprite proportion: {image.size}")
    sprite = image.resize((width, 32), Image.Resampling.NEAREST)
    canvas = Image.new("RGBA", (36, 36))
    canvas.paste(sprite, ((36 - width) // 2, 2))
    return canvas


def export_sprites(directory, orders):
    art_path = ROOT / "data/art.json"
    art = load_json(art_path)
    cards = load_json(ROOT / "data/cards.json")
    keep = {"yinuo-10027": "yinuo", "fly-10001": "fly", "cat-10031": "cat"}
    sprites = {key: normalize(Image.open(ROOT / "assets/illustrations" / f"{name}.png")) for key, name in keep.items()}
    for number, order in enumerate(orders, 1):
        sheet = Image.open(directory / f"sheet-{number}.png")
        for column, key in enumerate(order):
            left = sheet.width * column // len(order)
            right = sheet.width * (column + 1) // len(order)
            sprites[key] = normalize(sheet.crop((left, 0, right, sheet.height)))

    if set(sprites) != {Path(card["portrait"]).stem for card in cards}:
        raise ValueError("Sprite keys do not match the card catalog")
    output = ROOT / "assets/sprites-v02"
    output.mkdir(exist_ok=True)
    for card in cards:
        key = Path(card["portrait"]).stem
        image = sprites[key]
        path = output / f"{key}.png"
        image.save(path, optimize=True)
        entry = art["cards"].setdefault(card["id"], {"scene": "arena"})
        entry["portrait"] = path.relative_to(ROOT).as_posix()
        entry["box"] = [*image.size, *image.getchannel("A").getbbox()]

    art_path.write_text(json.dumps(art, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {len(sprites)} transparent 36 x 36 sprites")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Private directory for numbered boards or approved sheets")
    parser.add_argument("--references", type=Path, help="Optional local KPL2K photos manifest to prepare numbered boards")
    parser.add_argument("--photo-root", type=Path, default=ROOT.parent / "app")
    args = parser.parse_args()
    orders = load_json(ROOT / "tools/avatar-sheet-order.json")
    if args.references:
        export_reference_boards(args.directory, args.photo_root, load_json(args.references), orders)
    else:
        export_sprites(args.directory, orders)
