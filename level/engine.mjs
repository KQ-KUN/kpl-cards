import {validateBook} from './print-policy.mjs';
import releases from './releases.mjs';
import { drawStock } from './batch.mjs';

export const STORE = 'kplgame.cards.unified.v3';
export const SAVE_VERSION = 3;
export const MAX_BYTES = 16 * 1024 * 1024;
const utf8=new TextEncoder();
function checkSize(text) {
  if(typeof text!=='string'||text.length>MAX_BYTES||utf8.encode(text).byteLength>MAX_BYTES)
    throw new Error('存档超过 16 MiB');
  return text;
}
export const serialize=save=>checkSize(JSON.stringify(save));

export const emptySave = () => ({ version: SAVE_VERSION, ledger: [], settings: { sound: true, motion: 'system' }, pack: 'base', market: { window: null, claims: [], past: [] } });


// Only trusted release data can define rules. A save supplies an era, never a policy.
export function snapshot({cards,rules,packs}) {
  const keys=[...cards.keys()];
  return {rules:{bonusEvery:5,claimUnits:1,rewardUnits:1,...rules},keys,packs:[...packs.values()].map(p=>[p.id,!!p.closed,p.weights??null,
    p.pools.map(pool=>pool.map(x=>keys.indexOf(x.id)))])};
}
function compile({rules,keys,packs}) {
  const table=new Map(), tiers=new Map();
  for(const [id,closed,weights,pools] of packs){
    if(id==='base')pools.forEach((pool,t)=>pool.forEach(i=>tiers.set(keys[i],t)));
    table.set(id,{id,closed,allowed:new Set(pools.flatMap((pool,t)=>
      !weights||weights[t]?pool.map(i=>keys[i]):[])),members:new Set(pools.flat().map(i=>keys[i]))});
  }
  return {rules,tiers,packs:table,specials:[...table.values()].filter(p=>p.id!=='base'&&!p.closed)};
}
function register(catalog,previous){
  const current=structuredClone(snapshot(catalog));
  const trial=releases.trial[0].keys.every(id=>catalog.cards.has(id));
  const versions=trial?releases.trial:releases.standard;
  const match=versions.findLastIndex(r=>JSON.stringify(r)===JSON.stringify(current));
  const registry=previous?new Map(previous.registry):new Map(
    versions.slice(0,match<0?versions.length:match+1).map((r,i)=>[i+1,compile(r)]));
  if(previous||match<0)registry.set(registry.size+1,compile(current));
  catalog.published=!previous&&match===versions.length-1;
  catalog.registry=registry;
  if(registry.size>1)catalog.era=registry.size;
}
function history(catalog, record) {
  const era=record.era===undefined?1:record.era;
  if(record.era===1||!catalog.registry.has(era))throw new Error('未知存档规则版本');
  return catalog.registry.get(era);
}
const startOf=(catalog,m)=>m.window*history(catalog,m).rules.market.hours*3600000;
const key=m=>[m.era??1,m.window].join('/');
const stamp = record => record.era === undefined ? {} : {era:record.era};
const grant = m => ({window:m.window, claims:[...m.claims], ...stamp(m)});

export function validateSave(value, catalog) {
  if (!value || ![1, 2, SAVE_VERSION].includes(value.version) || !Array.isArray(value.ledger) || ![...catalog.registry.values()].some(policy=>policy.packs.has(value.pack))
      || typeof value.settings?.sound !== 'boolean' || !['system', 'full', 'reduced'].includes(value.settings?.motion)) {
    throw new Error('存档格式或版本不匹配');
  }
  const market = value.version === 1 ? emptySave().market : value.market;
  const { claims: quota } = history(catalog,market??{}).rules.market;
  if (!market || !Array.isArray(market.claims) || market.claims.length > quota
      || (market.window === null ? market.claims.length !== 0 : !Number.isSafeInteger(market.window) || market.window < 0 || market.window > marketWindow(history(catalog,market), 8.64e15))
      || market.claims.some(id => id === 'base' || !history(catalog,market).packs.has(id))) throw new Error('存档含有无效市场记录');
  const migrating = value.version < SAVE_VERSION;
  const past = migrating ? [] : market.past;
  if (!Array.isArray(past) || (market.window === null && past.length)) throw new Error('存档缺少市场记录');
  let nextStart = 0;
  for (const entry of [...past, ...(market.window === null ? [] : [market])]) {
    if (!entry) throw new Error('存档含有无效市场记录');
    const rotation = history(catalog,entry);
    if (!Number.isSafeInteger(entry?.window) || entry.window<0 || startOf(catalog,entry)<nextStart || startOf(catalog,entry)>8.64e15 ||
        !Array.isArray(entry.claims) || entry.claims.length > rotation.rules.market.claims ||
        entry.claims.some(id => !offeredAt(rotation, entry.window).has(id))) throw new Error('存档含有无效市场记录');
    nextStart = startOf(catalog,entry)+rotation.rules.market.hours*3600000;
  }
  const stock = new Map();
  const grants = [...past, market];
  const retained = new Set(grants.map(key));
  let cursor = 0, xp = 0, modern = false;
  const ids = new Set();
  const ledger = value.ledger.map(batch => {
    const table = history(catalog,batch??{}).packs;
    const pack = table.get(batch?.pack);
    if (!pack || (pack.closed && !migrating && !batch.legacy) || typeof batch.id !== 'string' || !/^[\w-]{12,64}$/.test(batch.id)
        || ids.has(batch.id) || !Number.isSafeInteger(batch.at) || batch.at < 0 || batch.at > 8.64e15
        || !Array.isArray(batch.cards) || batch.cards.length < 1 || batch.cards.length > 10
        || batch.cards.some(id => !(migrating||batch.legacy ? pack.members : pack.allowed).has(id))) {
      throw new Error('存档含有无效抽卡记录');
    }
    ids.add(batch.id);
    const policy = history(catalog,batch);
    const record = { ...stamp(batch), id: batch.id, pack: batch.pack, at: batch.at, cards: [...batch.cards] };
    const special = batch.pack !== 'base';
    const window = marketWindow(policy, batch.at);
    // Before market quotas existed, v1 draws carried no window. V2 exports
    // can include unmarked V1 draws even after their first market claim.
    const preMarket = value.version === 2 && special && batch.window === undefined;
    const legacy = preMarket ? 1 : migrating ? value.version : batch.legacy;
    if (legacy !== undefined) {
      if (batch.era !== undefined || modern || ![1,2].includes(legacy) || batch.rewards !== undefined) throw new Error('旧存档记录异常');
      record.legacy = legacy;
    } else modern = true;
    if ((!special || legacy === 1) && batch.window !== undefined) throw new Error('基础包不消耗库存');
    if (special && legacy !== 1) {
      // V2 only kept its last window. Earlier spent windows have no restorable balance.
      if ((!migrating || batch.window !== undefined) && batch.window !== window) throw new Error('无效市场抽卡记录');
      record.window = window;
      if (!legacy || retained.has(key(batch))) {
        while (cursor < grants.length && grants[cursor].window !== null && startOf(catalog,grants[cursor]) <= batch.at) {
          const issued=grants[cursor++];
          for (const id of issued.claims) credit(stock,id,history(catalog,issued).rules.claimUnits);
        }
        if ((stock.get(batch.pack) ?? 0) < batch.cards.length) throw new Error('存档含有无效市场抽卡记录');
        credit(stock, batch.pack, -batch.cards.length);
      } else if (market.window === null || batch.at >= startOf(catalog,market)+history(catalog,market).rules.market.hours*3600000) throw new Error('无效市场抽卡记录');
    }
    const before = xp;
    for (const id of record.cards) xp += cardXp(record, id, catalog);
    const pools = legacy ? [] : rewardPools(policy, before, xp);
    const prizes = batch.rewards ?? [];
    if (!Array.isArray(prizes) || prizes.length !== pools.length || pools.some((pool,i) => !pool.includes(prizes[i]))) {
      throw new Error('存档含有无效升级奖励');
    }
    if (prizes.length) record.rewards = [...prizes];
    for (const id of prizes) credit(stock,id,policy.rules.rewardUnits);
    return record;
  });
  const pack = catalog.packs.get(value.pack)?.closed==='' ? value.pack : 'base';
  return { ...(value.printBook===undefined?{}:{printBook:validateBook(value.printBook,catalog,ledger)}), version: SAVE_VERSION, ledger, settings: { sound: value.settings.sound, motion: value.settings.motion }, pack, market: { ...grant(market), past: past.map(grant) } };
}

export function parseSave(text, catalog) {
  checkSize(text);
  return validateSave(JSON.parse(text), catalog);
}

function validWeights(values, length) {
  return Array.isArray(values) && values.length === length && values.every(n => Number.isFinite(n) && n >= 0)
    && Math.abs(values.reduce((a, b) => a + b, 0) - 100) < 1e-8;
}

export function createCatalog(cards, teams, packs, rules, previous) {
  const unique = rows => {
    const byId = new Map(rows.map(row => [row.id, row]));
    if (byId.size !== rows.length) throw new Error('卡牌或卡包 ID 重复');
    return byId;
  };
  const length = rules.tiers.length;
  const market = rules.market;
  if (length !== 5 || new Set(rules.tiers).size !== length || !validWeights(rules.start, length)
      || !validWeights(rules.mature, length) || rules.xpPerCard?.length !== length || !rules.xpPerCard.every(value => Number.isSafeInteger(value) && value > 0)
      || rules.start.some(n => n === 0) || rules.mature.some(n => n === 0)
      || !Number.isSafeInteger(rules.matureLevel) || rules.matureLevel < 2 || !(rules.curve > 0)
      || !Number.isSafeInteger(rules.xpPerLevel) || rules.xpPerLevel < 1
      || !market || !['hours', 'claims', 'rotationSize', 'minimumCards', 'minimumTiers', 'topRateCap', 'urRateCap', 'xpPerCard']
        .every(key => Number.isSafeInteger(market[key]) && market[key] > 0)
      || drawStock(market.claims) !== market.claims || market.xpPerCard > Math.min(...rules.xpPerCard)) throw new Error('稀有度或市场配置无效');
  for(const k of ['bonusEvery','claimUnits','rewardUnits']){
    if(rules[k]!==undefined && (!Number.isSafeInteger(rules[k])||rules[k]<1||rules[k]>10000))throw Error('奖励配置无效');
  }
  if (cards.some(card => !teams[card.team] || !rules.tiers.includes(card.rarity))) throw new Error('卡牌战队或稀有度无效');
  const byPack = packs.map(pack => {
    const { team, lane, honor, throughYear } = pack.filter;
    const eligible = cards.filter(card => (!team || card.team === team) && (!lane || card.lane === lane)
      && (!honor || card.tags.includes(honor)) && (!throughYear || card.year <= throughYear));
    const pools = rules.tiers.map(tier => eligible.filter(card => card.rarity === tier));
    if (pack.id === 'base') {
      if (pools.some(pool => !pool.length)) throw new Error('基础卡包缺少必要稀有度');
      return { ...pack, eligible, pools, closed: '' };
    }
    const supported = pools.filter(pool => pool.length).length;
    let closed = '';
    if (eligible.length < market.minimumCards || supported < market.minimumTiers) closed = '待扩充';
    else if (!validWeights(pack.weights, length) || pack.weights.some((weight, i) => weight > 0 && !pools[i].length)
      || pack.weights[3] + pack.weights[4] > market.topRateCap || pack.weights[4] > market.urRateCap) closed = '概率待配置';
    return { ...pack, eligible: closed ? eligible : pools.flatMap((pool, i) => pack.weights[i] ? pool : []), pools, closed };
  });
  const packMap = unique(byPack);
  if (!Array.isArray(rules.bonusPacks) || !rules.bonusPacks.length ||
      rules.bonusPacks.some(id => id === 'base' || !packMap.has(id))) throw new Error('升级奖励配置无效');
  if (!packMap.has('base')) throw new Error('缺少基础卡包');
  const catalog = { cards: unique(cards), teams, packs: packMap, rules, specials: byPack.filter(pack => pack.id !== 'base' && !pack.closed) };
  register(catalog,previous);
  return catalog;
}

function marketWindow(catalog, at) {
  return Math.floor(at / (catalog.rules.market.hours * 3_600_000));
}

function offeredAt(catalog, window) {
  const rules = catalog.rules.market;
  const count = catalog.specials.length;
  const start = (window % (count || 1)) * rules.rotationSize % (count || 1);
  return new Set(Array.from({ length: Math.min(count, rules.rotationSize) }, (_, index) => catalog.specials[(start + index) % count].id));
}

function credit(stock, id, delta = 1) {
  stock.set(id, (stock.get(id) ?? 0) + delta);
}

function cardXp(batch, id, catalog) {
  const {rules} = history(catalog,batch);
  if (batch.pack !== 'base' && batch.legacy !== 1) return rules.market.xpPerCard;
  const tier = history(catalog,batch).tiers.get(id);
  return (batch.legacy ? [1,2,3,5,8] : rules.xpPerCard)[tier];
}

export function rewardPools(catalog, before, after) {
  const pools = [];
  for (let lv = levelFor(before,catalog.rules)+1; lv <= levelFor(after,catalog.rules); lv++) {
    const ids = catalog.specials.map(p => p.id);
    if (!ids.length) break;
    pools.push(ids);
    const bonus = ids.filter(id => catalog.rules.bonusPacks.includes(id));
    if (lv % (catalog.rules.bonusEvery??5) === 0) pools.push(bonus.length ? bonus : ids);
  }
  return pools;
}

export function marketStatus(save, catalog, at = Date.now()) {
  const prior=history(catalog,save.market);
  const window=marketWindow(catalog,at);
  const oldWindow=marketWindow(prior,at);
  const frozen=save.market.window!==null && oldWindow<save.market.window;
  // A longer new period may start before the last old period. Wait until
  // the first non-overlapping boundary instead of granting the quota twice.
  const overlaps=save.market.window!==null && !frozen && oldWindow>save.market.window &&
    window*catalog.rules.market.hours < (save.market.window+1)*prior.rules.market.hours;
  const continuing=save.market.window===oldWindow;
  const rotation=continuing?prior:catalog;
  const rules=rotation.rules.market;
  const claims=continuing?save.market.claims:[];
  const grantWindow=continuing?oldWindow:window;
  const stock = new Map();
  const retained = new Set();
  for (const grant of [...save.market.past, save.market]) {
    retained.add(key(grant));
    for (const id of grant.claims) credit(stock,id,history(catalog,grant).rules.claimUnits);
  }
  for (const batch of save.ledger) {
    if (batch.window !== undefined && (!batch.legacy || retained.has(key(batch)))) credit(stock,batch.pack,-batch.cards.length);
    for (const id of batch.rewards ?? []) credit(stock,id,history(catalog,batch).rules.rewardUnits);
  }
  const offered=offeredAt(rotation,grantWindow);
  const next=frozen?startOf(catalog,save.market)+prior.rules.market.hours*3600000:
    (grantWindow+1)*rules.hours*3600000;
  return {window,grantWindow,continuing,claims,stock,offered,remaining:frozen||overlaps?0:rules.claims-claims.length,
    next:Math.min(8.64e15,next),frozen};
}

export function claimPack(save, catalog, packId, at = Date.now()) {
  const status = marketStatus(save, catalog, at);
  if (!status.offered.has(packId)) throw new Error('本轮没有开放这个卡包');
  if (!status.remaining) throw new Error('本轮领取额度已用完');
  const past = save.market.window !== null && !status.continuing
    ? [...save.market.past, grant(save.market)] : save.market.past;
  return { ...save, pack: packId, market: { ...stamp(status.continuing ? save.market : catalog), past, window: status.grantWindow, claims: [...status.claims, packId] } };
}

export function tally(save, catalog, limit = save.ledger.length) {
  const counts = new Map();
  let xp = 0;
  let total = 0;
  for (let i = 0; i < limit; i++) {
    const batch = save.ledger[i];
    for (const id of batch.cards) {
      xp += cardXp(batch, id, catalog);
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
  if (pack.closed) return catalog.rules.tiers.map(() => 0);
  if (pack.id !== 'base') return pack.weights.map(weight => weight / 100);
  const { start, mature, matureLevel, curve } = catalog.rules;
  const progress = -Math.expm1(-curve * (Math.max(1, Math.min(level, matureLevel)) - 1)) / -Math.expm1(-curve * (matureLevel - 1));
  return start.map((weight, i) => (weight + (mature[i] - weight) * progress) / 100);
}

function pickTier(weights, random) {
  let cursor = random();
  for (let i = 0; i < weights.length; i++) {
    cursor -= weights[i];
    if (cursor < 0) return i;
  }
  return weights.findLastIndex(weight => weight > 0);
}

export function sampleCard(pack, odds, random, owned = null) {
  const tier = pickTier(odds, random);
  const pool = pack.pools[tier];
  const first = pool[Math.floor(random() * pool.length)];
  const retry = pack.id !== 'base' && owned?.(first);
  return { tier, card: retry ? pool[Math.floor(random() * pool.length)] : first };
}

export function draw(save, catalog, { packId, count, protect = false, random = Math.random, id = crypto.randomUUID(), at = Date.now() }) {
  const pack = catalog.packs.get(packId);
  if (!pack || !Number.isSafeInteger(count) || count < 1 || drawStock(count) !== count || save.ledger.some(batch => batch.id === id)) {
    throw new Error('无效抽卡请求');
  }
  if (pack.closed) throw new Error('此卡包暂未开放');
  const market = pack.id === 'base' ? null : marketStatus(save, catalog, at);
  if (market?.frozen) throw new Error('请校准设备时间，或选择免费基础包');
  if (market && (market.stock.get(packId) ?? 0) < count) throw new Error('卡包不足，请前往市场');
  const { counts, xp } = tally(save, catalog);
  let runningXp = xp;
  const results = Array.from({ length: count }, () => {
    const { tier, card } = sampleCard(pack, probabilities(catalog, pack, levelFor(runningXp, catalog.rules)), random,
      catalog.trial && protect ? candidate => counts.has(candidate.id) : null);
    const copies = (counts.get(card.id) ?? 0) + 1;
    counts.set(card.id, copies);
    runningXp += market ? catalog.rules.market.xpPerCard : catalog.rules.xpPerCard[tier];
    return { card, copies };
  });
  const batch = { ...stamp(catalog), id, pack: pack.id, at, cards: results.map(result => result.card.id) };
  if (market) batch.window = market.window;
  const pools = rewardPools(catalog, xp, runningXp);
  if (pools.length) batch.rewards = pools.map(pool => pool[Math.floor(random() * pool.length)]);
  return { xpBefore: xp, xpAfter: runningXp, save: { ...save, pack: pack.id, ledger: [...save.ledger, batch] }, batch, results };
}
