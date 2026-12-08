import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const source = resolve(process.argv[2] ?? '..');
const manifest = { schemaVersion: 1, sourceCommit: execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), inputs: {} };
const local = name => new URL(name, import.meta.url);
const selection = JSON.parse(await readFile(local('./selection.json')));
const teams = JSON.parse(await readFile(local('../data/teams.json')));
async function input(name) {
  const bytes = await readFile(resolve(source, 'data', name));
  manifest.inputs[name] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const players = new Map((await input('processed/players.json')).players.map(row => [row.player_id, row]));
const seasons = new Map((await input('processed/seasons.json')).seasons.map(row => [row.season_id, row]));
const franchises = new Map((await input('processed/franchises.json')).franchises.map(row => [row.franchise_id, row]));
const stats = (await input('processed/player_season_stats.json')).records;
const attributions = (await input('processed/player_attribution.json')).records;
const champions = new Map((await input('curated/championships.json')).events.map(row => [row.id, row]));
const aliases = { L20190004: 'KPL2019S2', L20200001: 'KPL2020S1', L20200003: 'KCC2020' };
const cards = selection.map((entry, index) => {
  const { id, player, season, team, tier } = entry;
  const person = players.get(player);
  const contest = seasons.get(season);
  const rows = stats.filter(row => row.player_id === player && row.season_id === season && row.team_franchise === team);
  if (!person || !contest || !franchises.has(team) || !teams[team] || rows.length !== 1) throw new Error(`缺少唯一赛季记录 ${id}/${season}/${team}: ${rows.length}`);
  const [row] = rows;
  const event = champions.get(entry.champ);
  if (entry.champ && (entry.champ !== (aliases[season] ?? season) || !event?.starters.includes(person.name))) throw new Error(`未找到冠军首发依据 ${id}/${season}`);
  const attendance = attributions.filter(item => item.player_name === person.name && item.season_id === season && item.team_franchise === team && item.position === row.position);
  return {
    id: `${id}-${season.toLowerCase()}-${team}`, serial: index + 1, playerId: player, name: person.name, seasonId: season,
    season: contest.name, year: contest.year, team, lane: row.position, rarity: tier, games: row.games,
    portrait: `assets/portraits/${id}-${team}.png`, heroes: attendance.length === 1 ? attendance[0].heroes.slice(0, 6) : [],
    honors: [entry.champ && '总决赛冠军首发', entry.fmvp && '总决赛最有价值选手', ...(entry.storySource ? entry.honors ?? [] : [])].filter(Boolean),
    tags: [entry.champ && 'champion', entry.fmvp && 'fmvp'].filter(Boolean), story: entry.story ?? '',
    source: { championEvent: entry.champ ?? null, report: entry.storySource ?? entry.fmvp ?? null }
  };
});
if (new Set(cards.map(card => card.id)).size !== cards.length) throw new Error('收藏卡 ID 重复');
await writeFile(local('../data/cards.json'), JSON.stringify(cards, null, 2) + '\n');
await writeFile(local('../docs/DATA_MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n');
