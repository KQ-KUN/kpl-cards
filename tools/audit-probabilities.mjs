import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createCatalog, probabilities } from '../src/engine.mjs';
import { sampleRates, seeded, simulateProgress } from './simulate.mjs';

const json = name => readFile(new URL(`../data/${name}.json`, import.meta.url)).then(JSON.parse);
const rows = await Promise.all(['cards', 'teams', 'packs', 'rarities'].map(json));
const catalog = createCatalog(...rows);
const baseline = JSON.parse(execFileSync('git', ['show', 'f46d417:data/packs.json'], { encoding: 'utf8', cwd: fileURLToPath(new URL('../', import.meta.url)) }));
const oldStart = JSON.parse(execFileSync('git', ['show', 'f46d417:data/rarities.json'], { encoding: 'utf8', cwd: fileURLToPath(new URL('../', import.meta.url)) })).start;
const old = new Map(baseline.map(pack => [pack.id, pack.weights ?? oldStart]));
const pct = value => (value * 100).toFixed(2);
const rates = values => values.map(pct).join(' / ');
const size = 250_000;
const runs = 5_000;
const random = seeded(20261208);
const drawTable = [...catalog.packs.values()].map(pack => {
  const before = old.get(pack.id).map((weight, i) => pack.pools[i].length ? weight : 0);
  const total = before.reduce((a, b) => a + b, 0);
  const theoretical = probabilities(catalog, pack, 1);
  const sampled = pack.closed ? '—' : rates(sampleRates(catalog, pack, 1, size, random).counts.map(value => value / size));
  return `| ${pack.name} | ${pack.pools.map(pool => pool.length).join(' / ')} | ${rates(before.map(value => value / total))} | ${pack.closed ? '停开' : '开放'} | ${rates(theoretical)} | ${sampled} |`;
});
const base = catalog.packs.get('base');
const baseTable = [1, 5, 10, 15, catalog.rules.matureLevel].map(level => {
  const { odds, counts } = sampleRates(catalog, base, level, size, random);
  return `| ${level} | ${rates(odds)} | ${rates(counts.map(value => value / size))} |`;
});
const progress = [[5,1],[20,1],[60,1],[15,7],[10,30]].map(([minutes, days]) => simulateProgress(catalog, minutes, days, runs, random));
const pRows = progress.map(row => `| ${row.minutes} 分钟 × ${row.days} 天 | ${row.pulls} | ${row.specials} | ${row.owned.toFixed(2)} / 20（${pct(row.owned / catalog.cards.size)}%） | ${row.ssr.toFixed(2)} | ${row.ur.toFixed(2)} | ${pct(row.anyUR)}% | ${pct(row.complete)}% | Lv.${row.medianLevel} |`);
const doc = `# V0.2 卡包掉率与成长审计\n\n基线为 \`f46d417\`。以下每组概率依 N / R / SR / SSR / UR 排列，单位为百分比。开放表示可以纳入轮换。主题包只有在实际可领且拥有余量时才能兑现这些概率。\n\n## 全部 19 个卡包\n\n| 卡包 | 各档卡数 | V0.1 实际掉率（Lv.1） | 测试版状态 | V0.2 理论（Lv.1） | V0.2 实测 |\n| --- | --- | --- | --- | --- | --- |\n${drawTable.join('\n')}\n\nV0.1 会把空档权重归零，再把其余权重放大到合计 100%。狼队包两张卡均为 UR，因而必出 UR。V0.2 的主题包固定写入加总 100% 的概率，存在非零概率空档则暂停整个包。基础包必须五档均有卡，成长在起始和成熟分布间插值。主题包至少有 ${catalog.rules.market.minimumCards} 张卡和 ${catalog.rules.market.minimumTiers} 个非空档位，SSR+UR 合计最多 ${catalog.rules.market.topRateCap}%，UR 最多 ${catalog.rules.market.urRateCap}%。\n\n## 基础包成长\n\n| 等级 | 理论 | ${size.toLocaleString('zh-CN')} 抽实测 |\n| --- | --- | --- |\n${baseTable.join('\n')}\n\n基础包无限。北京时间 00:00、08:00、16:00 换班，每轮轮换至多 ${catalog.rules.market.rotationSize} 个主题包，共可领 ${catalog.rules.market.claims} 包。剩余领券在当前轮次有效。主题每张固定 ${catalog.rules.market.xpPerCard} XP，即最多 6 XP/天。V0.1 历史记录及其 XP 保持原口径。限制与存档使用同源浏览器的本地账本，纯静态版的配额受设备时钟和本地数据控制。\n\n## 游玩时间估计\n\n以下为 ${runs.toLocaleString('zh-CN')} 条从空档起步轨迹的均值，每分钟 4 抽，场次每天只占用一个市场轮次。模型先领取可选的两包，优先选当前单抽获新卡概率最高的主题，再抽基础包；从北京时间 2026-12-08 12:00 开始，同一时点每日上线。抽数是操作节奏假设下的额度，收藏结果是蒙特卡洛估计。SSR 和 UR 数量包含重复。等级为中位数。\n\n| 时长 | 总抽数 | 主题抽数 | 平均收录 | SSR | UR | ≥1 UR | 集齐率 | 等级 |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |\n${pRows.join('\n')}\n\n每个开放档位组合使用固定种子独立取样 ${size.toLocaleString('zh-CN')} 次，调用游戏实际抽样函数。自动测试验证零概率档从未命中、所有命中完全符合卡池和资格、各档频率落在理论标准差的 6 倍以内。运行 \`npm run audit:odds\` 可复算。\n`;
await writeFile(new URL('../docs/V02-ODDS.md', import.meta.url), doc);
console.log(`Audited ${catalog.packs.size} packs, ${catalog.specials.length} rotating, ${runs} runs per scenario`);
