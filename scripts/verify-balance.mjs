// Usage: node scripts/verify-balance.mjs [count] [seed-prefix] [endpoints|ladder|starters]
// [--proxy] [--force-boon=bellows|temper|embers OR --starter=<id>]
// The proxy searches the repo's curated roots and recognized inflections (≤8 letters).
// It keeps the greedy search and route policy, so it measures vocabulary alone.
// A forced arm runs after the baseline over the same seeds and reports paired win changes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as game from '../game/src/core/game-engine.js';
import { computeSpellDamage } from '../game/src/core/damage-formula.js';
import { getSeedBest, getSeedBestAll, loadRecords, recordCompletedRun } from '../game/src/core/records.js';
import { buildRouteMap, buildShop, scopedRng } from '../game/src/core/route-map.js';
import { createBattleBag } from '../game/src/core/tile-bag.js';
import { scaleEncounter } from '../game/src/data/ascension.js';
import { BOSS_GAUNTLET, getBossTurnRules } from '../game/src/data/bosses.js';
import { ELITES, eliteAtCrossroads } from '../game/src/data/elites.js';
import { LETTER_POINTS, VOWELS } from '../game/src/data/letters.js';
import { RELIC_CATALOG, STARTER_KITS, STARTER_RELIC_IDS } from '../game/src/data/relics.js';
import { buildLexicon } from '../game/src/lexicon/lexicon.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const enable = new Set(read('../game/data/words.txt').split(/\r?\n/).map((word) => word.trim().toUpperCase()));
const lexicon = buildLexicon(enable, read('../game/data/roots.txt'));
function indexWords(words) {
  const byLetters = new Map();
  for (const word of words) {
    const key = [...word].sort().join('');
    if (!byLetters.has(key)) byLetters.set(key, []);
    byLetters.get(key).push(word);
  }
  return byLetters;
}
const wordsByLetters = indexWords(lexicon.words);
// Restrict the solver to curated roots and their accepted forms, at most eight letters.
const proxyWords = [...lexicon.words].filter((word) => word.length <= 8 && lexicon.origins.has(word));
const damageValue = {
  prefix_anvil: 8, suffix_forge: 3, heavy_metal: 6, longbow_seal: 7, vowel_spark: 5,
  twin_tongs: 5, grammarian_glass: 3, echo_rune: 8, pure_forge: 10, starmetal_core: 8,
  magnum_seal: 7, bookend_crest: 5, final_strike: 10, master_bellows: 2,
  ember_tongs: 7, quench_oil: 11, patient_crucible: 10, twin_runes: 4, alphabet_sigil: 4,
  cadence_bell: 7, mirror_die: 3, runesmith_scroll: 6, feather_quill: 6,
  colossus_hammer: 4, gilded_die: 7, alchemist_gem: 7, obsidian_skull: 6,
  miser_purse: 8, ward_key: 3, seer_eye: 10,
};
const rating = (relic) => damageValue[relic.id];
/** Take a specific starter relic regardless of which kit the seed rolled (fixture setup). */
const takeStarter = (draft, id) => game.chooseDraftRelic({ ...draft, draftOffers: [RELIC_CATALOG[id]] }, id);
const bestRelic = (offers) => [...offers].sort((a, b) => rating(b) - rating(a))[0];
const worstRelic = (owned) => [...owned].sort((a, b) => rating(a) - rating(b))[0];

function verifyContract() {
  assert.equal(Object.keys(RELIC_CATALOG).length, 30);
  const examples = Object.values(RELIC_CATALOG).map(({ exampleWord }) => exampleWord);
  for (const word of [...examples, 'ACTIVE', 'SIMPLY', 'QUIZZES', 'DINGHY', 'JIVED', 'CUMINS', 'QUARTZ']) {
    assert(lexicon.words.has(word), word);
  }
  for (const word of ['FINDED', 'SPENDED', 'FULLLY', 'CRISISES', 'FORMATED', 'OUTFITED']) assert(!lexicon.words.has(word), word);
  assert([...lexicon.words].every((word) => enable.has(word)));
  assert.deepEqual(lexicon.origins.get('FORGED'), { root: 'FORGE', inflected: true });
  assert(proxyWords.includes('FORGED') && !proxyWords.includes('ZEUGMA'));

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
  assert.equal(dampened.rawMult, 6);
  assert.deepEqual(dampened.multipliers.map(({ applied }) => applied), [true, false]);
  assert.equal(dampened.finalDamage, dampened.base + 10);
  assert.deepEqual(dampened.warnings.map(({ kind }) => kind), ['DAMPEN', 'MIRROR']);
  assert.equal(evaluate(mirror, 2, 'REST').reasonCode, 'LOCKED_TILE');
  assert.equal(evaluate(finale, 6, 'ORE', [], { usedWords: ['ORE'] }).reasonCode, 'REPEATED_WORD');
  assert.equal(evaluate(finale, 6, 'ORE').finalDamage, 9);
  assert.equal(evaluate(scaleEncounter(finale, 5), 5, 'ORE').finalDamage, 9);
  assert.equal(evaluate(finale, 5, 'ORE').warnings[0].kind, 'SILENCE');
  assert.equal(evaluate(iron, 2, 'ORE').finalDamage, 3);
  assert.equal(evaluate(iron, 2, RELIC_CATALOG.alphabet_sigil.exampleWord, ['alphabet_sigil']).additives[0].amount, 6);
  assert.equal(evaluate(censor, 2, 'RUST', ['obsidian_skull'], {}, { hexed: true }).effectiveMult, 1);
  const seer = evaluate(censor, 2, 'RUST', ['obsidian_skull', 'seer_eye'], {}, { hexed: true });
  assert(seer.pierced && seer.effectiveMult === 2);
  assert(seer.shieldCountered);
  for (const word of ['', 'BB', 'ZZZZZ', 'CASTS']) {
    const result = evaluate(scaleEncounter(finale, 3), 1, word, ['seer_eye']);
    assert.equal(result.turnRules.pierceMinLen, 5);
    assert.equal(result.turnRules.shield, finale.baseShield + 2);
    assert.equal(typeof result.reasonCode, 'string');
  }
  assert.equal(getBossTurnRules(scaleEncounter(censor, 3), 1).activeRuleBadge, '12 SHD');
  assert.equal(getBossTurnRules(scaleEncounter(iron, 3), 4).nextTurnTitle, 'NEXT TURN: 8 SHD');
  assert.equal(getBossTurnRules(iron, 1).nextTurnBody, 'After cast: RUST 1 highest kept tile.');
  for (let level = -1; level <= 5; level++) {
    const preview = game.getWardenPreview(level);
    assert.equal(preview.length, 5);
    for (const [index, warden] of preview.entries()) {
      const boss = scaleEncounter(BOSS_GAUNTLET[index], level);
      assert.equal(warden.id, boss.id);
      assert.equal(warden.maxHp, boss.maxHp);
      assert.equal(warden.turns, boss.turns);
      assert.equal(warden.baseShield, boss.baseShield ? boss.baseShield + boss.shieldBonus : 0);
      assert.equal(warden.track.length, boss.turns);
    }
    assert.equal(preview.at(-1).track.at(-1).label, 'FINALE!');
  }
  assert.equal(game.getWardenPreview(-1)[1].track.at(-1).label, '5+ PRC');
  assert.deepEqual(game.getGradeTable({ ascension: -1 }), { total: 33, thresholds: [
    { grade: 'S', maxTurns: 21 }, { grade: 'A', maxTurns: 25 }, { grade: 'B', maxTurns: 29 }, { grade: 'C', maxTurns: 33 },
  ] });
  assert.deepEqual(game.getGradeTable({ ascension: 5 }), { total: 25, thresholds: [
    { grade: 'S', maxTurns: 16 }, { grade: 'A', maxTurns: 21 }, { grade: 'B', maxTurns: 25 },
  ] });

  const title = game.createRunState('CONTRACT', lexicon);
  for (let level = -1; level <= 5; level++) assert.equal(game.setRunAscension(title, level).ascension, level);
  assert.deepEqual([-1, 0, 2, 3, 5].map(game.sparkQuota), [3, 1, 1, 0, 0]);
  // Starter kits: curated trios, deterministic per seed (same kit on every difficulty), all kits reachable.
  assert.equal(STARTER_KITS.length, 6);
  for (const kit of STARTER_KITS) {
    assert.equal(new Set(kit.relicIds).size, 3, kit.id);
    const offers = kit.relicIds.map((id) => RELIC_CATALOG[id]);
    assert(offers.every(Boolean), kit.id);
    assert.equal(new Set(offers.map(({ tag }) => tag)).size, 3, `${kit.id} tags`);
    assert(offers.filter(({ rarity }) => rarity === 'legendary').length <= 1, kit.id);
    assert(offers.some(({ kind }) => kind !== 'mult'), kit.id);
  }
  const kitSeen = new Set();
  for (let i = 0; i < 200; i++) {
    const draft = game.enterStarterDraft(game.createRunState(`KIT-${i}`, lexicon));
    const kit = game.starterKitFor(draft);
    assert.deepEqual(draft.draftOffers.map(({ id }) => id), kit.relicIds);
    assert(draft.draftSubtitle.includes(kit.name));
    assert.deepEqual(game.enterStarterDraft(game.setRunAscension(game.createRunState(`KIT-${i}`, lexicon), 5))
      .draftOffers.map(({ id }) => id), kit.relicIds);
    kitSeen.add(kit.id);
  }
  assert.equal(kitSeen.size, STARTER_KITS.length);
  const storyDraft = game.enterStarterDraft(game.setRunAscension(title, -1));
  const storyBattle = game.chooseDraftRelic(storyDraft, storyDraft.draftOffers[0].id);
  assert.equal(storyBattle.reforgesMax, 3);
  assert.equal(storyBattle.spark.max, 3);
  const insight = game.getRackInsight(storyBattle);
  assert(insight.count > 0 && insight.longest >= 3);
  assert(lexicon.origins.has(game.getCommonOpeningHint(storyBattle)));
  const sp1 = game.useSpark(storyBattle);
  assert.equal(sp1.spark.stage, 1);
  assert.equal(sp1.spark.left, 2);
  assert(lexicon.origins.has(sp1.spark.pick.word));
  const sp2 = game.useSpark(sp1);
  assert.equal(sp2.spark.stage, 2);
  assert.equal(sp2.spark.left, 2);
  const loaded = game.loadSparkWord(sp1);
  assert.equal(loaded.spark.stage, 2);
  assert.deepEqual(loaded.anvilRackIndices, sp1.spark.pick.indices);
  const sparkCast = game.castForgedWord(loaded);
  assert.equal(sparkCast.spark.stage, 0);
  assert.equal(sparkCast.stats.sparksUsed, 1);
  const mkTile = (letter, id, extra = {}) => ({
    id: `test_${id}_${letter}`, letter, basePoints: LETTER_POINTS[letter], bonusPoints: 0,
    rusted: false, hexed: false, locked: false, turnsHeld: 0, justDrawn: false, ...extra,
  });
  const seerCraneHand = [
    mkTile('C', 0, { rusted: true }), mkTile('C', 1, { hexed: true }),
    mkTile('R', 2), mkTile('A', 3), mkTile('N', 4), mkTile('E', 5),
    null, null, null,
  ];
  const seerCraneState = {
    ...storyBattle, turn: 1, anvilRackIndices: [],
    boss: { ...storyBattle.boss, hp: 20, maxHp: 20 },
    relics: [RELIC_CATALOG.seer_eye, RELIC_CATALOG.pure_forge],
    hand: seerCraneHand,
  };
  const forgedCrane = ['C', 'R', 'A', 'N', 'E'].reduce(game.forgeTileByLetter, seerCraneState);
  assert.deepEqual(forgedCrane.anvilRackIndices, [1, 2, 3, 4, 5]);
  assert.equal(game.evaluateCurrentAnvil(forgedCrane).finalDamage, 22);
  const sparkCrane = game.useSpark(seerCraneState);
  assert.equal(sparkCrane.spark.pick.word, 'CRANE');
  assert.deepEqual(sparkCrane.spark.pick.indices, [1, 2, 3, 4, 5]);
  assert.equal(sparkCrane.spark.pick.damage, 22);
  assert.equal(sparkCrane.spark.pick.lethal, true);
  const storyReaver = scaleEncounter(eliteAtCrossroads(ELITES.find(({ id }) => id === 'hex_weaver'), 2), -1);
  const silenceState = {
    ...storyBattle, turn: 3, anvilRackIndices: [], boss: storyReaver,
    relics: [RELIC_CATALOG.seer_eye],
    hand: [mkTile('W', 10), mkTile('O', 11), mkTile('R', 12), mkTile('D', 13), null, null, null, null, null],
  };
  const silenceInsight = game.getRackInsight(silenceState);
  assert(silenceInsight.count >= 1 && silenceInsight.longest === 4 && silenceInsight.pierceCount === 0);
  const silenceSpark = game.useSpark(silenceState);
  assert.equal(silenceSpark.spark.stage, 0);
  assert.equal(silenceSpark.spark.left, silenceState.spark.left);
  assert.match(silenceSpark.feedback?.text ?? '', /NO DAMAGING COMMON WORD/);
  const draft = game.enterStarterDraft(title);
  const battle = takeStarter(draft, 'pure_forge');
  const shuffled = game.shuffleRackOrder(battle);
  const before = JSON.stringify(battle.hand);
  const forge = (state, word) => [...word].reduce(game.forgeTileByLetter, state);
  assert.deepEqual(game.getTurnTrack(title), []);
  const seerTrack = game.getTurnTrack({ ...battle, turn: 3, boss: scaleEncounter(censor, 5), relics: [RELIC_CATALOG.seer_eye] });
  assert.deepEqual(seerTrack.map(({ label, current, past }) => [label, current, past]), [
    ['12 SHD', false, true], ['LOCK AE', false, true], ['OPEN', true, false], ['LOCK IOU', false, false], ['5+ PRC', false, false],
  ]);
  assert.match(seerTrack[0].detail, /4\+ Pierce/);
  assert.match(seerTrack[1].detail, /Turn start: lock A, E/);
  const cast = greedyCast(battle);
  assert(cast?.preview.finalDamage > 0);
  const played = game.castForgedWord(cast.next);
  const shuffledPlayed = game.castForgedWord(forge(shuffled, cast.preview.analysis.word));
  assert.deepEqual(shuffledPlayed.bag, played.bag);
  const byId = (a, b) => a.id.localeCompare(b.id);
  assert.deepEqual([...shuffledPlayed.hand].sort(byId), [...played.hand].sort(byId));
  assert.deepEqual(shuffledPlayed.draftOffers, played.draftOffers);
  assert.equal(JSON.stringify(battle.hand), before);
  const lethal = { ...cast.next, boss: { ...cast.next.boss, hp: 1 } };
  assert.deepEqual(game.predictKeptHazardTargets(lethal), []);
  assert.deepEqual(game.predictKeptHazardTargets({ ...battle, turn: battle.boss.turns }), []);
  const selected = cast.next.anvilRackIndices;
  const reforge = game.toggleReforgeMode(cast.next);
  assert.deepEqual(reforge.anvilRackIndices, []);
  assert.deepEqual(game.toggleReforgeMode(reforge).anvilRackIndices, selected);
  const swap = game.commitReforgeSwap(game.toggleReforgeCandidate(reforge, selected[0]));
  assert.deepEqual(swap.anvilRackIndices, selected.slice(1));
  assert.deepEqual(swap.hand.filter((_, i) => i !== selected[0]), cast.next.hand.filter((_, i) => i !== selected[0]));
  const scrap = game.getScrapInfo(cast.next);
  assert.deepEqual(scrap.discardIndices, [...selected, ...scrap.extraIndices]);
  assert(scrap.allowed && scrap.turnCost === 1 && !game.getScrapInfo(reforge).allowed);
  const sparse = game.scrapTurnFallback({ ...battle, hand: Array(9).fill(null), bag: [null], discard: [] });
  assert.equal(sparse.turn, 2);
  assert(sparse.hand.every((tile) => tile === null));
  const scrapDraft = game.enterStarterDraft(game.createRunState('R2-SCRAP-1', lexicon));
  let scrapFight = takeStarter(scrapDraft, 'pure_forge');
  for (const word of ['TAXIMEN', 'GANOFS']) scrapFight = game.castForgedWord(forge(scrapFight, word));
  const scrapMap = game.chooseDraftRelic(scrapFight, 'vowel_spark');
  const scrapRest = game.chooseRouteNode(scrapMap, scrapMap.routeMap.choices.find(({ kind }) => kind === 'rest').id);
  const scrapCensor = game.chooseRestOption(scrapRest, 'bellows');
  assert.equal(scrapCensor.hand.map(({ letter }) => letter).join(''), 'TAYCDRTOE');
  const scrapSelected = game.forgeTileByRackIndex(scrapCensor, 7);
  assert.deepEqual(game.getScrapInfo(scrapSelected), { allowed: true, reason: '', discardIndices: [7, 3],
    extraIndices: [3], label: 'SCRAP O C · COSTS 1 TURN', turnCost: 1 });
  const redrawn = game.scrapTurnFallback(scrapSelected);
  assert.equal(redrawn.hand.map(({ letter }) => letter).join(''), 'TAYIDRTOE');
  assert.deepEqual(redrawn.hand.flatMap((tile, i) => tile.justDrawn ? [i] : []), [3, 7]);
  const finalScrap = { ...scrapSelected, turn: scrapSelected.boss.turns };
  assert.deepEqual(game.getScrapInfo(finalScrap).discardIndices, []);
  assert.equal(game.scrapTurnFallback(finalScrap).hand, finalScrap.hand);
  const silenced = { ...battle, turn: 5, boss: { ...finale, hp: finale.maxHp, turnsUsed: 4, usedWords: [] },
    relics: [RELIC_CATALOG.prefix_anvil], anvilRackIndices: [0, 1, 2],
    hand: [...'ORE'].map((letter) => ({ ...battle.hand[0], letter, locked: false })).concat(Array(6).fill(null)) };
  const blank = game.castForgedWord(game.castForgedWord(silenced));
  assert.equal(blank.lastCastMeta.damage, 0);
  assert.deepEqual(blank.stats.relicDamageBonus, {});
  assert.equal(blank.boss.passive.label, 'EPILOGUE');
  assert(blank.boss.passive.text.length <= 60);
  assert.deepEqual(blank.boss.usedWords, ['ORE']);
  assert(blank.boss.isFinalTurn);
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
  assert.deepEqual(pending.pendingRelicSource, { source: 'shop', cost: purchase.cost, slotId: purchase.slotId,
    tradeIn: Object.fromEntries(owned.map((relic) => [relic.id, game.relicSellValue(relic, peddler)])) });
  assert.equal(pending.embers, peddler.embers);
  assert.equal(pending.shop, peddler.shop);
  assert.deepEqual(game.getShopQuote(peddler, purchase.slotId), { cost: purchase.cost, affordable: true, shortBy: 0, needsReplace: true });
  const short = { ...peddler, embers: purchase.cost - 1 };
  const { feedback, ...rejected } = game.buyShopItem(short, purchase.slotId);
  assert.match(feedback.text, /1 SHORT/);
  assert.deepEqual({ ...rejected, feedback: short.feedback }, short, 'unaffordable purchase changes only feedback');
  assert.equal(game.leaveShop(pending), pending);
  for (const cancel of [null, '__cancel__']) {
    const cancelled = game.resolveRelicReplace(pending, cancel);
    assert.equal(cancelled.embers, peddler.embers);
    assert.deepEqual(cancelled.shop, peddler.shop);
  }
  const reward = game.chooseDraftRelic({ ...battle, phase: 'draft', draftOffers: [purchase.relic], relics: owned }, purchase.relic.id);
  assert.deepEqual(reward.pendingRelicSource, { source: 'reward', cost: 0 });
  assert.equal(game.resolveRelicReplace(reward, null).embers, reward.embers + 25);
  const replaced = game.resolveRelicReplace(pending, owned[0].id);
  assert.deepEqual(replaced.relics, [{ ...purchase.relic, sellValue: game.relicSellValue(purchase.relic, replaced) }, ...owned.slice(1)]);
  assert.equal(replaced.embers, pending.embers - purchase.cost + 15);
  assert(replaced.shop.items.find(({ slotId }) => slotId === purchase.slotId).sold);
  assert.equal(game.sellOwnedRelic(replaced, owned[1].id).relics.length, 4);
  assert.deepEqual(game.rerollShop(peddler), game.rerollShop(peddler));
  assert.equal(game.rerollShop(peddler).embers, peddler.embers - 15);
  const hearth = visit(crossroads(0), 'rest');
  const { letter: tempered } = hearth.rest.options.filter(({ id }) => id === 'temper').at(-1);
  assert.equal(game.chooseRestOption(hearth, `temper:${tempered}`).bagMods.letterBonus[tempered], 1);
  assert.equal(game.chooseRestOption(hearth, 'bellows').reforgesMax, 3);
  const shrine = visit(crossroads(3), 'shrine');
  assert.deepEqual(game.chooseShrineOption(shrine, 'gold_vein').bagMods.extraLetters, ['K', 'X']);
  const transmuted = game.chooseShrineOption(shrine, `transmute:${owned[0].id}`);
  assert.notEqual(transmuted.relics[0].rarity, 'common');
  assert.deepEqual(transmuted.lastTransmute, { from: owned[0], to: transmuted.relics[0] });
  assert.equal(game.scrapTurnFallback(transmuted).lastTransmute, transmuted.lastTransmute);
  assert.equal(fightTurn(transmuted, wordsByLetters).lastTransmute, null);
  assert.equal(game.scrapTurnFallback({ ...transmuted, turn: transmuted.boss.turns }).lastTransmute, null);

  const elite = eliteAtCrossroads(ELITES[2], 2);
  const seerFight = { ...battle, phase: 'battle', turn: 3, boss: { ...elite, hp: elite.maxHp, turnsUsed: 2, usedWords: [] },
    relics: [RELIC_CATALOG.seer_eye], hand: [...'RUST'].map((letter, i) => ({ ...battle.hand[i], letter, locked: false, rusted: true })),
    anvilRackIndices: [0, 1, 2, 3] };
  const stopped = game.castForgedWord(game.castForgedWord(seerFight));
  assert(stopped.lastCastMeta.pierced && !stopped.lastCastMeta.shieldCountered && !stopped.lastCastMeta.shieldBroken);
  assert.equal(stopped.stats.relicDamageBonus.seer_eye, 0);
  const through = game.castForgedWord({ ...seerFight, turn: 2, boss: { ...seerFight.boss, hp: 1 } });
  assert(through.lastCastMeta.shieldBroken);
  assert.equal(through.stats.relicDamageBonus.seer_eye, 1);
  assert.deepEqual(through.bossRecords.at(-1), { id: 'hex_weaver', spriteId: 'elite', paletteVariant: 'void',
    isElite: true, act: 3, roman: 'III', name: 'RUNE REAVER', maxHp: elite.maxHp, remainingHp: 0,
    turnsUsed: 3, maxTurns: 4, lastWord: 'RUST', lastDamage: through.lastCastMeta.damage,
    killingWord: 'RUST', killingDamage: through.lastCastMeta.damage, status: 'DEFEATED' });

  const bag = createBattleBag(scopedRng(title, 'test'), { letterBonus: { E: 1 }, extraLetters: ['K', 'X'] }, { E: 2 });
  assert.equal(bag.filter(({ letter, bonusPoints }) => letter === 'E' && bonusPoints === 3).length, 2);
  assert.equal(bag.filter(({ letter, bonusPoints }) => letter === 'E' && bonusPoints === 1).length, 9);
  assert.equal(bag.filter(({ letter }) => letter === 'X').length, 2);

  let storage = null; // spellsmith_records_v3
  let legacy = null; // spellsmith_records_v2: read-only fallback
  let writes = 0;
  let privateMode = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => (key === 'spellsmith_records_v2' ? legacy : storage), setItem: (key, value) => {
      if (privateMode) throw new Error('Storage denied');
      assert.equal(key, 'spellsmith_records_v3');
      storage = value;
      writes++;
    },
  } });
  try {
    const victory = { ...lethal, actIndex: 4 };
    const summary = game.castForgedWord(victory);
    const saved = summary.summaryRecord;
    assert.equal(summary.stats.damageDealt, 1);
    assert.deepEqual(summary.stats.relicDamageBonus, {});
    assert(saved.saved);
    assert(saved.isNewBestGrade && saved.isNewBestWord && saved.isNewBestTurns);
    assert.deepEqual(recordCompletedRun(summary), saved);
    assert.equal(recordCompletedRun({ ...summary }).saved, null);
    assert.equal(writes, 1);
    assert.equal(getSeedBest('contract').wins, 1);
    assert.equal(loadRecords().global.topSpells[0].word, cast.preview.analysis.word);
    assert.equal(loadRecords().global.totalVictories, 1);
    assert(!game.castForgedWord(victory).summaryRecord.isNewBestGrade);
    assert.equal(getSeedBest('contract').wins, 2);
    const previousLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '?mock=legacy' } });
    try {
      const loss = game.scrapTurnFallback({ ...blank, seed: 'MOCK-QUERY', ascension: 4 });
      assert.equal(loss.outcome, 'defeat');
      assert.equal(loss.summaryRecord.saved, true);
      assert.equal(getSeedBest('MOCK-QUERY', 4).highestAscensionCleared, null);
      assert.equal(loss.bossRecords.at(-1).remainingHp, finale.maxHp);
      assert.equal(loss.bossRecords.at(-1).lastWord, 'ORE');
    } finally {
      if (previousLocation) Object.defineProperty(globalThis, 'location', previousLocation);
      else delete globalThis.location;
    }
    assert(game.castForgedWord({ ...victory, ascension: -1 }).summaryRecord.isNewBestGrade);
    assert.equal(getSeedBest('contract', -1).highestAscensionCleared, -1);
    for (let ascension = 1; ascension <= 5; ascension++) {
      assert(game.castForgedWord({ ...victory, ascension }).summaryRecord.isNewBestGrade);
      assert.equal(getSeedBest('contract', ascension).highestAscensionCleared, ascension);
    }
    assert.deepEqual(Object.keys(getSeedBestAll(' contract ')).sort((a, b) => Number(a) - Number(b)), ['-1', '0', '1', '2', '3', '4', '5']);
    assert.equal(getSeedBest('contract').wins, 2);
    privateMode = true;
    const failed = game.castForgedWord({ ...victory, seed: 'PRIVATE' }).summaryRecord;
    assert(!failed.saved && !failed.isNewBestGrade && !failed.isNewBestTurns && !failed.isNewBestWord);
    storage = JSON.stringify({ ...loadRecords(), bySeed: { CONTRACT: { runs: 'oops' } } });
    assert.deepEqual(loadRecords().bySeed, {});
    assert.equal(loadRecords().global.totalVictories, 0);
    const data = loadRecords();
    const entry = saved.seedRecord;
    for (let i = 0; i < 200; i++) data.bySeed[`LRU-${i}|A0|K1`] = entry;
    storage = JSON.stringify(data);
    privateMode = false;
    // Replaying LRU-0 updates its K1 record and moves it to the tail, so the next 21 seeds evict LRU-1..21.
    game.castForgedWord({ ...victory, seed: 'LRU-0' });
    for (let i = 0; i < 21; i++) game.castForgedWord({ ...victory, seed: `NEW-${i}` });
    const capped = loadRecords();
    assert.equal(Object.keys(capped.bySeed).length, 200);
    assert.equal(capped.global.recentRuns.length, 20);
    assert.equal(capped.global.topSpells.length, 10);
    assert(getSeedBest('LRU-0') && !getSeedBest('LRU-1') && !getSeedBest('LRU-21') && getSeedBest('LRU-22'));
    // v2 fallback: with no v3 records, pre-kit data loads (bare and 'SEED|A0' keys kept, not K1 bests)
    // and the first save goes to v3 only, leaving the v2 blob untouched for an older build.
    storage = null;
    const v2 = JSON.stringify({ ...data, bySeed: { BARE: entry, 'MIG|A0': entry } });
    legacy = v2;
    const migrated = loadRecords();
    assert(migrated.bySeed['BARE|A0'] && migrated.bySeed['MIG|A0'] && !getSeedBest('MIG') && !getSeedBest('BARE'));
    game.castForgedWord({ ...victory, seed: 'MIG' });
    assert.equal(legacy, v2);
    assert(getSeedBest('MIG') && loadRecords().bySeed['MIG|A0']);
  } finally {
    delete globalThis.localStorage;
  }
}

function greedyCast(state, vocabulary = wordsByLetters) {
  const rack = state.hand.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile && !tile.locked)
    .sort((a, b) => a.tile.letter.localeCompare(b.tile.letter));
  const seen = new Set();
  let best = null;
  for (let subset = 1; subset < (1 << rack.length); subset++) {
    const letters = rack.filter((_, i) => subset & (1 << i)).map(({ tile }) => tile.letter).join('');
    if (letters.length < 3 || seen.has(letters)) continue;
    seen.add(letters);
    for (const word of vocabulary.get(letters) ?? []) {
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

function fightTurn(state, vocabulary) {
  const rules = getBossTurnRules(state.boss, state.turn);
  assert.equal(state.hand.length, 9);
  assert(state.hand.every((tile) => tile && tile.locked === rules.lockedLetters.includes(tile.letter)));
  assert(state.hand.filter((tile) => !tile.locked && VOWELS.has(tile.letter)).length >= 2, 'unlocked vowel floor');
  assert(state.hand.filter((tile) => VOWELS.has(tile.letter)).length >= 3, 'total vowel floor');
  assert(state.hand.every((tile) => Number.isInteger(tile.turnsHeld) && tile.turnsHeld >= 0), 'non-negative tile age');
  const tileIds = [...state.hand, ...state.bag, ...state.discard].map(({ id }) => id);
  assert.equal(new Set(tileIds).size, tileIds.length, 'each tile is in exactly one zone');
  assert(!state.hand.some(({ letter }) => letter === 'Q') || state.hand.some(({ letter }) => letter === 'U'), 'Q/U pair');
  let best = greedyCast(state, vocabulary);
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
    if (candidates.length) {
      for (const { i } of candidates.slice(0, state.reforgeSwapLimit)) state = game.toggleReforgeCandidate(state, i);
      state = game.commitReforgeSwap(state);
      best = greedyCast(state, vocabulary);
    }
  }
  if (!best) {
    if (vocabulary === wordsByLetters) assert(!game.hasAnyPlayableWord(state));
    return game.scrapTurnFallback(state);
  }
  assert(game.hasAnyPlayableWord(state));
  let cast = game.castForgedWord(best.next);
  if (cast.confirmZeroCast) cast = game.castForgedWord(cast);
  assert.equal(cast.lastCastMeta.damage, best.preview.finalDamage);
  return cast;
}

const increment = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };

function advance(state, visits, boons, { starter, forceBoon, vocabulary }) {
  if (state.pendingRelicReplace) {
    const worst = worstRelic(state.relics);
    return game.resolveRelicReplace(state, rating(state.pendingRelicReplace) > rating(worst) ? worst.id : null);
  }
  switch (state.phase) {
    case 'draft': {
      assert.equal(state.draftOffers.length, 3);
      assert(state.draftOffers.filter(({ rarity }) => rarity === 'legendary').length <= 1);
      assert(state.draftOffers.some(({ kind }) => kind !== 'mult'));
      if (state.boss?.isElite) assert(state.draftOffers.some(({ rarity }) => rarity !== 'common'));
      if (!state.boss) {
        // A forced --starter replaces the seed's kit so every starter relic can be measured on the same seeds.
        if (starter) return takeStarter(state, starter);
        return game.chooseDraftRelic(state, bestRelic(state.draftOffers).id);
      }
      const rng = scopedRng(state, `bot-draft:${state.boss.id}:${state.actIndex}`);
      const pick = rng.int(10) === 0 ? state.draftOffers[rng.int(state.draftOffers.length)] : bestRelic(state.draftOffers);
      return game.chooseDraftRelic(state, pick.id);
    }
    case 'map': {
      const recentFight = state.bossRecords.at(-1);
      const strong = recentFight.turnsUsed <= (state.actIndex < 2 ? 2 : 3) && rating(bestRelic(state.relics)) >= 8;
      const weights = { elite: strong ? 5 : 1, shop: state.embers >= 50 ? 5 : 2,
        rest: 5, shrine: state.relics.length === 5 ? 5 : 3 };
      const options = state.routeMap.choices.flatMap((node) => Array(weights[node.kind]).fill(node));
      const rng = scopedRng(state, `bot-route:${state.actIndex}`);
      const node = options[rng.int(options.length)];
      increment(visits, node.kind);
      return game.chooseRouteNode(state, node.id);
    }
    case 'shop': {
      const relics = state.shop.items.filter((item) => !item.sold && item.relic && item.cost <= state.embers
        && rating(item.relic) >= (state.relics.length < 5 ? 6 : rating(worstRelic(state.relics)) + 1));
      if (relics.length) return game.buyShopItem(state, relics.sort((a, b) => rating(b.relic) - rating(a.relic))[0].slotId);
      const gild = state.shop.items.find((item) => item.kind === 'gild' && !item.sold && item.cost <= state.embers);
      return gild ? game.buyShopItem(state, gild.slotId) : game.leaveShop(state);
    }
    case 'rest': {
      const rng = scopedRng(state, `bot-rest:${state.actIndex}`);
      const options = state.rest.options;
      const preferred = rng.int(10);
      const temper = options.filter(({ id }) => id === 'temper');
      const boon = forceBoon ?? (preferred < 4 ? 'bellows' : preferred < 8 ? 'temper' : 'embers');
      const option = boon === 'temper' ? temper[rng.int(temper.length)] : options.find(({ id }) => id === boon);
      increment(boons, option.id);
      return game.chooseRestOption(state, option.letter ? `${option.id}:${option.letter}` : option.id);
    }
    case 'shrine': {
      const worst = worstRelic(state.relics.filter(({ rarity }) => rarity !== 'legendary'));
      return game.chooseShrineOption(state, worst && rating(worst) <= 4 ? `transmute:${worst.id}` : 'gold_vein');
    }
    case 'battle':
      return fightTurn(state, vocabulary);
    default:
      throw new Error(`Unexpected phase: ${state.phase}`);
  }
}

function simulate(ascension, count, prefix, options) {
  let wins = 0;
  let turns = 0;
  let winningTurns = 0;
  const grades = { S: 0, A: 0, B: 0, C: 0, F: 0 };
  const visits = {};
  const boons = {};
  const defeats = {};
  const outcomes = [];
  const relics = Object.fromEntries(Object.keys(RELIC_CATALOG).map((id) => [id, {
    opportunities: 0, triggers: 0, hpRemoved: 0, hpWhileOwned: 0,
  }]));
  for (let seed = 1; seed <= count; seed++) {
    let state = game.enterStarterDraft(game.createRunState(`${prefix}-${seed}`, lexicon, ascension));
    try {
      for (let i = 0; state.phase !== 'summary'; i++) {
        const next = advance(state, visits, boons, options);
        assert(i < 150 && next !== state, `No progress at ${state.phase}`);
        assert(next.relics.length <= 5 && next.embers >= 0);
        assert.equal(new Set(next.relics.map(({ id }) => id)).size, next.relics.length);
        assert(next.relics.every((relic) => relic.sellValue === game.relicSellValue(relic, next)));
        if (state.phase === 'battle') {
          const hpRemoved = next.stats.damageDealt - state.stats.damageDealt;
          let credited = 0;
          for (const { id } of state.relics) {
            const impact = relics[id];
            const hp = (next.stats.relicDamageBonus[id] ?? 0) - (state.stats.relicDamageBonus[id] ?? 0);
            const procs = (next.stats.relicTriggers[id] ?? 0) - (state.stats.relicTriggers[id] ?? 0);
            impact.opportunities++;
            impact.triggers += procs;
            impact.hpRemoved += hp;
            impact.hpWhileOwned += hpRemoved;
            credited += hp;
          }
          assert(credited <= hpRemoved, 'relic attribution cannot exceed HP removed');
        }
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
    const won = state.outcome === 'victory';
    outcomes.push(won);
    if (won) {
      assert.equal(state.routeMap.visited.length, 4);
      wins++;
      winningTurns += wardenTurns;
    } else {
      increment(defeats, state.boss.id);
    }
  }
  return {
    ascension, starter: options.starter, forceBoon: options.forceBoon, solver: options.solver,
    seeds: count, wins, winRate: wins / count, avgWardenTurns: turns / count,
    avgWinningWardenTurns: wins ? winningTurns / wins : null, grades, visits, boons, defeats,
    lastWordLossShare: wins < count ? (defeats.last_word ?? 0) / (count - wins) : null, relics, outcomes,
  };
}

const count = Number(process.argv[2] ?? 120);
assert(Number.isInteger(count) && count > 0);
const prefix = process.argv[3] ?? 'BALANCE';
verifyContract();
console.log(JSON.stringify({ validWords: lexicon.words.size, suite: 'engine contract passed' }));
const args = process.argv.slice(4);
const mode = args.find((arg) => !arg.startsWith('--')) ?? 'endpoints';
const flag = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1] ?? null;
const starter = flag('starter');
const forceBoon = flag('force-boon');
const proxy = args.includes('--proxy');
assert(args.every((arg) => arg === mode || arg === '--proxy' || /^--(?:starter|force-boon)=/.test(arg)));
assert(starter === null || STARTER_RELIC_IDS.includes(starter), 'Unknown starter');
assert(forceBoon === null || ['bellows', 'temper', 'embers'].includes(forceBoon), 'Unknown boon');
assert(!(starter && forceBoon) && (mode !== 'starters' || (!starter && !forceBoon)), 'Force one variable at a time');
assert(['endpoints', 'ladder', 'starters'].includes(mode));
const levels = mode === 'ladder' ? [-1, 0, 1, 2, 3, 4, 5] : [-1, 0, 1, 5];
const solver = proxy ? 'proxy' : 'full';
const vocabulary = proxy ? indexWords(proxyWords) : wordsByLetters;
console.log(JSON.stringify({ solver, knownWords: proxy ? proxyWords.length : lexicon.words.size }));
for (const level of levels) {
  const arms = mode === 'starters' ? STARTER_RELIC_IDS.map((id) => ({ starter: id, forceBoon: null }))
    : [{ starter: null, forceBoon: null }, ...(starter || forceBoon ? [{ starter, forceBoon }] : [])];
  let baseline;
  for (const arm of arms) {
    const { relics, outcomes, ...report } = simulate(level, count, prefix, { ...arm, solver, vocabulary });
    const paired = baseline && (starter || forceBoon) ? {
      gainedWins: outcomes.filter((won, i) => won && !baseline[i]).length,
      lostWins: outcomes.filter((won, i) => !won && baseline[i]).length,
    } : null;
    baseline ??= outcomes;
    console.log(JSON.stringify({ ...report, ...(paired && { paired }) }));
    if (mode === 'starters') continue;
    console.log(JSON.stringify({ ascension: level, perRelic: Object.entries(relics).map(([id, impact]) => {
      const { opportunities, triggers, hpRemoved, hpWhileOwned } = impact;
      const triggerRate = opportunities ? triggers / opportunities : null;
      const damageShare = hpWhileOwned ? hpRemoved / hpWhileOwned : null;
      const flags = [];
      if (!opportunities) flags.push('NO_SAMPLE');
      if (triggerRate !== null && triggerRate < 0.02) flags.push('LOW_TRIGGER');
      if (damageShare > 0.25) flags.push('HIGH_DAMAGE_SHARE');
      return { id, ...impact, triggerRate, damageShare, flags };
    }) }));
  }
}
