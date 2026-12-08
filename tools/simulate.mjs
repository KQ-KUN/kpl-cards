import { emptySave, levelFor, marketStatus, probabilities, sampleCard } from '../src/engine.mjs';

export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function sampleRates(catalog, pack, level, size, random) {
  const odds = probabilities(catalog, pack, level);
  const counts = odds.map(() => 0);
  const cards = new Map();
  for (let i = 0; i < size; i++) {
    const { tier, card } = sampleCard(pack, odds, random);
    counts[tier]++;
    cards.set(card.id, (cards.get(card.id) ?? 0) + 1);
  }
  return { odds, counts, cards };
}

export function simulateProgress(catalog, minutes, days, runs, random) {
  const base = catalog.packs.get('base');
  const pulls = minutes * 4;
  const day = 86_400_000;
  const from = Date.parse('2026-12-08T12:00:00+08:00');
  const rotations = Array.from({ length: days }, (_, i) => [...marketStatus(emptySave(), catalog, from + day * i).offered]
    .map(id => catalog.packs.get(id)));
  let complete = 0, owned = 0, ssr = 0, ur = 0, anyUR = 0, medianXp = [];
  for (let run = 0; run < runs; run++) {
    const seen = new Set();
    let xp = 0, high = 0, top = 0;
    for (const available of rotations) {
      for (let i = 0; i < pulls; i++) {
        let pack = base;
        if (i < catalog.rules.market.claims && available.length) {
          let best = -1;
          for (const candidate of available) {
            const odds = probabilities(catalog, candidate, 1);
            const chance = candidate.pools.reduce((total, pool, tier) => total + (odds[tier] || 0) * (pool.length ? pool.filter(card => !seen.has(card.id)).length / pool.length : 0), 0);
            if (chance > best) { pack = candidate; best = chance; }
          }
        }
        const { tier, card } = sampleCard(pack, probabilities(catalog, pack, levelFor(xp, catalog.rules)), random);
        seen.add(card.id);
        xp += pack === base ? catalog.rules.xpPerCard[tier] : catalog.rules.market.xpPerCard;
        if (tier === 3) high++;
        if (tier === 4) top++;
      }
    }
    owned += seen.size;
    ssr += high;
    ur += top;
    if (top) anyUR++;
    if (seen.size === catalog.cards.size) complete++;
    medianXp.push(xp);
  }
  medianXp.sort((a, b) => a - b);
  const specials = Math.min(pulls, catalog.rules.market.claims) * rotations.filter(rotation => rotation.length).length;
  return { minutes, days, pulls: pulls * days, specials, owned: owned / runs, ssr: ssr / runs, ur: ur / runs,
    anyUR: anyUR / runs, complete: complete / runs, medianLevel: levelFor(medianXp[Math.floor(runs / 2)], catalog.rules) };
}
