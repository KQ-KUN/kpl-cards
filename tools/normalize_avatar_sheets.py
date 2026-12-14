"""Build private photo-reference boards or export approved transparent sprites."""

import argparse
from collections import deque
import csv
from hashlib import sha256
from io import BytesIO
import json
import os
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


def sheet_cells(sheet, count):
    if "A" in sheet.getbands():
        mask = sheet.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
        occupied = [x for x in range(sheet.width) if mask.crop((x, 0, x + 1, sheet.height)).getbbox()]
        groups = []
        for x in occupied:
            if not groups or groups[-1][1] != x:
                groups.append([x, x + 1])
            else:
                groups[-1][1] += 1
        if len(groups) == count and groups[0][0] > 0 and groups[-1][1] < sheet.width:
            cuts = [0, *((left[1] + right[0]) // 2 for left, right in zip(groups, groups[1:])), sheet.width]
            return list(zip(cuts, cuts[1:]))
    cuts = [sheet.width * slot // count for slot in range(count + 1)]
    return list(zip(cuts, cuts[1:]))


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


def check_sprite(image):
    alpha = image.getchannel("A")
    bounds = alpha.getbbox()
    if image.size != (36, 36) or not bounds or bounds[1:4:2] != (2, 34):
        raise ValueError("Sprite must fit 36×36 with exactly 32 pixels of effective height")
    points = {(x, y) for x in range(image.width) for y in range(image.height)
              if alpha.getpixel((x, y)) == 255}
    if not points or set(alpha.tobytes()) != {0, 255}:
        raise ValueError("Sprite alpha must contain transparent and fully opaque pixels")
    total = len(points)
    largest = 0
    while points:
        pending = deque([points.pop()])
        size = 0
        while pending:
            x, y = pending.pop()
            size += 1
            for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, 1), (1, -1), (-1, -1)):
                neighbor = (x + dx, y + dy)
                if neighbor in points:
                    points.remove(neighbor)
                    pending.append(neighbor)
        largest = max(largest, size)
    if largest < total * .98:
        raise ValueError("Detached pixels or more than one subject in the cell")
    return [*image.size, *bounds]


def review_board(path, sprites, columns=6):
    default_font = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/msyh.ttc"
    font_path = Path(os.environ.get("CARDS_REVIEW_FONT", default_font))
    if not font_path.is_file():
        raise ValueError("Set CARDS_REVIEW_FONT to a font with Chinese glyphs")
    name_font = ImageFont.truetype(str(font_path), 24)
    team_font = ImageFont.truetype(str(font_path), 14)
    columns = min(columns, len(sprites))
    rows = (len(sprites) + columns - 1) // columns
    board = Image.new("RGB", (176 * columns, 224 * rows), "#f8f1e5")
    draw = ImageDraw.Draw(board)
    for slot, (row, image) in enumerate(sprites):
        x, y = (slot % columns) * 176, (slot // columns) * 224
        thumb = image.resize((144, 144), Image.Resampling.NEAREST)
        board.paste(thumb, (x + 16, y + 8), thumb)
        draw.text((x + 88, y + 154), row["player"], fill="#31251e", font=name_font, anchor="mt")
        draw.text((x + 88, y + 185), row["historicalTeam"], fill="#654e38", font=team_font, anchor="mt")
        draw.text((x + 88, y + 207), row["seasonId"], fill="#654e38", font=team_font, anchor="mt")
    board.save(path, optimize=True)


def export_library_overview(path):
    index = load_json(ROOT / "avatar-library/sprites.json")
    sprites = []
    for item in index:
        file = ROOT / item["asset"]
        with Image.open(file) as image:
            if check_sprite(image) != item["box"] or sha256(file.read_bytes()).hexdigest() != item["sha256"]:
                raise ValueError(f"File differs from its production index: {item['key']}")
            sprites.append(({"player": item["name"], "historicalTeam": item["team"],
                             "seasonId": item["seasonId"]}, image.copy()))
    path.parent.mkdir(parents=True, exist_ok=True)
    review_board(path, sprites)


def stage_v10(directory, sheet_path, batch, permission, skip, revision):
    directory = directory.resolve()
    library = ROOT / "avatar-library"
    config = load_json(ROOT / "tools/v10-avatar-batches.json")
    held = config.get("reviewHolds", {}).get(batch, {})
    reference_file = directory / "reference.json"
    references = load_json(reference_file) if reference_file.is_file() else {}
    index_path = library / "sprites.json"
    index = {row["key"]: row for row in load_json(index_path)}
    with (library / "versions.csv").open(encoding="utf-8-sig", newline="") as file:
        candidates = {row["key"]: row for row in csv.DictReader(file)}
    slots = load_json(library / "inventory.json")["batches"][batch]
    sprites, issues, staged, sample = [], [], [], []
    output = library / "sprites" if permission else directory / "sprites"
    output.mkdir(parents=True, exist_ok=True)
    with Image.open(sheet_path) as sheet:
        for slot, (left, right) in zip(slots, sheet_cells(sheet, len(slots)), strict=True):
            key = slot["key"]
            row = candidates[key]
            if row["player"] in skip:
                continue
            hold_message = held.get(row["player"])
            if permission and hold_message:
                issues.append({"key": key, "reason": hold_message})
                continue
            try:
                cell = sheet.crop((left, 0, right, sheet.height))
                image = normalize(cell)
                bounds = check_sprite(image)
                payload = BytesIO()
                image.save(payload, format="PNG", optimize=True)
                content = payload.getvalue()
                previous = index.get(key, {})
                suffix = f"-{batch}" if revision and previous else ""
                path = output / f"{key}{suffix}.png"
                if path.exists() and path.read_bytes() != content:
                    raise ValueError("Existing sprite differs. Use an explicitly reviewed edition key")
                if permission and previous and previous["sha256"] != sha256(content).hexdigest() and (
                    not revision or previous["review"] != "pending_visual_review"
                ):
                    raise ValueError("Index already records different image bytes")
            except ValueError as error:
                issues.append({"key": key, "reason": str(error)})
                continue
            sprites.append((row, image))
            staged.append((path, content))
            reference = references.get(key + ".png", {})
            metadata = {"key": key, "playerId": row["playerId"], "name": row["player"], "seasonId": row["seasonId"],
                              "teamId": row["teamId"], "team": row["historicalTeam"],
                              "photoSource": reference.get("url", row["photoSource"]),
                              "photoReferenceType": reference.get("referenceType", "cached_identity_reference"),
                              "photoLocal": row["photoLocal"], "permission": permission or "local_review",
                              "photoLicense": "not_documented", "batch": batch, "season": row["season"],
                              "lane": row["role"], "games": row["games"], "rarity": row.get("candidateRarity", ""),
                              "uniformEvidence": config.get("uniformEvidence", {}).get(f"{row['seasonId']}/{row['teamId']}", "") or
                              (reference.get("url", "") if reference.get("referenceType") == "official_season_reference" else ""),
                              "asset": path.relative_to(ROOT).as_posix(),
                              "sha256": sha256(content).hexdigest(), "box": bounds, "review": "pending_visual_review"}
            sample.append(metadata)
            if hold_message:
                issues.append({"key": key, "reason": hold_message})
            if permission:
                index[key] = metadata if revision else {**metadata, **previous}
    for path, content in staged:
        if not path.exists():
            with path.open("xb") as file:
                file.write(content)
    if permission:
        candidate_index = json.dumps(list(index.values()), ensure_ascii=False, indent=2) + "\n"
        if candidate_index != index_path.read_text(encoding="utf-8"):
            replacement = index_path.with_suffix(".next")
            replacement.write_text(candidate_index, encoding="utf-8")
            replacement.replace(index_path)
    if sprites:
        review_board(directory / "overview.png", sprites)
    report = {"batch": batch, "acceptedGeometry": len(sprites), "excluded": skip, "rework": issues, "sprites": sample,
              "visualReview": "Compare face, jersey and style. Keep the skin between and below the two eyes free of dark nose marks."}
    (directory / "qa.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "sprites"}, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Private directory for numbered boards or approved sheets")
    parser.add_argument("--references", type=Path, help="Optional local KPL2K photos manifest to prepare numbered boards")
    parser.add_argument("--photo-root", type=Path, default=ROOT.parent / "app")
    parser.add_argument("--v10-batch", help="Process this batch into an incremental avatar library")
    parser.add_argument("--sheet", type=Path, help="Generated transparent input sheet for a V1.0 batch")
    parser.add_argument("--publish-review-drafts", choices=("confirmed", "requested"),
                        help="Record drafts under the batch confirmation or V1.0 project publishing request")
    parser.add_argument("--skip", action="append", default=[], help="Exclude a named player from this run")
    parser.add_argument("--revision", action="store_true", help="Register a new file for a pending draft without overwriting it")
    parser.add_argument("--overview", type=Path, help="Validate the indexed library and render a combined overview PNG")
    args = parser.parse_args()
    orders = load_json(ROOT / "tools/avatar-sheet-order.json")
    if args.overview:
        export_library_overview(args.overview)
    elif args.v10_batch:
        if not args.sheet:
            parser.error("--v10-batch requires --sheet")
        permission = {"confirmed": "user_confirmed_derivative_publication", "requested": "project_requested_derivative_publication"}
        stage_v10(args.directory, args.sheet, args.v10_batch, permission.get(args.publish_review_drafts, ""), args.skip, args.revision)
    elif args.references:
        export_reference_boards(args.directory, args.photo_root, load_json(args.references), orders)
    else:
        export_sprites(args.directory, orders)
