import { scaleEncounter } from '../data/ascension.js';
import { ELITES, eliteAtCrossroads } from '../data/elites.js';
import { BAG_COMPOSITION, LETTER_TIERS } from '../data/letters.js';
import { RELIC_CATALOG, RELIC_ORDER } from '../data/relics.js';
import { createSeededRng } from './seeded-rng.js';

export const RARITY_PRICE = { common: 30, rare: 50, legendary: 75 };

export function scopedRng({ seed, ascension }, scope) {
  return createSeededRng(`${seed}:A${ascension}:${scope}`);
}

export function buildRouteMap(state, crossroadsIndex) {
  const rng = scopedRng(state, 'route');
  const shrineFirst = rng.int(2) + 1;
  const choices = [];
  // Resolve each preceding crossroads as well so later picks never depend on earlier choices.
  for (let i = 0; i <= crossroadsIndex; i++) {
    const eligible = ELITES.filter((elite) => elite.hpByCrossroads[i]);
    const elite = eligible[rng.int(eligible.length)];
    const order = rng.shuffle(['elite', 'shop', i === 3 || i === shrineFirst ? 'shrine' : 'rest']);
    if (i !== crossroadsIndex) continue;
    const encounter = scaleEncounter(eliteAtCrossroads(elite, i), state.ascension);
    const elitePreview = { ...encounter, passive: encounter.passiveTitle };
    const nodes = {
      elite: { title: elite.name, subtitle: '+45 Embers · relic draft with ≥1 Rare+ · loss ends the run', dangerTag: 'DANGER', elitePreview },
      shop: { title: 'Peddler', subtitle: 'Trade relics and gild letters.', dangerTag: 'SHOP' },
      rest: { title: 'Hearth', subtitle: 'Take one free forge boon.', dangerTag: 'SAFE' },
      shrine: { title: 'Runic Shrine', subtitle: 'Transmute a relic, enrich the bag, or take Embers.', dangerTag: 'GAMBLE' },
    };
    for (const kind of order) choices.push({ id: `${i}:${kind}`, kind, ...nodes[kind] });
  }
  return { crossroadsIndex, choices, visited: state.routeMap.visited };
}

export function unownedRelics(state, rng) {
  const owned = new Set(state.relics.map(({ id }) => id));
  return rng.shuffle(RELIC_ORDER).filter((id) => !owned.has(id)).map((id) => RELIC_CATALOG[id]);
}

export function buildShop(state, rerollCount) {
  const rng = scopedRng(state, `shop:${state.actIndex}:${rerollCount}`);
  const price = (base) => state.ascension >= 2 ? Math.ceil(base * 120 / 100) : base;
  const letters = Object.keys(BAG_COMPOSITION).filter((letter) => BAG_COMPOSITION[letter] >= 2);
  const letter = letters[rng.int(letters.length)];
  const items = unownedRelics(state, rng).slice(0, 3).map((relic, slot) => ({
    slotId: `relic-${slot}`, kind: 'relic', cost: price(RARITY_PRICE[relic.rarity]), sold: false, relic,
  }));
  items.push({ slotId: 'gild', kind: 'gild', cost: price(25), sold: false, letter, bonus: 2 });
  return { items, rerollCount, rerollCost: price(15) };
}

export function buildRest(state) {
  const letters = Object.keys(LETTER_TIERS).filter((letter) => LETTER_TIERS[letter] === 1);
  const choices = scopedRng(state, `rest:${state.actIndex}`).shuffle(letters).slice(0, 3);
  return { options: [
    { id: 'bellows', title: 'Stoke Bellows', detail: '+1 Reforge for the next Warden.' },
    ...choices.map((letter) => ({ id: 'temper', letter, title: `Temper ${letter}`, detail: `+1 pt to every ${letter} in the bag.` })),
    { id: 'embers', title: 'Rake Embers', detail: '+35 Embers.' },
  ] };
}

export function buildShrine(state) {
  return { options: [
    { id: 'transmute', title: 'Transmute', detail: 'Trade one relic for a random higher-rarity relic.',
      eligibleRelicIds: state.relics.filter(({ rarity }) => rarity !== 'legendary').map(({ id }) => id) },
    { id: 'gold_vein', title: 'Gold Vein', detail: 'Add one K and one X to the bag.' },
    { id: 'pass', title: 'Pass', detail: '+20 Embers.' },
  ] };
}
