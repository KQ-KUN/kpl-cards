"""Index KPL avatar requirements by player, season and franchise IDs."""

import argparse
from collections import Counter, defaultdict
import csv
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
from urllib.parse import urlparse
from urllib.request import urlopen

from PIL import Image

from normalize_avatar_sheets import ROOT, export_reference_boards, load_json

LIBRARY = ROOT / "avatar-library"
ALIASES = {
    "L20190001": "KPL2019S1", "L20190004": "KPL2019S2", "L20200001": "KPL2020S1",
    "KPL2016S2": "KPL2016QJS", "KPL2017S1": "KPL2017CJS", "KPL2017S2": "KPL2017QJS",
    "KPL2018S1": "KPL2018CJS", "KPL2018S2": "KPL2018QJS",
    "L20190003": "KCC2019", "L20190006": "KCC2019W", "L20200003": "KCC2020",
    "KCC2021S": "KCC2021", "KCC2021S2": "KCC2021C", "KCC2022S1": "KCC2022C",
    "KPL2024S3": "KPL2024F", "KPL2025S3": "KPL2025F",
}


def write_csv(name, rows):
    with (LIBRARY / name).open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def prepare_board(directory, kpl2k, rows, use_period_photos, curated_portraits):
    directory.mkdir(parents=True, exist_ok=True)
    references = {}
    for row in rows:
        key = row["key"]
        photo = kpl2k / "app" / row["photoLocal"] if row["photoLocal"] else None
        source = row["photoSource"]
        reference_type = "cached_identity_reference"
        period = row["seasonPhotoSource"]
        if use_period_photos and period and urlparse(period).hostname == "mnappkplshop-pic.tmes.qq.com" and period.startswith("https://"):
            path = directory / "period" / (key + ".png")
            if not path.is_file():
                try:
                    with urlopen(period, timeout=12) as response:
                        payload = response.read(4_000_001)
                    if not 1 <= len(payload) <= 4_000_000:
                        raise ValueError("Unexpected portrait response size")
                    with Image.open(BytesIO(payload)) as portrait:
                        path.parent.mkdir(parents=True, exist_ok=True)
                        temporary = path.with_suffix(".next")
                        portrait.convert("RGBA").save(temporary, format="PNG")
                        temporary.replace(path)
                except (OSError, ValueError) as error:
                    print(f"{key}: period portrait unavailable: {error}")
            if path.is_file():
                photo, source, reference_type = path.resolve(), period, "official_season_reference"
        curated = curated_portraits.get(key)
        if curated and reference_type != "official_season_reference":
            local_portrait = directory.parent / "portraits" / (key + ".png")
            if local_portrait.is_file():
                photo, source = local_portrait.resolve(), curated["source"]
                reference_type = curated["type"]
        if photo is None:
            print(f"{key}: missing local identity or official photo")
            return
        references[key + ".png"] = {"source": str(photo), "url": source, "referenceType": reference_type}
    export_reference_boards(directory, kpl2k / "app", references, [[r["key"] for r in rows]])
    (directory / "reference.json").write_text(json.dumps(references, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def build(kpl2k, boards, selected_batches, use_period_photos):
    config = load_json(ROOT / "tools/v10-avatar-batches.json")
    curated_portraits = config.get("curatedPortraits", {})
    input_hashes = {}

    def source(name):
        path = kpl2k / "data" / (name + ".json")
        input_hashes[name] = sha256(path.read_bytes()).hexdigest()
        return load_json(path)

    people = {row["player_id"]: row for row in source("processed/players")["players"]}
    icons = source("processed/player_icon_cache")["icons"]
    seasons = {row["season_id"]: row for row in source("processed/seasons")["seasons"]}
    seasons.update({row["season_id"]: row for row in source("processed/historical_archive")["seasons"]})
    clubs = {row["franchise_id"]: row for row in source("processed/franchises")["franchises"]}
    stats = source("processed/player_season_stats")["records"]
    archive = source("curated/historical_appearances")["players"]
    honors = source("curated/championships")["events"]
    finals = {row["eventId"]: row for row in source("curated/finals_verification")["events"]}
    roster = source("curated/official_rosters_2026_annual")
    period_photos = defaultdict(set)
    period_names = defaultdict(set)
    for player in source("curated/official_player_profiles")["profiles"]:
        for row in player["appearances"]:
            if row.get("player_logo"):
                period_photos[player["playerId"], row["seasonId"], row["franchiseId"]].add(row["player_logo"])
            if row.get("team_name"):
                period_names[row["seasonId"], row["franchiseId"]].add(row["team_name"])
    art = load_json(ROOT / "data/art.json")["cards"]
    cards = load_json(ROOT / "data/cards.json")
    approved = {(r["playerId"], r["seasonId"], r["team"]): art[r["id"]]["portrait"] for r in cards}
    generated = {r["key"]: r for r in load_json(LIBRARY / "sprites.json")}
    with (ROOT / "docs/V10-CANDIDATES.csv").open(encoding="utf-8-sig", newline="") as file:
        candidates = list(csv.DictReader(file))
    by_key = {(r["id"], r["seasonId"], r["teamId"]): r for r in candidates}
    if len(by_key) != len(candidates):
        raise ValueError("Duplicate candidate version key")
    registered = {}
    registered_positions = {}
    roster_teams = {row["franchiseId"]: row["name"] for row in roster["teams"]}
    for club in roster["teams"]:
        for player in club["players"]:
            pid = player["playerId"]
            registered[pid] = club["franchiseId"]
            registered_positions[pid] = player["position"]
            people.setdefault(pid, {"name": player["name"], "player_icon": ""})
    cached = {pid: path for pid, path in icons.items() if (kpl2k / "app" / path).is_file()}

    def version(key, evidence="", role="", games=""):
        pid, season, team = key
        stable = "-".join(key)
        entry = generated.get(stable, {})
        candidate = by_key.get(key, {})
        season_row = seasons.get(season, {})
        names = clubs.get(team, {}).get("names_by_season", {})
        historical, name_source = config["historicalTeamNames"].get(f"{season}/{team}", ("", ""))
        tournament = config.get("tournamentTeamNames", {}).get(season, {})
        if not historical and team in tournament.get("teams", {}):
            historical, name_source = tournament["teams"][team], tournament["source"]
        if not historical and season == roster["seasonId"] and team in roster_teams:
            historical, name_source = roster_teams[team], roster["sourceUrl"]
        if not historical:
            historical = names.get(season) or names.get(ALIASES.get(season)) or ""
            name_source = "KPL2K data/processed/franchises.json" if historical else ""
        when = period_names.get((season, team), set())
        if not historical and len(when) == 1:
            historical, name_source = next(iter(when)), "KPL2K data/curated/official_player_profiles.json"
        period = sorted(period_photos.get(key, ()))
        photo = people.get(pid, {}).get("player_icon", "") or curated_portraits.get(stable, {}).get("source", "")
        available = cached.get(pid, "")
        existing = approved.get(key, "")
        return {
            "key": stable, "playerId": pid, "player": people.get(pid, {}).get("name", candidate.get("name", "")),
            "seasonId": season, "season": season_row.get("name", candidate.get("season", "")),
            "teamId": team, "historicalTeam": historical, "teamEvidence": name_source,
            "candidateTeamRaw": candidate.get("team", ""), "role": role, "games": games, "evidence": evidence,
            "candidate": "yes" if candidate else "", "registeredTeamId": registered.get(pid, ""),
            "candidateChampionEvent": candidate.get("champion", ""), "candidateFmvp": candidate.get("fmvp", ""),
            "candidateRarity": candidate.get("rarity", ""),
            "photoSource": photo, "photoLocal": available, "seasonPhotoSource": period[0] if len(period) == 1 else "",
            "photoStatus": "cached_identity_reference" if available else "source_only" if photo or period else "missing",
            "permission": entry.get("permission", "existing_approved_asset" if existing else "unreviewed"),
            "asset": entry.get("asset", existing),
            "review": entry.get("review", "approved_existing" if existing else "needs_team_evidence" if not historical
                                   else "missing_photo" if not (available or photo or period) else "queued"),
        }

    versions = {}
    stats_count = Counter((r["player_id"], r["season_id"], r["team_franchise"]) for r in stats)
    for row in stats:
        key = (row["player_id"], row["season_id"], row["team_franchise"])
        unique = stats_count[key] == 1
        versions[key] = version(key, "season_stats" if unique else "ambiguous_season_stats",
                                row.get("position", "") if unique else "", row.get("games", "") if unique else "")
    represented = {(pid, ALIASES.get(season, season), team) for pid, season, team in set(versions) | set(by_key) | set(approved)}
    for pid, player in archive.items():
        for event in player["events"]:
            season = ALIASES.get(event["eventId"], event["eventId"])
            for team in event.get("teamMatchIds", {}):
                key = (pid, season, team)
                if key not in represented:
                    versions[key] = version(key, "historical_appearance")
                    represented.add(key)
    for pid, team in registered.items():
        key = (pid, roster["seasonId"], team)
        versions.setdefault(key, version(key, "official_registration", registered_positions[pid]))
    for entry in config.get("additionalRegistrations", ()):
        key = (entry["playerId"], entry["seasonId"], entry["teamId"])
        versions.setdefault(key, version(key, entry["source"], entry["role"]))
    for key, row in by_key.items():
        versions.setdefault(key, version(key, "candidate_only", row["lane"], row["games"]))
    for key in approved:
        versions.setdefault(key, version(key, "approved_existing"))
    unknown_portraits = curated_portraits.keys() - {row["key"] for row in versions.values()}
    if unknown_portraits:
        raise ValueError(f"Unknown curated portrait versions: {sorted(unknown_portraits)}")
    launch = [versions[key] for key in by_key]

    champions = []
    award_reports = {r["source"]["championEvent"]: [r["name"], r["source"]["report"]]
                     for r in cards if "fmvp" in r["tags"] and r["source"].get("report")}
    award_reports.update(config["fmvpReports"])
    for event in honors:
        checked = finals.get(event["id"], {})
        fmvp, award_source = award_reports.get(event["id"], (event.get("fmvp", ""), event.get("officialSource", "")))
        for name in dict.fromkeys([*event.get("starters", ()), fmvp]):
            if not name:
                continue
            matches = [r["key"] for r in launch if r["player"] == name and
                       (r["candidateChampionEvent"] == event["id"] or ALIASES.get(r["seasonId"], r["seasonId"]) == event["id"])]
            champions.append({"eventId": event["id"], "event": event["name"], "name": name,
                              "role": "FMVP" if name == fmvp else "starter", "fmvpSource": award_source if name == fmvp else "",
                              "rosterEvidence": checked.get("status", ""), "source": event.get("officialSource", "") or
                              next(iter(checked.get("sources", ())), ""), "candidateVersion": matches[0] if len(matches) == 1 else ""})

    planned = {}
    for batch, slots in config["batches"].items():
        rows = []
        for name, season, *team in slots:
            matching = [r for r in versions.values() if r["player"] == name and r["seasonId"] == season
                        and (not team or r["teamId"] == team[0])]
            if len(matching) != 1 or not matching[0]["historicalTeam"]:
                raise ValueError(f"{batch}: unresolved {name} / {season}")
            rows.append(matching[0])
        planned[batch] = [{"key": r["key"], "name": r["player"], "team": r["historicalTeam"]} for r in rows]
        if boards and (not selected_batches or batch in selected_batches):
            prepare_board(boards / batch, kpl2k, rows, use_period_photos, curated_portraits)
    if selected_batches - planned.keys():
        raise ValueError(f"Unknown batches: {sorted(selected_batches - planned.keys())}")

    grouped = defaultdict(list)
    for row in versions.values():
        grouped[row["playerId"]].append(row)
    names = Counter(person["name"] for person in people.values())
    champion_names = {r["name"] for r in champions if names[r["name"]] == 1}
    fmvp_names = {r["name"] for r in champions if r["fmvpSource"] and names[r["name"]] == 1}
    batch_by_key = {slot["key"]: batch for batch, slots in planned.items() for slot in slots}
    batched_holds = {slot["key"]: reason for batch, slots in planned.items() for slot in slots
                     if (reason := config.get("reviewHolds", {}).get(batch, {}).get(slot["name"]))}
    roster_season = roster["seasonId"]

    def priority(row):
        season = seasons.get(row["seasonId"], {})
        return (bool(row["asset"]), row["key"] in batch_by_key, bool(row["historicalTeam"]),
                bool(row["photoLocal"]), row["candidate"] == "yes", bool(row["candidateChampionEvent"]),
                row["seasonId"] == roster_season and row["teamId"] == row["registeredTeamId"],
                f"{row['seasonId']}/{row['teamId']}" in config.get("uniformEvidence", {}),
                bool(row["seasonPhotoSource"] and row["seasonPhotoSource"] == row["photoSource"]),
                season.get("start_time", "") or season.get("startTime", "") or row["seasonId"],
                int(row["games"] or 0), row["key"])

    player_rows, queue = [], []
    for pid, person in sorted(people.items()):
        rows = sorted(grouped[pid], key=priority, reverse=True)
        target = rows[0] if rows else {}
        assets = [row["asset"] for row in rows if row["asset"]]
        name = person["name"]
        photo_url = urlparse(person.get("player_icon") or "")
        photo_id = Path(photo_url.path).stem
        possible_alias = photo_id if photo_url.hostname == "res.edata.qq.com" and photo_id in people and photo_id != pid else ""
        player_rows.append({"playerId": pid, "player": name, "registrationTeamId": registered.get(pid, ""),
                            "photoSource": person.get("player_icon", ""), "photoLocal": cached.get(pid, "")})
        category = ("V1.0候选" if any(row["candidate"] for row in rows) else "登记阵容" if pid in registered else
                    "FMVP" if name in fmvp_names else "冠军阵容" if name in champion_names else "历史选手")
        if assets:
            status = "has_sprite"
        elif possible_alias:
            status = "needs_identity_review"
        elif not target:
            status = "needs_season_team"
        elif not cached.get(pid) and target["key"] not in curated_portraits:
            status = "needs_local_photo" if target["photoSource"] or target["seasonPhotoSource"] else "needs_photo_source"
        elif not target["historicalTeam"]:
            status = "needs_season_team"
        elif target["key"] in batched_holds:
            status = "needs_art_review"
        elif target["key"] in batch_by_key:
            status = "in_batch"
        elif target['seasonPhotoSource'] or f"{target['seasonId']}/{target['teamId']}" in config.get("uniformEvidence", {}):
            status = "ready_for_board"
        else:
            status = "needs_uniform_evidence"
        queue.append({"playerId": pid, "player": name, "category": category, "status": status,
                      "versions": len(rows), "assetVersions": len(assets), "targetKey": target.get("key", ""),
                      "seasonId": target.get("seasonId", ""), "teamId": target.get("teamId", ""),
                      "historicalTeam": target.get("historicalTeam", ""), "photoSource": target.get("photoSource", ""),
                      "seasonPhotoSource": target.get("seasonPhotoSource", ""),
                      "batch": batch_by_key.get(target.get("key"), ""),
                      "reviewNotes": "" if assets else batched_holds.get(target.get("key"), ""), "photoIdConflict": possible_alias,
                      "uniformEvidence": config.get("uniformEvidence", {}).get(f"{target.get('seasonId')}/{target.get('teamId')}", "") or
                      target.get("seasonPhotoSource", "")})

    write_csv("candidates.csv", launch)
    write_csv("versions.csv", [versions[key] for key in sorted(versions)])
    write_csv("players.csv", player_rows)
    write_csv("champions.csv", champions)
    write_csv("production-queue.csv", queue)
    covered = {row["playerId"] for row in queue if row["status"] == "has_sprite"}
    candidate_ids = {row["playerId"] for row in launch}
    summary = {"kpl2kRef": subprocess.check_output(["git", "-C", str(kpl2k), "rev-parse", "HEAD"], text=True).strip(),
               "inputs": input_hashes, "candidateCards": len(launch), "candidatePlayers": len(candidate_ids),
               "candidatePlayersWithSprite": len(covered & candidate_ids),
               "players": len(people), "versions": len(versions), "registeredPlayers": len(registered),
               "registeredPlayersWithSprite": len(covered & registered.keys()), "indexedSprites": len(generated),
               "cachedPhotos": sum(pid in cached for pid in people), "approvedSprites": len(approved),
               "candidateReviews": dict(Counter(r["review"] for r in launch)),
               "playerProduction": dict(Counter(r["status"] for r in queue)), "batches": planned}
    (LIBRARY / "inventory.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k not in ("inputs", "batches")}, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kpl2k", type=Path)
    parser.add_argument("--boards", type=Path)
    parser.add_argument("--batch", action="append", default=[], help="Build reference boards for these batches only")
    parser.add_argument("--use-period-photos", action="store_true", help="Cache official period portraits in selected private board folders")
    args = parser.parse_args()
    if args.use_period_photos and (not args.boards or not args.batch):
        parser.error("--use-period-photos requires a private --boards directory and explicit --batch values")
    build(args.kpl2k.resolve(), args.boards, set(args.batch), args.use_period_photos)
