import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCatalog } from '../src/engine.mjs';
import { sampleRates, seeded } from '../tools/simulate.mjs';

const inputs = await Promise.all(['cards', 'teams', 'packs', 'rarities'].map(name => readFile(new URL(`../data/${name}.json`, import.meta.url)).then(JSON.parse)));
const catalog = createCatalog(...inputs);

test('seeded Monte Carlo matches audited rates and never leaks outside a pack', () => {
  const size = 250_000;
  const random = seeded(20261208);
  for (const pack of [catalog.packs.get('base'), ...catalog.specials]) {
    for (const level of pack.id === 'base' ? [1, 5, 10, 15, catalog.rules.matureLevel] : [1]) {
      const { odds, counts, cards } = sampleRates(catalog, pack, level, size, random);
      for (let tier = 0; tier < odds.length; tier++) {
        const p = odds[tier];
        const error = Math.abs(counts[tier] - size * p);
        assert.ok(error <= 6 * Math.sqrt(size * p * (1 - p)), `${pack.id}/${level}/${tier} out of tolerance`);
        if (!p) assert.equal(counts[tier], 0);
      }
      for (const [id, count] of cards) {
        assert.ok(pack.eligible.some(card => card.id === id), `${id} escaped ${pack.id}`);
        const card = catalog.cards.get(id);
        const tier = catalog.rules.tiers.indexOf(card.rarity);
        const p = odds[tier] / pack.pools[tier].length;
        assert.ok(Math.abs(count - size * p) <= 6 * Math.sqrt(size * p * (1 - p)), `${id} not uniform within tier`);
      }
    }
  }
});
