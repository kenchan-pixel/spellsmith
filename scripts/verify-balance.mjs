import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as game from '../game/src/core/game-engine.js';
import { computeSpellDamage } from '../game/src/core/damage-formula.js';
import { getSeedBest, loadRecords, recordCompletedRun } from '../game/src/core/records.js';
import { buildRouteMap, buildShop, scopedRng } from '../game/src/core/route-map.js';
import { createBattleBag } from '../game/src/core/tile-bag.js';
import { scaleEncounter } from '../game/src/data/ascension.js';
import { BOSS_GAUNTLET, getBossTurnRules } from '../game/src/data/bosses.js';
import { LETTER_POINTS, VOWELS } from '../game/src/data/letters.js';
import { RELIC_CATALOG } from '../game/src/data/relics.js';
import { buildLexicon } from '../game/src/lexicon/lexicon.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const lexicon = buildLexicon(read('../game/data/words.txt').split('\n'), read('../game/data/roots.txt'));
const wordsByLetters = new Map();
for (const word of lexicon.words) {
  const key = [...word].sort().join('');
  if (!wordsByLetters.has(key)) wordsByLetters.set(key, []);
  wordsByLetters.get(key).push(word);
}
const damageValue = {
  prefix_anvil: 2, suffix_forge: 3, heavy_metal: 6, longbow_seal: 7, vowel_spark: 5,
  twin_tongs: 5, grammarian_glass: 3, echo_rune: 8, pure_forge: 10, starmetal_core: 8,
  magnum_seal: 7, bookend_crest: 5, final_strike: 10, master_bellows: 2,
  ember_tongs: 7, quench_oil: 11, patient_crucible: 10, twin_runes: 4, alphabet_sigil: 4,
  cadence_bell: 7, mirror_die: 3, runesmith_scroll: 6, feather_quill: 6,
  colossus_hammer: 4, gilded_die: 7, alchemist_gem: 7, obsidian_skull: 6,
  miser_purse: 8, ward_key: 3, seer_eye: 10,
};
const rating = (relic) => damageValue[relic.id];
const bestRelic = (offers) => [...offers].sort((a, b) => rating(b) - rating(a))[0];
const worstRelic = (owned) => [...owned].sort((a, b) => rating(a) - rating(b))[0];

function verifyContract() {
  assert.equal(Object.keys(RELIC_CATALOG).length, 30);
  for (const word of ['ACTIVE', 'SIMPLY', 'QUIZZES', 'DINGHY']) assert(lexicon.words.has(word));
  for (const word of ['FINDED', 'SPENDED']) assert(!lexicon.words.has(word));
  assert.deepEqual(lexicon.origins.get('FORGED'), { root: 'FORGE', inflected: true });

  const [iron, censor, , mirror, finale] = BOSS_GAUNTLET;
  const evaluate = (template, turn, word, ids = [], bossMods = {}, tileMods = {}) =>
    computeSpellDamage({
      boss: { ...template, hp: template.maxHp, ...bossMods }, turn, lexicon,
      tiles: [...word].map((letter) => ({ letter, basePoints: LETTER_POINTS[letter], ...tileMods })),
      relics: ids.map((id) => RELIC_CATALOG[id]),
    });
  const dampened = evaluate(mirror, 3, 'LEVEL', ['mirror_die', 'echo_rune', 'ember_tongs'],
    { lastWordLength: 5 }, { turnsHeld: 1 });
  assert.equal(dampened.effectiveMult, 2);
  assert.equal(dampened.finalDamage, dampened.base + 10);
  assert.deepEqual(dampened.warnings.map(({ kind }) => kind), ['DAMPEN', 'MIRROR']);
  assert.equal(evaluate(mirror, 2, 'REST').reasonCode, 'LOCKED_TILE');
  assert.equal(evaluate(finale, 6, 'ORE', [], { usedWords: ['ORE'] }).reasonCode, 'REPEATED_WORD');
  assert.equal(evaluate(finale, 6, 'ORE').finalDamage, 9);
  assert.equal(evaluate(scaleEncounter(finale, 5), 5, 'ORE').finalDamage, 9);
  assert.equal(evaluate(finale, 5, 'ORE').warnings[0].kind, 'SILENCE');
  assert.equal(evaluate(iron, 2, 'ORE').finalDamage, 3);
  assert.equal(evaluate(censor, 2, 'RUST', ['obsidian_skull'], {}, { hexed: true }).effectiveMult, 1);
  const seer = evaluate(censor, 2, 'RUST', ['obsidian_skull', 'seer_eye'], {}, { hexed: true });
  assert(seer.pierced && seer.effectiveMult === 2);

  const title = game.createRunState('CONTRACT', lexicon);
  for (let level = 0; level <= 5; level++) assert.equal(game.setRunAscension(title, level).ascension, level);
  const draft = game.enterStarterDraft(title);
  const battle = game.chooseDraftRelic(draft, 'pure_forge');
  const shuffled = game.shuffleRackOrder(battle);
  const before = JSON.stringify(battle.hand);
  const forge = (state, word) => [...word].reduce(game.forgeTileByLetter, state);
  const cast = greedyCast(battle);
  assert(cast?.preview.finalDamage > 0);
  const played = game.castForgedWord(cast.next);
  const shuffledPlayed = game.castForgedWord(forge(shuffled, cast.preview.analysis.word));
  assert.deepEqual(shuffledPlayed.bag, played.bag);
  const byId = (a, b) => a.id.localeCompare(b.id);
  assert.deepEqual([...shuffledPlayed.hand].sort(byId), [...played.hand].sort(byId));
  assert.deepEqual(shuffledPlayed.draftOffers, played.draftOffers);
  assert.equal(JSON.stringify(battle.hand), before);
  for (let i = 0; i < 4; i++) assert.deepEqual(buildRouteMap(battle, i), buildRouteMap(shuffled, i));
  assert.deepEqual(buildShop(battle, 0), buildShop(shuffled, 0));
  assert.equal(buildShop(game.setRunAscension(title, 2), 0).rerollCost, 18);

  const owned = Object.values(RELIC_CATALOG).slice(0, 5);
  const campaign = { ...battle, phase: 'map', embers: 200, relics: owned };
  const crossroads = (index) => ({ ...campaign, actIndex: index, routeMap: buildRouteMap(campaign, index) });
  const visit = (state, kind) => game.chooseRouteNode(state, state.routeMap.choices.find((node) => node.kind === kind).id);
  const peddler = visit(crossroads(0), 'shop');
  const gild = peddler.shop.items.find(({ kind }) => kind === 'gild');
  assert.equal(game.buyShopItem(peddler, gild.slotId).bagGilds[gild.letter], 2);
  const purchase = peddler.shop.items.find(({ kind }) => kind === 'relic');
  const pending = game.buyShopItem(peddler, purchase.slotId);
  assert.equal(pending.pendingRelicReplace.id, purchase.relic.id);
  assert.equal(game.leaveShop(pending), pending);
  assert.equal(game.resolveRelicReplace(pending, null).embers, pending.embers + 25);
  const replaced = game.resolveRelicReplace(pending, owned[0].id);
  assert.deepEqual(replaced.relics, [purchase.relic, ...owned.slice(1)]);
  assert.equal(replaced.embers, pending.embers + 15);
  assert.equal(game.sellOwnedRelic(replaced, owned[1].id).relics.length, 4);
  assert.deepEqual(game.rerollShop(peddler), game.rerollShop(peddler));
  assert.equal(game.rerollShop(peddler).embers, peddler.embers - 15);
  const hearth = visit(crossroads(0), 'rest');
  const { letter: tempered } = hearth.rest.options.filter(({ id }) => id === 'temper').at(-1);
  assert.equal(game.chooseRestOption(hearth, `temper:${tempered}`).bagMods.letterBonus[tempered], 1);
  assert.equal(game.chooseRestOption(hearth, 'bellows').reforgesMax, 3);
  const shrine = visit(crossroads(3), 'shrine');
  assert.deepEqual(game.chooseShrineOption(shrine, 'gold_vein').bagMods.extraLetters, ['K', 'X']);
  assert.notEqual(game.chooseShrineOption(shrine, `transmute:${owned[0].id}`).relics[0].rarity, 'common');

  const bag = createBattleBag(scopedRng(title, 'test'), { letterBonus: { E: 1 }, extraLetters: ['K', 'X'] }, { E: 2 });
  assert.equal(bag.filter(({ letter, bonusPoints }) => letter === 'E' && bonusPoints === 3).length, 2);
  assert.equal(bag.filter(({ letter, bonusPoints }) => letter === 'E' && bonusPoints === 1).length, 9);
  assert.equal(bag.filter(({ letter }) => letter === 'X').length, 2);

  let storage = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => storage, setItem: (_, value) => { storage = value; },
  } });
  try {
    const summary = { ...played, phase: 'summary', outcome: 'victory', stats: { ...played.stats, grade: 'S' } };
    const saved = recordCompletedRun(summary);
    assert(saved.isNewBestGrade && saved.isNewBestWord && saved.isNewBestTurns);
    assert.deepEqual(recordCompletedRun({ ...summary }), saved);
    assert.equal(getSeedBest('contract').wins, 1);
    assert.equal(loadRecords().global.topSpells[0].word, cast.preview.analysis.word);
    assert.equal(loadRecords().global.totalVictories, 1);
  } finally {
    delete globalThis.localStorage;
  }
}

function greedyCast(state) {
  const rack = state.hand.map((tile, i) => ({ tile, i })).filter(({ tile }) => !tile.locked)
    .sort((a, b) => a.tile.letter.localeCompare(b.tile.letter));
  const seen = new Set();
  let best = null;
  for (let subset = 1; subset < (1 << rack.length); subset++) {
    const letters = rack.filter((_, i) => subset & (1 << i)).map(({ tile }) => tile.letter).join('');
    if (letters.length < 3 || seen.has(letters)) continue;
    seen.add(letters);
    for (const word of wordsByLetters.get(letters) ?? []) {
      let next = state;
      for (const letter of word) next = game.forgeTileByLetter(next, letter);
      const preview = game.evaluateCurrentAnvil(next);
      if (!preview.valid) continue;
      if (!best || preview.finalDamage > best.preview.finalDamage ||
        (preview.finalDamage === best.preview.finalDamage && word.length > best.preview.analysis.length)) {
        best = { next, preview };
      }
    }
  }
  return best;
}

function fightTurn(state) {
  const rules = getBossTurnRules(state.boss, state.turn);
  assert.equal(state.hand.length, 9);
  assert(state.hand.every((tile) => tile && tile.locked === rules.lockedLetters.includes(tile.letter)));
  assert(state.hand.filter((tile) => !tile.locked && VOWELS.has(tile.letter)).length >= 2, 'unlocked vowel floor');
  assert(!state.hand.some(({ letter }) => letter === 'Q') || state.hand.some(({ letter }) => letter === 'U'), 'Q/U pair');
  let best = greedyCast(state);
  const required = Math.ceil(state.boss.hp / (state.boss.turns - state.turn + 1));
  const damageFloor = Math.min(state.boss.hp, Math.max(12, Math.min(26, required)));
  if (state.reforgesLeft > 0 && (!best || best.preview.finalDamage < damageFloor)) {
    const used = new Set(best?.next.anvilRackIndices ?? []);
    const keys = state.relics.some(({ id }) => id === 'ward_key');
    const candidates = state.hand.map((tile, i) => ({ tile, i })).filter(({ tile }) => keys || !tile.locked)
      .sort((a, b) => {
        const rank = ({ tile, i }) => Number(tile.hexed || tile.rusted) * 4 + Number(!used.has(i)) * 2
          + Number(!VOWELS.has(tile.letter));
        return rank(b) - rank(a);
      });
    for (const { i } of candidates.slice(0, state.reforgeSwapLimit)) state = game.toggleReforgeCandidate(state, i);
    state = game.commitReforgeSwap(state);
    best = greedyCast(state);
  }
  if (!best) {
    assert(!game.hasAnyPlayableWord(state));
    return game.scrapTurnFallback(state);
  }
  assert(game.hasAnyPlayableWord(state));
  let cast = game.castForgedWord(best.next);
  if (cast.confirmZeroCast) cast = game.castForgedWord(cast);
  assert.equal(cast.lastCastMeta.damage, best.preview.finalDamage);
  return cast;
}

function advance(state, visits) {
  if (state.pendingRelicReplace) {
    const worst = worstRelic(state.relics);
    return game.resolveRelicReplace(state, rating(state.pendingRelicReplace) > rating(worst) ? worst.id : null);
  }
  switch (state.phase) {
    case 'draft':
      assert.equal(state.draftOffers.length, 3);
      assert(state.draftOffers.filter(({ rarity }) => rarity === 'legendary').length <= 1);
      assert(state.draftOffers.some(({ kind }) => kind !== 'mult'));
      if (state.boss?.isElite) assert(state.draftOffers.some(({ rarity }) => rarity !== 'common'));
      return game.chooseDraftRelic(state, bestRelic(state.draftOffers).id);
    case 'map': {
      const choices = Object.fromEntries(state.routeMap.choices.map((node) => [node.kind, node]));
      const recentFight = state.bossRecords.at(-1);
      const strong = recentFight.turnsUsed <= (state.actIndex < 2 ? 2 : 3) && rating(bestRelic(state.relics)) >= 8;
      const node = (strong && choices.elite) || (state.relics.length === 5 && choices.shrine)
        || (state.embers >= 50 && choices.shop) || choices.rest || choices.shrine;
      visits[node.kind] = (visits[node.kind] ?? 0) + 1;
      return game.chooseRouteNode(state, node.id);
    }
    case 'shop': {
      const relics = state.shop.items.filter((item) => !item.sold && item.relic && item.cost <= state.embers
        && rating(item.relic) >= (state.relics.length < 5 ? 6 : rating(worstRelic(state.relics)) + 1));
      if (relics.length) return game.buyShopItem(state, relics.sort((a, b) => rating(b.relic) - rating(a.relic))[0].slotId);
      const gild = state.shop.items.find((item) => item.kind === 'gild' && !item.sold && item.cost <= state.embers);
      return gild ? game.buyShopItem(state, gild.slotId) : game.leaveShop(state);
    }
    case 'rest':
      return game.chooseRestOption(state, 'bellows');
    case 'shrine': {
      const worst = worstRelic(state.relics.filter(({ rarity }) => rarity !== 'legendary'));
      return game.chooseShrineOption(state, worst && rating(worst) <= 4 ? `transmute:${worst.id}` : 'gold_vein');
    }
    case 'battle':
      return fightTurn(state);
    default:
      throw new Error(`Unexpected phase: ${state.phase}`);
  }
}

function simulate(ascension, count, prefix) {
  let wins = 0;
  let turns = 0;
  let winningTurns = 0;
  const grades = { S: 0, A: 0, B: 0, C: 0, F: 0 };
  const visits = {};
  const defeats = {};
  for (let seed = 1; seed <= count; seed++) {
    let state = game.enterStarterDraft(game.createRunState(`${prefix}-${seed}`, lexicon, ascension));
    try {
      for (let i = 0; state.phase !== 'summary'; i++) {
        const next = advance(state, visits);
        assert(i < 150 && next !== state, `No progress at ${state.phase}`);
        assert(next.relics.length <= 5 && next.embers >= 0);
        assert.equal(new Set(next.relics.map(({ id }) => id)).size, next.relics.length);
        state = next;
      }
    } catch (error) {
      console.error(state.seed, `A${ascension}`, state.boss?.id, state.turn, state.hand.map((tile) => tile?.letter).join(''));
      throw error;
    }
    const wardenTurns = state.bossRecords.filter(({ isElite }) => !isElite).reduce((sum, r) => sum + r.turnsUsed, 0);
    assert.equal(state.stats.totalTurnsUsed, wardenTurns);
    assert(wardenTurns <= state.turnBudget);
    grades[state.stats.grade]++;
    turns += wardenTurns;
    if (state.outcome === 'victory') {
      assert.equal(state.routeMap.visited.length, 4);
      wins++;
      winningTurns += wardenTurns;
    } else {
      defeats[state.boss.id] = (defeats[state.boss.id] ?? 0) + 1;
    }
  }
  return {
    ascension, seeds: count, wins, winRate: wins / count, avgWardenTurns: turns / count,
    avgWinningWardenTurns: wins ? winningTurns / wins : null, grades, visits, defeats,
  };
}

const count = Number(process.argv[2] ?? 120);
assert(Number.isInteger(count) && count > 0);
const prefix = process.argv[3] ?? 'BALANCE';
verifyContract();
for (const level of [0, 5]) console.log(JSON.stringify(simulate(level, count, prefix)));
