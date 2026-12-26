"""python tools/hero-counts.py PATH_TO_KPL2K > counts.json (UTF-8)."""
from pathlib import Path
from collections import Counter
import sys,json
root=Path(sys.argv[1]).resolve()
sys.path.insert(0,str(root/'tools'))
from attribution import IdentityResolver
from build_attribution import MISSING_PLAYER_BY_SEASON_TEAM
def read(p):
    return json.loads(p.read_bytes())
source=root/'data'
resolver=IdentityResolver(read(source/'processed/players.json')['players'],read(source/'curated/player_identity_corrections.json'))
seasons={str(s['league_id']):s['season_id'] for s in read(source/'processed/seasons.json')['seasons']}
cards=read(Path(__file__).resolve().parents[1]/'review/preview.json')['cards']
keys={(c['seasonId'],c['team'],c['playerId']):c['id'] for c in cards}
counts={c['id']:Counter() for c in cards}
for file in sorted((source/'raw/battles').glob('*.json')):
    season=seasons.get(file.name.split('_')[0])
    if not season: continue
    seen=set()
    for row in (read(file).get('data') or {}).get('battle_player_list') or []:
        team=str(row.get('team_id'))
        if not row.get('player_name') and (season,team) in MISSING_PLAYER_BY_SEASON_TEAM:
            row['player_name'],row['position_desc']=MISSING_PLAYER_BY_SEASON_TEAM[season,team]
        pid=resolver.resolve(season,row)[0]
        key=keys.get((season,team,pid))
        if not key or not row.get('hero_name'):continue
        if key in seen:raise ValueError(file.name)
        seen.add(key)
        counts[key][row['hero_name']]+=1
print(json.dumps({k:dict(v.most_common()) for k,v in counts.items()},ensure_ascii=False,indent=2))
