import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { summarizeDraw } from '../src/batch.mjs';
import { createCatalog, draw, emptySave, levelFor, parseSave, probabilities, tally } from '../src/engine.mjs';

const json = async name => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url)));
const inputs = await Promise.all(['cards', 'teams', 'packs', 'rarities'].map(json));
const catalog = createCatalog(...inputs);
const choose = (save, packId, count, value = 0) => draw(save, catalog, { packId, count, random: () => value });

test('20 uniquely numbered player/season/team cards, all tiers, and packaged portraits', async () => {
  const cards = [...catalog.cards.values()];
  assert.equal(cards.length, 20);
  assert.deepEqual(cards.map(card => card.serial), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(new Set(cards.map(card => card.team)).size, 10);
  assert.equal(new Set(cards.map(card => card.rarity)).size, 5);
  await Promise.all(cards.map(card => access(new URL(`../${card.portrait}`, import.meta.url))));
});

test('each theme samples only eligible cards, with exact odds normalized to its nonempty pools', () => {
  for (const pack of catalog.packs.values()) {
    const odds = probabilities(catalog, pack, 1);
    assert.ok(Math.abs(odds.reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
    for (const position of [0, .125, .25, .5, .75, .875, .9999999999]) {
      const record = choose(emptySave(), pack.id, 10, position);
      for (const { card } of record.results) {
        assert.ok(pack.eligible.some(entry => entry.id === card.id), `${card.id} outside ${pack.id}`);
        if (pack.filter.lane) assert.equal(card.lane, pack.filter.lane);
        if (pack.filter.team) assert.equal(card.team, pack.filter.team);
        if (pack.filter.honor) assert.ok(card.tags.includes(pack.filter.honor));
        if (pack.filter.throughYear) assert.ok(card.year <= pack.filter.throughYear);
      }
    }
  }
});

test('changing the base weights changes outcomes and high tiers grow with level', () => {
  const base = catalog.packs.get('base');
  const early = probabilities(catalog, base, 1);
  const late = probabilities(catalog, base, 25);
  assert.ok(late[4] > early[4] && late[3] > early[3] && late[0] < early[0]);
  assert.deepEqual(late, probabilities(catalog, base, 999));
  const changed = createCatalog(...inputs.slice(0, 3), { ...inputs[3], start: [1, 1, 1, 1, 100] });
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
  const { save } = choose(emptySave(), 'fmvp', 10);
  assert.deepEqual(parseSave(JSON.stringify(save), catalog), save);
  const duplicate = { ...save, ledger: [...save.ledger, ...save.ledger] };
  assert.throws(() => parseSave(JSON.stringify(duplicate), catalog), /无效抽卡记录/);
  save.ledger[0].cards[0] = 'undefined-card';
  assert.throws(() => parseSave(JSON.stringify(save), catalog), /无效抽卡记录/);
  assert.throws(() => parseSave('{"version":42}', catalog), /存档格式/);
});
