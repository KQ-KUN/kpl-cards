import { drawStock } from './batch.mjs';

export const STORE = 'kplgame.cards.v1';
export const SAVE_VERSION = 1;
const MAX_FILE_LENGTH = 4_000_000;

export const emptySave = () => ({ version: SAVE_VERSION, ledger: [], settings: { sound: true, motion: 'system' }, pack: 'base' });

export function validateSave(value, catalog) {
  if (!value || value.version !== SAVE_VERSION || !Array.isArray(value.ledger) || !catalog.packs.has(value.pack)
      || typeof value.settings?.sound !== 'boolean' || !['system', 'full', 'reduced'].includes(value.settings?.motion)) {
    throw new Error('存档格式或版本不匹配');
  }
  const ids = new Set();
  const ledger = value.ledger.map(batch => {
    const pack = catalog.packs.get(batch?.pack);
    if (!pack || typeof batch.id !== 'string' || !/^[\w-]{12,64}$/.test(batch.id)
        || ids.has(batch.id) || !Number.isSafeInteger(batch.at) || batch.at < 0 || batch.at > 8.64e15
        || !Array.isArray(batch.cards) || batch.cards.length < 1 || batch.cards.length > 10
        || batch.cards.some(id => !catalog.cards.has(id))) {
      throw new Error('存档含有无效抽卡记录');
    }
    ids.add(batch.id);
    return { id: batch.id, pack: batch.pack, at: batch.at, cards: [...batch.cards] };
  });
  return { version: SAVE_VERSION, ledger, settings: { sound: value.settings.sound, motion: value.settings.motion }, pack: value.pack };
}

export function parseSave(text, catalog) {
  if (text.length > MAX_FILE_LENGTH) throw new Error('存档文件超出大小限制');
  return validateSave(JSON.parse(text), catalog);
}

function validWeights(values, length) {
  return Array.isArray(values) && values.length === length && values.every(n => Number.isFinite(n) && n >= 0) && values.some(n => n > 0);
}

export function createCatalog(cards, teams, packs, rules) {
  const unique = rows => {
    const byId = new Map(rows.map(row => [row.id, row]));
    if (byId.size !== rows.length) throw new Error('卡牌或卡包 ID 重复');
    return byId;
  };
  const length = rules.tiers.length;
  if (length !== 5 || new Set(rules.tiers).size !== length || !validWeights(rules.start, length)
      || !validWeights(rules.mature, length) || !validWeights(rules.xpPerCard, length)
      || rules.start.some(n => n === 0) || rules.mature.some(n => n === 0)
      || !Number.isSafeInteger(rules.matureLevel) || rules.matureLevel < 2 || !(rules.curve > 0)
      || !Number.isSafeInteger(rules.xpPerLevel) || rules.xpPerLevel < 1) throw new Error('稀有度配置无效');
  if (cards.some(card => !teams[card.team] || !rules.tiers.includes(card.rarity))) throw new Error('卡牌战队或稀有度无效');
  const byPack = packs.map(pack => {
    const { team, lane, honor, throughYear } = pack.filter;
    const eligible = cards.filter(card => (!team || card.team === team) && (!lane || card.lane === lane)
      && (!honor || card.tags.includes(honor)) && (!throughYear || card.year <= throughYear));
    const pools = rules.tiers.map(tier => eligible.filter(card => card.rarity === tier));
    const eligibleRows = pools.flatMap((pool, i) => pack.weights?.[i] === 0 ? [] : pool);
    if (!eligibleRows.length || (pack.weights && !validWeights(pack.weights, length))) throw new Error(`空卡池或概率配置无效 ${pack.id}`);
    return { ...pack, eligible: eligibleRows, pools };
  });
  const packMap = unique(byPack);
  if (!packMap.has('base')) throw new Error('缺少基础卡包');
  return { cards: unique(cards), teams, packs: packMap, rules };
}

export function tally(save, catalog, limit = save.ledger.length) {
  const counts = new Map();
  let xp = 0;
  let total = 0;
  for (let i = 0; i < limit; i++) {
    for (const id of save.ledger[i].cards) {
      const rarity = catalog.cards.get(id).rarity;
      xp += catalog.rules.xpPerCard[catalog.rules.tiers.indexOf(rarity)];
      counts.set(id, (counts.get(id) ?? 0) + 1);
      total++;
    }
  }
  return { counts, xp, total, duplicates: total - counts.size };
}

export function levelFor(xp, rules) {
  return 1 + Math.floor(xp / rules.xpPerLevel);
}

export function probabilities(catalog, pack, level) {
  const { start, mature, matureLevel, curve } = catalog.rules;
  const progress = -Math.expm1(-curve * (Math.min(level, matureLevel) - 1)) / -Math.expm1(-curve * (matureLevel - 1));
  const weights = (pack.weights ?? start.map((weight, i) => weight ** (1 - progress) * mature[i] ** progress))
    .map((weight, i) => pack.pools[i].length ? weight : 0);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => weight / total);
}

function pickTier(weights, random) {
  let cursor = random();
  for (let i = 0; i < weights.length; i++) {
    cursor -= weights[i];
    if (cursor < 0) return i;
  }
  return weights.findLastIndex(weight => weight > 0);
}

export function draw(save, catalog, { packId, count, random = Math.random, id = crypto.randomUUID(), at = Date.now() }) {
  const pack = catalog.packs.get(packId);
  if (!pack || !Number.isSafeInteger(count) || count < 1 || drawStock(count) !== count || save.ledger.some(batch => batch.id === id)) {
    throw new Error('无效抽卡请求');
  }
  const { counts, xp } = tally(save, catalog);
  let runningXp = xp;
  const results = Array.from({ length: count }, () => {
    const tier = pickTier(probabilities(catalog, pack, levelFor(runningXp, catalog.rules)), random);
    const pool = pack.pools[tier];
    const card = pool[Math.floor(random() * pool.length)];
    const copies = (counts.get(card.id) ?? 0) + 1;
    counts.set(card.id, copies);
    runningXp += catalog.rules.xpPerCard[tier];
    return { card, copies };
  });
  const batch = { id, pack: pack.id, at, cards: results.map(result => result.card.id) };
  return { save: { ...save, pack: pack.id, ledger: [...save.ledger, batch] }, batch, results };
}

export function makeRepository(catalog) {
  const read = () => {
    const data = localStorage.getItem(STORE);
    return data ? parseSave(data, catalog) : emptySave();
  };
  const update = (change, { replacing = false } = {}) => {
    const transaction = () => {
      const next = change(replacing ? null : read());
      const serialized = JSON.stringify(next);
      if (serialized.length > MAX_FILE_LENGTH) throw new Error('存档空间已满，请先导出存档');
      localStorage.setItem(STORE, serialized);
      return next;
    };
    return navigator.locks?.request ? navigator.locks.request(STORE, transaction) : Promise.resolve().then(transaction);
  };
  return { read, update };
}
