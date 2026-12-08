import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { summarizeDraw } from '../src/batch.mjs';
import { cardProbability, claimPack, createCatalog, draw, emptySave, levelFor, marketStatus, parseSave, probabilities, tally } from '../src/engine.mjs';
import { collectionGoals } from '../src/collections.mjs';

const json = async name => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url)));
const inputs = await Promise.all(['cards', 'teams', 'packs', 'rarities'].map(json));
const catalog = createCatalog(...inputs);
const choose = (save, packId, count, value = 0) => draw(save, catalog, { packId, count, random: () => value });
const at = Date.parse('2026-12-08T12:00:00+08:00');

test('20 uniquely numbered player/season/team cards, all tiers, and packaged portraits', async () => {
  const cards = [...catalog.cards.values()];
  assert.equal(cards.length, 20);
  assert.deepEqual(cards.map(card => card.serial), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(new Set(cards.map(card => card.team)).size, 10);
  assert.equal(new Set(cards.map(card => card.rarity)).size, 5);
  await Promise.all(cards.map(card => access(new URL(`../${card.portrait}`, import.meta.url))));
});

test('all 19 packages have exact configured odds or are explicitly closed', () => {
  assert.equal(catalog.packs.size, 19);
  assert.equal(catalog.specials.length, 10);
  for (const pack of catalog.packs.values()) {
    const odds = probabilities(catalog, pack, 1);
    if (pack.closed) {
      assert.deepEqual(odds, [0, 0, 0, 0, 0]);
      assert.throws(() => choose(emptySave(), pack.id, 1), /暂未开放/);
      continue;
    }
    assert.ok(Math.abs(odds.reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
    assert.deepEqual(odds, (pack.weights ?? catalog.rules.start).map(value => value / 100));
    assert.ok(odds.every((value, i) => !value || pack.pools[i].length));
    assert.ok(pack.id === 'base' || odds[4] <= .02);
  }
  assert.equal(catalog.packs.get('team-wolves').closed, '待扩充');
  const invalid = inputs[2].map(pack => pack.id === 'team-ttg' ? { ...pack, weights: [30, 30, 40, 0, 0] } : pack);
  const changed = createCatalog(inputs[0], inputs[1], invalid, inputs[3]);
  assert.equal(changed.packs.get('team-ttg').closed, '概率待配置');
});

test('changing the base weights changes outcomes and high tiers grow with level', () => {
  const base = catalog.packs.get('base');
  const early = probabilities(catalog, base, 1);
  const late = probabilities(catalog, base, 25);
  assert.ok(late[4] > early[4] && late[3] > early[3] && late[0] < early[0]);
  assert.deepEqual(late, probabilities(catalog, base, 999));
  const changed = createCatalog(...inputs.slice(0, 3), { ...inputs[3], start: [1, 1, 1, 1, 96] });
  assert.equal(draw(emptySave(), changed, { packId: 'base', count: 1, random: () => .5 }).results[0].card.rarity, 'UR');
});

test('one ledger append for ten draws, repeat counts, XP, and summary match', () => {
  const previous = emptySave();
  const { save, results } = choose(previous, 'base', 10);
  assert.equal(previous.ledger.length, 0);
  assert.equal(save.ledger.length, 1);
  assert.deepEqual(results.map(result => result.copies), [1,2,3,4,5,6,7,8,9,10]);
  const data = tally(save, catalog);
  assert.equal(data.total, 10);
  assert.equal(data.duplicates, 9);
  assert.equal(data.counts.size, 1);
  assert.equal(levelFor(data.xp, catalog.rules), 1);
  assert.equal(summarizeDraw(results.map(result => result.card), catalog.rules.tiers).counts[0], 10);
  assert.throws(() => draw(save, catalog, { packId: 'base', count: 1, id: save.ledger[0].id }), /无效抽卡请求/);
});

test('export and import round-trip, invalid identities and duplicate batches fail', () => {
  const { save } = draw(claimPack(emptySave(), catalog, 'fmvp', at), catalog, { packId: 'fmvp', count: 1, at });
  assert.deepEqual(parseSave(JSON.stringify(save), catalog), save);
  const duplicate = { ...save, ledger: [...save.ledger, ...save.ledger] };
  assert.throws(() => parseSave(JSON.stringify(duplicate), catalog), /无效抽卡记录/);
  save.ledger[0].cards[0] = 'undefined-card';
  assert.throws(() => parseSave(JSON.stringify(save), catalog), /无效抽卡记录/);
  assert.throws(() => parseSave('{"version":42}', catalog), /存档格式/);
});

test('special slots rotate, expire, and cannot inflate XP or bypass atomic quotas', () => {
  const fresh = emptySave();
  const initial = marketStatus(fresh, catalog, at);
  assert.equal(initial.next, Date.parse('2026-12-08T16:00:00+08:00'));
  assert.throws(() => draw(fresh, catalog, { packId: 'fmvp', count: 1, at }), /卡包不足/);
  assert.throws(() => claimPack(fresh, catalog, 'team-wolves', at), /没有开放/);
  const one = claimPack(fresh, catalog, 'fmvp', at);
  const two = claimPack(one, catalog, 'fmvp', at);
  assert.equal(marketStatus(two, catalog, at).stock.get('fmvp'), 2);
  assert.throws(() => claimPack(two, catalog, 'champion', at), /额度已用完/);
  assert.throws(() => draw(two, catalog, { packId: 'fmvp', count: 10, at }), /卡包不足/);
  const { save, results } = draw(two, catalog, { packId: 'fmvp', count: 2, at, random: () => .9999 });
  assert.ok(results.every(({ card }) => card.tags.includes('fmvp') && card.rarity === 'UR'));
  assert.equal(tally(save, catalog).xp, 2);
  assert.equal(marketStatus(save, catalog, at).stock.get('fmvp'), 0);
  assert.equal(marketStatus(save, catalog, at - 9 * 3_600_000).remaining, 0);
  assert.equal(marketStatus(one, catalog, initial.next).remaining, 2);
  assert.throws(() => draw(one, catalog, { packId: 'fmvp', count: 1, at: initial.next }), /卡包不足/);
  assert.notDeepEqual([...initial.offered], [...marketStatus(save, catalog, initial.next).offered]);
  const invalid = { ...save, market: { ...save.market, claims: ['fmvp'] } };
  assert.throws(() => parseSave(JSON.stringify(invalid), catalog), /无效市场抽卡记录/);
});

test('V0.1 inventory and earned XP survive, and goals count distinct cards', async () => {
  const card = [...catalog.cards.values()].find(row => row.id === 'fly-kpl2023s1-10001');
  const legacy = { version: 1, pack: 'team-wolves', settings: { sound: false, motion: 'system' },
    ledger: [{ id: 'old-batch-0001', pack: 'team-wolves', at, cards: [card.id, card.id] }] };
  const save = parseSave(JSON.stringify(legacy), catalog);
  assert.equal(save.version, 2);
  assert.equal(save.pack, 'base');
  assert.equal(tally(save, catalog).xp, 16);
  assert.equal(tally(save, catalog).counts.get(card.id), 2);
  const expanded = { ...catalog, champions: await json('champions') };
  const goals = collectionGoals(expanded, tally(save, catalog).counts);
  assert.equal(goals.roster.length, 9);
  assert.equal(goals.roster.find(event => event.id === 'KPL2023S1').owned, 1);
  assert.equal(goals.careers.find(person => person.name === 'Fly').owned, 1);
  assert.equal(goals.achievements.filter(goal => goal.unlocked).length, 2);
});

test('individual card odds sum to the pack odds and exclude unavailable cards', () => {
  for (const level of [1, 5, 25, 999]) {
    for (const pack of catalog.packs.values()) {
      const cards = [...catalog.cards.values()];
      const chances = cards.map(card => cardProbability(catalog, pack, card.id, level));
      assert.ok(Math.abs(chances.reduce((sum, value) => sum + value, 0) - (pack.closed ? 0 : 1)) < 1e-12);
      for (const card of cards) {
        const tier = catalog.rules.tiers.indexOf(card.rarity);
        const pool = pack.pools[tier];
        const expected = !pack.closed && pool.some(row => row.id === card.id)
          ? probabilities(catalog, pack, level)[tier] / pool.length : 0;
        assert.equal(cardProbability(catalog, pack, card.id, level), expected);
      }
    }
  }
  assert.equal(cardProbability(catalog, catalog.packs.get('base'), 'missing-card', 1), 0);
  const ur = [...catalog.cards.values()].find(card => card.rarity === 'UR');
  const base = catalog.packs.get('base');
  assert.ok(cardProbability(catalog, base, ur.id, 25) > cardProbability(catalog, base, ur.id, 1));
});
