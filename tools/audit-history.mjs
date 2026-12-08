import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] ?? '..');
const hashes = {};
async function read(name) {
  const bytes = await readFile(resolve(root, 'data', `${name}.json`));
  hashes[name] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const [people, calendar, clubs, statistics, championship, proof, archive, historical] = await Promise.all([
  'processed/players', 'processed/seasons', 'processed/franchises', 'processed/player_season_stats',
  'curated/championships', 'curated/finals_verification', 'processed/historical_archive', 'curated/historical_appearances',
].map(read));
const samples = JSON.parse(await readFile(new URL('../data/cards.json', import.meta.url)));
const players = new Map(people.players.map(row => [row.player_id, row]));
const seasons = new Map(calendar.seasons.map(row => [row.season_id, row]));
const teams = new Map(clubs.franchises.map(row => [row.franchise_id, row]));
const events = new Map(championship.events.map(event => [event.id, event]));
const verified = new Map(proof.events.filter(event => event.status === 'matched').map(event => [event.eventId, event]));
const aliases = { L20190001: 'KPL2019S1', L20190003: 'KCC2019', L20190004: 'KPL2019S2', L20190006: 'KCC2019W',
  L20200001: 'KPL2020S1', L20200003: 'KCC2020', KCC2021S: 'KCC2021', KCC2021S2: 'KCC2021C',
  KCC2022S1: 'KCC2022C', KPL2024S3: 'KPL2024F', KPL2025S3: 'KPL2025F' };
const published = new Map(samples.map(card => [`${card.playerId}/${card.seasonId}/${card.team}`, card]));
const lanes = ['对抗路', '打野', '中路', '发育路', '游走'];
const sampleEvents = new Set(samples.map(card => card.source.championEvent).filter(Boolean));
const fmvp = new Set([...
  samples.filter(card => card.tags.includes('fmvp')).map(card => `${card.source.championEvent}/${card.name}`),
  'KCC2020W/清融', 'KPL2023S2/不然', 'KPL2024S2/钟意',
]);
const stem = row => `${row.player_id}/${row.season_id}/${row.team_franchise}`;
const groups = new Map();
for (const row of statistics.records) {
  const group = groups.get(stem(row)) ?? [];
  group.push(row);
  groups.set(stem(row), group);
}
const excluded = {};
const skip = (reason, count) => { excluded[reason] = (excluded[reason] ?? 0) + count; };
const candidates = [];
for (const [key, rows] of groups) {
  const [row] = rows;
  const person = players.get(row.player_id);
  const season = seasons.get(row.season_id);
  const team = teams.get(row.team_franchise);
  if (rows.length !== 1) { skip('身份、赛事、战队键重复', rows.length); continue; }
  if (!person || !season || !team) { skip('缺少关联身份、赛季或战队', 1); continue; }
  if (!lanes.includes(row.position)) { skip('分路未知', 1); continue; }
  if (!Number.isSafeInteger(row.games) || row.games < 1) { skip('无可确认的出场局数', 1); continue; }
  const event = aliases[season.season_id] ?? season.season_id;
  const champion = season.champion_franchise === row.team_franchise && verified.has(event) && events.get(event)?.starters.includes(person.name);
  candidates.push({ key, id: row.player_id, name: person.name, season: season.name, seasonId: season.season_id,
    year: season.year, teamId: row.team_franchise, team: team.names_by_season[season.season_id]
      ?? team.names_by_season[event] ?? row.team_name_current ?? team.current_names[0],
    lane: row.position, games: row.games, rating: Number.isFinite(row.rating) ? row.rating : null,
    champion: champion ? event : '', fmvp: champion && fmvp.has(`${event}/${person.name}`),
    mainEvent: season.status === 2 && !/选拔|季前|资格/.test(season.name), existing: published.get(key)?.rarity });
}

const byRating = (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.games - a.games || a.key.localeCompare(b.key, 'en');
const comparison = new Map();
for (const card of candidates.filter(card => card.games >= 20 && card.rating !== null)) {
  const key = `${card.seasonId}/${card.lane}`;
  const list = comparison.get(key) ?? [];
  list.push(card);
  comparison.set(key, list);
}
const top = new Set([...comparison.values()].filter(rows => rows.length >= 8)
  .flatMap(rows => rows.sort(byRating).slice(0, Math.ceil(rows.length * .15)).map(card => card.key)));
for (const card of candidates) {
  card.rarity = card.existing ?? (card.fmvp ? 'UR' : card.champion ? 'SSR' : top.has(card.key) ? 'SR' : card.games >= 30 ? 'R' : 'N');
}

const proposed = new Map(candidates.filter(card => card.existing).map(card => [card.key, card]));
for (const card of candidates) if (card.champion && sampleEvents.has(card.champion)) proposed.set(card.key, card);
const years = [...new Set(candidates.map(card => card.year))].sort((a, b) => a - b);
const rated = candidates.filter(card => card.mainEvent && card.games >= 12).sort(byRating);
const bucketCounts = Object.fromEntries(lanes.map(lane => [lane, [...proposed.values()].filter(card => card.lane === lane).length]));
const planned = 100;
let yearIndex = 0;
while (proposed.size < planned) {
  const year = years[yearIndex++ % years.length];
  const laneOrder = [...lanes].sort((a, b) => bucketCounts[a] - bucketCounts[b]);
  const match = laneOrder.map(lane => rated.find(card => card.year === year && card.lane === lane && !proposed.has(card.key))).find(Boolean)
    ?? rated.find(card => !proposed.has(card.key));
  if (!match) break;
  proposed.set(match.key, match);
  bucketCounts[match.lane]++;
}

const rosters = [...sampleEvents].flatMap(id => {
  const event = events.get(id);
  const match = verified.get(id);
  const current = samples.filter(card => card.source.championEvent === id);
  if (!event || !match || !current.length) return [];
  const team = candidates.find(card => card.key === `${current[0].playerId}/${current[0].seasonId}/${current[0].team}`)?.team;
  return [{ id, name: event.name, team, source: match.sources[0], players: event.starters.map(name => ({
    name, card: current.find(card => card.name === name)?.id ?? null,
  })) }];
}).sort((a, b) => events.get(b.id).date.localeCompare(events.get(a.id).date));

const cols = ['name', 'id', 'season', 'seasonId', 'year', 'team', 'teamId', 'lane', 'games', 'rating', 'rarity', 'champion', 'fmvp', 'existing'];
const csv = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
const rows = [...proposed.values()].sort((a, b) => a.year - b.year || a.seasonId.localeCompare(b.seasonId) || lanes.indexOf(a.lane) - lanes.indexOf(b.lane) || a.name.localeCompare(b.name, 'zh-CN'));
const totals = (rows, group) => {
  const tally = new Map();
  for (const row of rows) {
    const key = group(row);
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  return tally;
};
const comparisonTable = (heading, group, display = x => x) => {
  const all = totals(candidates, group);
  const picked = totals(rows, group);
  return `### ${heading}\n\n| 项目 | 可直接导入 | 首发候选 |\n| --- | ---: | ---: |\n${[...all].sort(([a], [b]) => String(a).localeCompare(String(b), 'zh-CN')).map(([key, value]) => `| ${display(key)} | ${value} | ${picked.get(key) ?? 0} |`).join('\n')}\n`;
};
const version = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const report = `# KPL2K 卡池盘点与首发建议\n\n源版本 \`${version}\`。\n\n- 基础登记有 ${players.size} 名选手、${seasons.size} 个赛季、${teams.size} 个战队实体。赛季统计有 ${statistics.records.length} 条记录。通过唯一身份 / 赛季 / 战队关联、已知分路和正整数出场数的有 **${candidates.length} 张**，覆盖 ${new Set(candidates.map(card => card.id)).size} 人。\n- 排除 ${Object.entries(excluded).map(([why, count]) => `${why} ${count} 条`).join('、')}。选拔赛与季前赛可导入并计入下表，但首发候选补位仅接受已结束的正赛。队名沿用 KPL2K 当季名称映射，缺少映射时回看原始记录。\n- ${archive.seasons.length} 个 2016–2018 历史档案合计 ${archive.seasons.reduce((n, season) => n + season.match_count, 0)} 个比赛条目，另有人物出场证据索引 ${Object.keys(historical.players).length} 人。它们缺少统一的赛季统计键。要入池，先补官方逐局证据、身份映射与分路，再按同一口径去重。\n- 冠军资料 ${events.size} 届，其中 ${verified.size} 届有官方总决赛首发匹配。可直接导入的冠军卡额外要求队伍与赛季冠军一致。总决赛 MVP 只采用现有有来源条目和本轮核验的三条。\n\n## 首个正式发行版\n\n建议 ${rows.length} 张、${new Set(rows.map(card => card.id)).size} 名选手，名单见 [首发候选 CSV](V10-CANDIDATES.csv)。保留 20 张测试卡，先为九届可核验阵容补上有赛季数据的队员，再按年份轮流挑选，优先让五路都有足够卡位。不将全部历史资产一次生成。\n\n新增版本按如下顺序定档。先验总决赛 MVP（UR）、官方总决赛冠军首发（SSR）。其余按同赛季同分路的 KPL2K 评分，出场至少 20 局且有至少 8 个可比样本时，评分前 15% 为 SR，以局数及稳定键打破同分。其余出场至少 30 局为 R，有正赛出场为 N。测试发行的 20 张卡保留已公布稀有度。补充 FMVP 须逐条提供可追溯的赛事依据。\n\n本轮新增的比赛报道依据见 [广州 TTG 夏决](https://www.thepaper.cn/newsDetail_forward_24563017)、[2020 冬冠](https://www.thepaper.cn/newsDetail_forward_10917636)、[2024 夏决](https://www.ithome.com/0/796/264.htm)；三篇分别支撑不然、清融、钟意的 FMVP。\n\n扩充每张卡需要有效身份映射、当季战队和主题、赛季分路及局数、可用的肖像参考、独立像素素材。赛事故事仅在可提供报道或官方比赛资料时录入。候选文件支持美术与史实人工筛查。\n\n## 分布\n\n${[
  comparisonTable('分路', card => card.lane),
  comparisonTable('年份', card => card.year),
  comparisonTable('赛季', card => card.seasonId, key => seasons.get(key).name),
  comparisonTable('战队实体', card => card.teamId, key => `${teams.get(key).current_names[0]} / ${key}`),
  comparisonTable('荣誉', card => card.fmvp ? '已核验 FMVP' : card.champion ? '已核验冠军首发' : '普通赛季记录'),
  comparisonTable('建议发行稀有度', card => card.rarity),
].join('\n')}\n## 复算\n\n从卡册目录执行 \`node tools/audit-history.mjs ..\`。输入 SHA-256 如下。\n\n${Object.entries(hashes).sort(([a], [b]) => a.localeCompare(b)).map(([key, digest]) => `- \`${key}.json\` \`${digest}\``).join('\n')}\n`;
await Promise.all([
  writeFile(new URL('../data/champions.json', import.meta.url), JSON.stringify(rosters, null, 2) + '\n'),
  writeFile(new URL('../docs/V10-CANDIDATES.csv', import.meta.url), '\ufeff' + [cols, ...rows.map(row => cols.map(key => row[key]))].map(items => items.map(csv).join(',')).join('\n') + '\n'),
  writeFile(new URL('../docs/V02-HISTORY.md', import.meta.url), report),
]);
console.log(`${candidates.length} valid cards, ${rows.length} release candidates, ${rosters.length} collection rosters`);
