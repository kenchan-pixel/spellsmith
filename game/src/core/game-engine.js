/**
 * Pure SPELLSMITH run transitions. Phases: title, draft, map, shop, rest, shrine, battle, summary.
 * Run state: seed/ascension, embers, relics (each with sellValue)/maxRelicSlots,
 * pendingRelicReplace, pendingRelicSource ({ source: 'shop'|'reward'|'shrine', cost, slotId? }), bagMods
 * (letterBonus/extraLetters), routeMap (crossroadsIndex/choices/visited), shop/rest/shrine
 * offers, boss (isElite/spriteId/paletteVariant/lastWordLength/usedWords/isFinalTurn,
 * passive: { label, text } | null), hand tiles
 * (turnsHeld/bonusPoints), lastCastMeta, summaryRecord and cumulative stats.
 * Flow: createRunState(seed, lexicon, ascension=0), setRunAscension(state, level) (-1..5),
 * enterStarterDraft(state), chooseDraftRelic(state, relicId), chooseRouteNode(state, nodeId).
 * Shop: buyShopItem(state, slotId), rerollShop(state), sellOwnedRelic(state, relicId),
 * leaveShop(state), relicSellValue(relic, state), RARITY_PRICE.
 * resolveRelicReplace(state, dropRelicIdOrNull): null or '__cancel__' cancels a shop
 * offer before payment. For rewards, null declines for +25 Embers.
 * chooseRestOption(state, optionId) accepts temper:LETTER. chooseShrineOption(state, optionId)
 * accepts transmute:RELIC_ID. Bare temper/transmute select the first offered target.
 * Combat actions (state first): forgeTileByRackIndex(rackIndex), forgeTileByLetter(letter),
 * unforgeTileAt(anvilPos), popLastForgedTile(), clearAnvilTiles(), shuffleRackOrder(),
 * toggleReforgeMode(forceState=null), toggleReforgeCandidate(rackIndex), commitReforgeSwap(),
 * castForgedWord(), scrapTurnFallback(), useSpark(), loadSparkWord().
 * Read-only previews: evaluateCurrentAnvil(state), predictKeptHazardTargets(state),
 * hasAnyPlayableWord(state), getScrapInfo(state), getGradeTable(state),
 * sparkQuota(ascension), getSparkState(state), getRackInsight(state), getCommonOpeningHint(state).
 * state.spark: { left, max, stage, pick } (stage 0=idle, 1=clue, 2=revealed).
 * state.stats.sparksUsed counts Spark charges spent across the run.
 */
import { BOSS_GAUNTLET, getBossIntent, getBossPassive, getBossTurnRules } from '../data/bosses.js';
import { scaleEncounter, wardenTurnBudget } from '../data/ascension.js';
import { HAND_SIZE, VOWELS } from '../data/letters.js';
import { RELIC_CATALOG, STARTER_KITS } from '../data/relics.js';
import { computeSpellDamage, tilePoints } from './damage-formula.js';
import { createSeededRng, normalizeSeed } from './seeded-rng.js';
import { createBattleBag, refillHandBalanced, reforgeTilesBalanced } from './tile-bag.js';
import { buildRest, buildRouteMap, buildShop, buildShrine, RARITY_PRICE, scopedRng, unownedRelics } from './route-map.js';
import { recordCompletedRun } from './records.js';

export { RARITY_PRICE };

const hasRelic = (state, id) => state.relics.some((relic) => relic.id === id);
const warn = (state, text) => ({ ...state, feedback: { kind: 'warn', text } });
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
/** Trade-in pays half the base rarity price, before Ascension shop markup. */
export function relicSellValue(relic, _state) {
  return Math.floor(RARITY_PRICE[relic.rarity] / 2);
}

const ownedRelic = (relic, state) => ({ ...relic, sellValue: relicSellValue(relic, state) });
const completingRuns = new WeakSet();

/** Internal persistence check used by records.js. */
export function isEngineRunCompletion(state) {
  return completingRuns.has(state);
}
const battleRng = (state, scope) => scopedRng(state, `bag:${state.actIndex}:${state.boss.id}${scope}`);
const lockHand = (hand, locks) => hand.map((tile) => tile && ({ ...tile, locked: locks.includes(tile.letter) }));

export function sparkQuota(ascension) {
  return ascension < 0 ? 3 : ascension <= 2 ? 1 : 0;
}

const resetSpark = (spark) => (spark ? { ...spark, stage: 0, pick: null } : { left: 0, max: 0, stage: 0, pick: null });

export function createRunState(seed, lexicon, ascension = 0) {
  const level = Number.isInteger(ascension) && ascension >= -1 && ascension <= 5 ? ascension : 0;
  return {
    seed: normalizeSeed(seed), lexicon, ascension: level, turnBudget: wardenTurnBudget(level),
    phase: 'title', outcome: null, actIndex: 0, boss: null, turn: 1, embers: level >= 2 ? 0 : 15,
    maxRelicSlots: 5, relics: [], pendingRelicReplace: null, pendingRelicSource: null,
    draftOffers: [], draftTitle: '', draftSubtitle: '',
    bagMods: { letterBonus: {}, extraLetters: [] }, bagGilds: {}, bellowsBoon: 0,
    routeMap: { crossroadsIndex: 0, choices: [], visited: [] }, shop: null, rest: null, shrine: null,
    bag: [], discard: [], hand: Array(HAND_SIZE).fill(null), anvilRackIndices: [],
    reforgeMode: false, reforgeSelected: [], reforgeAnvilRackIndices: [],
    reforgesLeft: 2, reforgesMax: 2, reforgeSwapLimit: 3, wardKeyPrimed: false,
    spark: { left: 0, max: 0, stage: 0, pick: null },
    visualShuffleCount: 0, confirmZeroCast: false, feedback: null, lastCastBanner: null, lastCastMeta: null,
    forgeLog: [], bossRecords: [], summaryRecord: null, lastTransmute: null,
    stats: {
      bestWord: '-', bestDamage: 0, bestMultiplier: 1, totalWordsCast: 0, totalTurnsUsed: 0,
      totalDamage: 0, damageDealt: 0, sparksUsed: 0, relicDamageBonus: {}, relicTriggers: {}, topSpells: [],
    },
  };
}

export function setRunAscension(state, level) {
  if (state.phase !== 'title' || !Number.isInteger(level) || level < -1 || level > 5 || level === state.ascension) return state;
  return createRunState(state.seed, state.lexicon, level);
}

/** The seed-chosen starter kit (same kit for a seed on every difficulty). */
export function starterKitFor(state) {
  return STARTER_KITS[createSeededRng(`${state.seed}:starter`).int(STARTER_KITS.length)];
}

export function buildDraftChoices(state) {
  if (!state.boss) return starterKitFor(state).relicIds.map((id) => RELIC_CATALOG[id]);
  const elite = state.boss.isElite;
  const pool = unownedRelics(state, scopedRng(state, `${elite ? 'elite-draft' : 'draft'}:${state.actIndex}`));
  const tags = new Set(state.relics.map(({ tag }) => tag));
  const picks = [];
  const pick = (test) => {
    const relic = pool.find((r) => test(r) && !picks.includes(r) &&
      (r.rarity !== 'legendary' || !picks.some((p) => p.rarity === 'legendary')));
    if (relic) picks.push(relic);
  };
  if (elite) pick((r) => r.rarity !== 'common');
  if (!picks.some((r) => r.kind !== 'mult')) pick((r) => r.kind !== 'mult');
  pick((r) => tags.has(r.tag));
  while (picks.length < 3) pick(() => true);
  return picks;
}

export function enterStarterDraft(state) {
  if (state.phase !== 'title') return state;
  const kit = starterKitFor(state);
  return {
    ...state, phase: 'draft', draftOffers: buildDraftChoices(state),
    draftTitle: 'CHOOSE YOUR STARTER RELIC',
    draftSubtitle: `STARTER KIT: ${kit.name} (${STARTER_KITS.indexOf(kit) + 1}/${STARTER_KITS.length}, SET BY SEED) · SELECT 1 OF 3 TO BEGIN ACT I`,
  };
}

function startEncounter(state, actIndex, elitePreview = null) {
  const template = elitePreview ?? scaleEncounter(BOSS_GAUNTLET[actIndex], state.ascension);
  const boss = {
    ...template, hp: template.maxHp, turnsUsed: 0, lastWordLength: null, lastDamage: 0,
    usedWords: [], isFinalTurn: template.turns === 1,
  };
  boss.passive = getBossPassive(boss);
  const hasBellows = hasRelic(state, 'master_bellows');
  const baseReforges = state.ascension < 0 ? 3 : state.ascension === 5 && boss.id === 'last_word' ? 1 : 2;
  const reforgesMax = baseReforges + Number(hasBellows) + (boss.isElite ? 0 : state.bellowsBoon);
  const q = sparkQuota(state.ascension);
  const rng = battleRng({ ...state, actIndex, boss }, '');
  const bag = createBattleBag(rng, state.bagMods, state.bagGilds);
  const discard = [];
  const locks = getBossTurnRules(boss, 1).lockedLetters;
  let hand = lockHand(refillHandBalanced([], bag, discard, rng, locks), locks);
  if (state.ascension >= 4) {
    const consonants = hand.filter((tile) => tile && !VOWELS.has(tile.letter));
    const target = consonants[rng.int(consonants.length)];
    const status = boss.act <= 3 ? 'rusted' : 'hexed';
    hand = hand.map((tile) => tile === target ? { ...tile, [status]: true } : tile);
  }
  return {
    ...state, phase: 'battle', actIndex, boss, turn: 1, bag, discard, hand,
    draftOffers: [], shop: null, rest: null, shrine: null, bellowsBoon: boss.isElite ? state.bellowsBoon : 0,
    reforgesLeft: reforgesMax, reforgesMax, reforgeSwapLimit: hasBellows ? 4 : 3, wardKeyPrimed: false,
    spark: { left: q, max: q, stage: 0, pick: null },
    anvilRackIndices: [], reforgeSelected: [], reforgeAnvilRackIndices: [], reforgeMode: false, confirmZeroCast: false,
    feedback: null, lastCastBanner: null, lastCastMeta: null, forgeLog: [],
  };
}

function finishDraft(state) {
  const next = { ...state, draftOffers: [] };
  if (!state.boss) return startEncounter(next, 0);
  if (state.boss.isElite) return startEncounter(next, state.actIndex + 1);
  return { ...next, phase: 'map', routeMap: buildRouteMap(state, state.actIndex) };
}

function offerRelic(state, relic, source = { source: 'reward', cost: 0 }) {
  if (state.relics.length >= state.maxRelicSlots) {
    return { ...state, pendingRelicReplace: relic, pendingRelicSource: source };
  }
  const next = { ...state, relics: [...state.relics, ownedRelic(relic, state)] };
  return state.phase === 'draft' ? finishDraft(next) : next;
}

export function chooseDraftRelic(state, relicId) {
  if (state.phase !== 'draft' || state.pendingRelicReplace) return state;
  const picked = state.draftOffers.find(({ id }) => id === relicId);
  return picked ? offerRelic(state, picked) : state;
}

export function resolveRelicReplace(state, dropRelicIdOrNull) {
  const pending = state.pendingRelicReplace;
  if (!pending) return state;
  const next = { ...state, pendingRelicReplace: null, pendingRelicSource: null };
  const source = state.pendingRelicSource;
  if (source?.source === 'shop' && (dropRelicIdOrNull === null || dropRelicIdOrNull === '__cancel__')) {
    return next;
  }
  if (dropRelicIdOrNull === null) {
    next.embers += 25;
  } else {
    const dropping = state.relics.find(({ id }) => id === dropRelicIdOrNull);
    if (!dropping) return state;
    next.relics = state.relics.map((relic) => relic === dropping ? ownedRelic(pending, state) : relic);
    if (source?.source === 'shop') {
      next.embers += source.tradeIn[dropping.id] - source.cost;
      next.shop = markWareSold(state, source.slotId);
    } else {
      next.embers += relicSellValue(dropping, state);
    }
  }
  return state.phase === 'draft' ? finishDraft(next) : next;
}

export function chooseRouteNode(state, nodeId) {
  if (state.phase !== 'map') return state;
  const node = state.routeMap.choices.find(({ id }) => id === nodeId);
  if (!node) return state;
  const { kind } = node;
  const { crossroadsIndex, visited } = state.routeMap;
  const next = { ...state, routeMap: { ...state.routeMap, visited: [...visited, { crossroadsIndex, kind }] } };
  if (kind === 'elite') return startEncounter(next, state.actIndex, node.elitePreview);
  if (kind === 'shop') return { ...next, phase: 'shop', shop: buildShop(state, 0) };
  if (kind === 'rest') return { ...next, phase: 'rest', rest: buildRest(state) };
  return { ...next, phase: 'shrine', shrine: buildShrine(state) };
}

export function buyShopItem(state, slotId) {
  if (state.phase !== 'shop' || state.pendingRelicReplace) return state;
  const item = state.shop.items.find((offer) => offer.slotId === slotId && !offer.sold);
  if (!item || (item.relic && hasRelic(state, item.relic.id))) return state;
  const { cost, affordable, shortBy, needsReplace } = getShopQuote(state, slotId);
  if (!affordable) return warn(state, `NOT ENOUGH EMBERS (${shortBy} SHORT)`);
  if (needsReplace) {
    const tradeIn = Object.fromEntries(state.relics.map((relic) => [relic.id, relicSellValue(relic, state)]));
    return offerRelic({ ...state, feedback: null }, item.relic, { source: 'shop', cost, slotId, tradeIn });
  }
  const next = {
    ...state, embers: state.embers - cost, feedback: null, shop: markWareSold(state, slotId),
  };
  if (item.kind === 'relic') return offerRelic(next, item.relic);
  return { ...next, bagGilds: { ...state.bagGilds, [item.letter]: (state.bagGilds[item.letter] ?? 0) + item.bonus } };
}

function markWareSold(state, slotId) {
  return { ...state.shop, items: state.shop.items.map((item) => item.slotId === slotId ? { ...item, sold: true } : item) };
}

export function getShopQuote(state, slotId) {
  const item = state.shop?.items.find((offer) => offer.slotId === slotId);
  if (!item) return { cost: 0, affordable: false, shortBy: 0, needsReplace: false };
  const shortBy = Math.max(0, item.cost - state.embers);
  const needsReplace = item.kind === 'relic' && state.relics.length >= state.maxRelicSlots;
  return { cost: item.cost, affordable: shortBy === 0, shortBy, needsReplace };
}

export function rerollShop(state) {
  if (state.phase !== 'shop' || state.pendingRelicReplace) return state;
  if (state.embers < state.shop.rerollCost) return warn(state, 'NOT ENOUGH EMBERS');
  return { ...state, shop: buildShop(state, state.shop.rerollCount + 1), embers: state.embers - state.shop.rerollCost, feedback: null };
}

export function sellOwnedRelic(state, relicId) {
  if (state.phase !== 'shop' || state.pendingRelicReplace) return state;
  const relic = state.relics.find(({ id }) => id === relicId);
  return relic ? { ...state, relics: state.relics.filter((r) => r !== relic), embers: state.embers + relicSellValue(relic, state) } : state;
}

export function leaveShop(state) {
  return state.phase === 'shop' && !state.pendingRelicReplace ? startEncounter(state, state.actIndex + 1) : state;
}

export function chooseRestOption(state, optionId) {
  if (state.phase !== 'rest') return state;
  const [id, letter] = optionId.split(':');
  const option = state.rest.options.find((o) => o.id === id && (!letter || o.letter === letter));
  if (!option) return state;
  const next = { ...state };
  if (id === 'bellows') next.bellowsBoon++;
  if (id === 'embers') next.embers += 35;
  if (id === 'temper') {
    const chosen = option.letter;
    const { letterBonus } = state.bagMods;
    next.bagMods = { ...state.bagMods, letterBonus: { ...letterBonus, [chosen]: (letterBonus[chosen] ?? 0) + 1 } };
  }
  return startEncounter(next, state.actIndex + 1);
}

export function chooseShrineOption(state, optionId) {
  if (state.phase !== 'shrine') return state;
  const [id, relicId] = optionId.split(':');
  const option = state.shrine.options.find((o) => o.id === id);
  if (!option) return state;
  const next = { ...state };
  if (id === 'pass') next.embers += 20;
  if (id === 'gold_vein') next.bagMods = { ...state.bagMods, extraLetters: [...state.bagMods.extraLetters, 'K', 'X'] };
  if (id === 'transmute') {
    const chosen = relicId ?? option.eligibleRelicIds[0];
    if (!option.eligibleRelicIds.includes(chosen)) return state;
    const old = state.relics.find((r) => r.id === chosen);
    if (!old) return state;
    const pool = unownedRelics(state, scopedRng(state, `shrine:${state.actIndex}`));
    const relic = pool.find((r) => RARITY_PRICE[r.rarity] > RARITY_PRICE[old.rarity]);
    if (!relic) return state;
    next.lastTransmute = { from: old, to: ownedRelic(relic, state) };
    next.relics = state.relics.map((r) => r === old ? next.lastTransmute.to : r);
  }
  return startEncounter(next, state.actIndex + 1);
}

export function forgeTileByRackIndex(state, rackIndex) {
  const tile = state.hand[rackIndex];
  if (state.phase !== 'battle' || !tile) return state;
  if (state.reforgeMode) return toggleReforgeCandidate(state, rackIndex);
  const existing = state.anvilRackIndices.indexOf(rackIndex);
  if (existing !== -1) return unforgeTileAt(state, existing);
  if (tile.locked) return { ...state, confirmZeroCast: false, feedback: { kind: 'frost', text: `"${tile.letter}" IS LOCKED THIS TURN` } };
  return { ...state, anvilRackIndices: [...state.anvilRackIndices, rackIndex], confirmZeroCast: false, feedback: null };
}

export function forgeTileByLetter(state, letterRaw) {
  if (state.phase !== 'battle') return state;
  const letter = letterRaw.toUpperCase();
  if (!/^[A-Z]$/.test(letter)) return state;
  const selected = state.reforgeMode ? state.reforgeSelected : state.anvilRackIndices;
  const candidates = state.hand.map((tile, index) => ({ tile, index })).filter(
    ({ tile, index }) => tile?.letter === letter && !selected.includes(index),
  );
  const seer = hasRelic(state, 'seer_eye');
  candidates.sort((a, b) => Number(a.tile.locked) - Number(b.tile.locked) ||
    Number(!seer && a.tile.hexed) - Number(!seer && b.tile.hexed) || Number(a.tile.rusted) - Number(b.tile.rusted) ||
    tilePoints(b.tile) - tilePoints(a.tile) || byId(a.tile, b.tile));
  return candidates.length ? forgeTileByRackIndex(state, candidates[0].index)
    : warn({ ...state, confirmZeroCast: false }, `NO "${letter}" AVAILABLE IN HAND`);
}

export function unforgeTileAt(state, anvilPos) {
  if (state.phase !== 'battle' || anvilPos < 0 || anvilPos >= state.anvilRackIndices.length) return state;
  return { ...state, anvilRackIndices: state.anvilRackIndices.filter((_, i) => i !== anvilPos), confirmZeroCast: false, feedback: null };
}

export function popLastForgedTile(state) {
  return unforgeTileAt(state, state.anvilRackIndices.length - 1);
}

export function clearAnvilTiles(state) {
  if (state.phase !== 'battle') return state;
  return { ...state, anvilRackIndices: [], confirmZeroCast: false, feedback: null };
}

export function shuffleRackOrder(state) {
  if (state.phase !== 'battle') return state;
  const order = scopedRng(state, `visual:${state.visualShuffleCount}`).shuffle(state.hand.map((_, i) => i));
  return {
    ...state, visualShuffleCount: state.visualShuffleCount + 1, hand: order.map((i) => state.hand[i]),
    anvilRackIndices: state.anvilRackIndices.map((i) => order.indexOf(i)),
    reforgeAnvilRackIndices: (state.reforgeAnvilRackIndices ?? []).map((i) => order.indexOf(i)),
    reforgeSelected: state.reforgeSelected.map((i) => order.indexOf(i)), spark: resetSpark(state.spark), feedback: null,
  };
}

export function toggleReforgeMode(state, forceState = null) {
  if (state.phase !== 'battle') return state;
  const target = forceState ?? !state.reforgeMode;
  if (target && state.reforgesLeft <= 0) return warn(state, 'NO REFORGE CHARGES LEFT IN THIS BATTLE');
  if (target === state.reforgeMode) return state;
  return {
    ...state, reforgeMode: target, reforgeSelected: [],
    anvilRackIndices: target ? [] : state.reforgeAnvilRackIndices ?? [],
    reforgeAnvilRackIndices: target ? state.anvilRackIndices : [],
    confirmZeroCast: false, feedback: target
      ? { kind: 'info', text: `SELECT UP TO ${state.reforgeSwapLimit} TILES, THEN PRESS ENTER` } : null,
  };
}

export function toggleReforgeCandidate(state, rackIndex) {
  if (state.phase !== 'battle' || !state.hand[rackIndex]) return state;
  if (state.reforgesLeft <= 0) return warn(state, 'NO REFORGE CHARGES LEFT IN THIS BATTLE');
  if (state.hand[rackIndex].locked && !hasRelic(state, 'ward_key')) return warn(state, 'WARDEN’S KEY REQUIRED TO SWAP LOCKED TILES');
  const selected = state.reforgeSelected;
  const removing = selected.includes(rackIndex);
  if (!removing && selected.length >= state.reforgeSwapLimit) return warn(state, `MAX ${state.reforgeSwapLimit} TILES PER REFORGE`);
  return {
    ...state, reforgeMode: true, anvilRackIndices: [], confirmZeroCast: false, feedback: null,
    reforgeAnvilRackIndices: state.reforgeMode ? state.reforgeAnvilRackIndices : state.anvilRackIndices,
    reforgeSelected: removing ? selected.filter((i) => i !== rackIndex) : [...selected, rackIndex],
  };
}

export function commitReforgeSwap(state) {
  if (state.phase !== 'battle') return state;
  const selected = state.reforgeSelected.filter((i) => state.hand[i]).sort((a, b) => byId(state.hand[a], state.hand[b]));
  if (state.reforgesLeft <= 0 || !selected.length) return warn(state, 'SELECT 1+ TILES TO REFORGE');
  const bag = [...state.bag];
  const discard = [...state.discard];
  const locks = getBossTurnRules(state.boss, state.turn).lockedLetters;
  const rng = battleRng(state, `:reforge:${state.reforgesLeft}`);
  const hand = lockHand(reforgeTilesBalanced(state.hand, selected, bag, discard, rng, locks), locks);
  const bellowsUsed = hasRelic(state, 'master_bellows') && (selected.length > 3 || state.reforgesLeft === 1);
  const stats = bellowsUsed ? { ...state.stats, relicTriggers: {
    ...state.stats.relicTriggers, master_bellows: (state.stats.relicTriggers.master_bellows ?? 0) + 1,
  } } : state.stats;
  return {
    ...state, bag, discard, hand, stats, reforgeMode: false, reforgeSelected: [], reforgesLeft: state.reforgesLeft - 1,
    anvilRackIndices: (state.reforgeAnvilRackIndices ?? []).filter((i) => !selected.includes(i)),
    reforgeAnvilRackIndices: [],
    wardKeyPrimed: state.wardKeyPrimed || (state.reforgesLeft === state.reforgesMax && hasRelic(state, 'ward_key')),
    spark: resetSpark(state.spark),
    feedback: { kind: 'good', text: 'REFORGED · FREE ACTION' },
  };
}

export function evaluateCurrentAnvil(state) {
  if (state.phase !== 'battle') return null;
  const tiles = state.anvilRackIndices.map((idx) => state.hand[idx]).filter(Boolean);
  return computeSpellDamage({ ...state, tiles, unspentCount: state.hand.filter(Boolean).length - tiles.length });
}

export function predictKeptHazardTargets(state) {
  if (state.phase !== 'battle' || state.reforgeMode) return new Map();
  if (state.turn >= state.boss.turns || evaluateCurrentAnvil(state).isLethal) return [];
  return keptHazardTargets(state, state.anvilRackIndices);
}

function keptHazardTargets(state, spentIndices) {
  const { endHazardKind, endHazardCount } = getBossTurnRules(state.boss, state.turn);
  if (!endHazardCount) return new Map();
  const status = endHazardKind === 'RUST' ? 'rusted' : 'hexed';
  const kept = state.hand.map((tile, i) => ({ tile, i })).filter(
    ({ tile, i }) => tile && !tile[status] && !spentIndices.includes(i),
  );
  kept.sort((a, b) => tilePoints(b.tile) - tilePoints(a.tile) || byId(a.tile, b.tile));
  return new Map(kept.slice(0, endHazardCount).map(({ i }) => [i, endHazardKind]));
}

export function getGradeTable(state) {
  const total = state.turnBudget ?? wardenTurnBudget(state.ascension);
  const limits = state.ascension < 0
    ? [['S', 21], ['A', 25], ['B', 29], ['C', total]]
    : [['S', state.ascension === 5 ? 16 : 17], ['A', 21], ['B', 25], ['C', total]];
  return { total, thresholds: limits.filter(([, max], i) => i === 0 || total > limits[i - 1][1])
    .map(([grade, maxTurns]) => ({ grade, maxTurns: Math.min(maxTurns, total) })) };
}

function intentTrack(boss, pierceReduction = 0) {
  return Array.from({ length: boss.turns }, (_, index) => {
    const turn = index + 1;
    const { label, detail } = getBossIntent(boss, turn, pierceReduction);
    return { turn, label, detail };
  });
}

export function getWardenPreview(ascension) {
  return BOSS_GAUNTLET.map((template) => {
    const boss = scaleEncounter(template, ascension);
    const { id, name, roman, act, maxHp, turns, baseShield, shieldBonus } = boss;
    return { id, name, roman, act, maxHp, turns, baseShield: baseShield ? baseShield + shieldBonus : 0,
      passive: getBossPassive(boss), track: intentTrack(boss) };
  });
}

export function getTurnTrack(state) {
  if (!state.boss) return [];
  return intentTrack(state.boss, Number(hasRelic(state, 'seer_eye'))).map((slot) => ({
    ...slot, current: slot.turn === state.turn, past: slot.turn < state.turn,
  }));
}

function finishBattle(state, receipt, lethal) {
  const { boss, actIndex } = state;
  const record = {
    id: boss.id, isElite: boss.isElite, act: boss.act, roman: boss.roman, name: boss.name,
    maxHp: boss.maxHp, remainingHp: boss.hp, spriteId: boss.spriteId, paletteVariant: boss.paletteVariant,
    lastWord: boss.usedWords.at(-1) ?? '-', lastDamage: boss.lastDamage ?? 0,
    turnsUsed: boss.turnsUsed, maxTurns: boss.turns, killingWord: receipt.word,
    killingDamage: receipt.damage, status: lethal ? 'DEFEATED' : 'SURVIVED',
  };
  const next = { ...state, lastTransmute: null, bossRecords: [...state.bossRecords, record] };
  if (!lethal || (!boss.isElite && actIndex === BOSS_GAUNTLET.length - 1)) {
    next.phase = 'summary';
    next.outcome = lethal ? 'victory' : 'defeat';
    const grade = lethal ? getGradeTable(next).thresholds.find(({ maxTurns }) => next.stats.totalTurnsUsed <= maxTurns)?.grade : 'F';
    next.stats = { ...next.stats, grade: grade ?? 'F' };
    completingRuns.add(next);
    try {
      next.summaryRecord = recordCompletedRun(next);
    } finally {
      completingRuns.delete(next);
    }
    return next;
  }
  return {
    ...next, phase: 'draft', draftOffers: buildDraftChoices(next),
    draftTitle: `✓ ${boss.name} DEFEATED · CHOOSE 1 RELIC`,
    draftSubtitle: boss.isElite ? 'ELITE REWARD · AT LEAST ONE RARE+ OFFER' : 'TAKE A RELIC BEFORE THE CROSSROADS',
  };
}

/**
 * Attribute marginal HP removed after all defenses and cap each spell at remaining HP.
 * Start with the same spell without relics, then enable additives, multipliers, and
 * Seer's Eye in that order (by ID within each group). Seer receives any unlocked
 * damage from piercing or bypassing HEX, even when that enables another relic.
 */
function creditRelics(state, result, stats) {
  const tiles = state.anvilRackIndices.map((i) => state.hand[i]).filter(Boolean);
  const context = { ...state, tiles, unspentCount: state.hand.filter(Boolean).length - tiles.length };
  const dealt = (damage) => Math.min(damage, state.boss.hp);
  const order = new Set([...result.additives.map(({ id }) => id).sort(), ...result.multipliers.map(({ id }) => id).sort(), 'seer_eye']);
  const owned = new Map(state.relics.map((relic) => [relic.id, relic]));
  // A shorter Pierce can make Runesmith's Scroll match only after Seer enables it.
  const enabled = [];
  let previous = dealt(computeSpellDamage({ ...context, relics: enabled }).finalDamage);
  const triggers = [];
  for (const id of order) {
    if (!owned.has(id)) continue;
    enabled.push(owned.get(id));
    const current = dealt(computeSpellDamage({ ...context, relics: enabled }).finalDamage);
    const bonus = current - previous;
    if (bonus > 0 || id === 'seer_eye') stats.relicDamageBonus[id] = (stats.relicDamageBonus[id] ?? 0) + Math.max(0, bonus);
    previous = current;

    const additive = result.additives.find((a) => a.id === id);
    const multiplier = result.multipliers.find((m) => m.id === id && m.applied);
    let label = additive ? `+${additive.amount}` : multiplier ? `×${multiplier.appliedFactor}` : null;
    if (id === 'seer_eye') {
      const naturalPierce = getBossTurnRules(state.boss, state.turn).pierceMinLen;
      if (result.shieldCountered && result.analysis.length < naturalPierce) label = '−1 PRC';
      else if (result.analysis.hasHex && result.effectiveMult > 1) label = 'HEX BYPASS';
    }
    if (label) {
      triggers.push({ relicId: id, label });
      stats.relicTriggers[id] = (stats.relicTriggers[id] ?? 0) + 1;
    }
  }
  return triggers;
}

function spendTurn(state, result, spentIndices, refillPlan) {
  const word = result?.analysis.word ?? 'SCRAP';
  const damage = result?.finalDamage ?? 0;
  const hp = Math.max(0, state.boss.hp - damage);
  const lethal = hp === 0;
  const boss = { ...state.boss, hp, turnsUsed: state.boss.turnsUsed + 1 };
  const stats = { ...state.stats, totalTurnsUsed: state.stats.totalTurnsUsed + Number(!boss.isElite) };
  const earned = lethal ? (boss.isElite ? 45 : 25) + (boss.turns - state.turn) * 5 + Math.min(10, Math.floor((result?.overkill ?? 0) / 10)) : 0;
  const receipt = {
    turn: state.turn, word, length: result?.analysis.length ?? 0, damage, hpBefore: state.boss.hp, hpAfter: hp,
    pierced: result?.pierced ?? false, hexSuppressed: result?.hexSuppressed ?? false,
    shieldBlocked: result ? Math.min(result.effectiveShield, result.afterBoss) : 0, mult: result?.effectiveMult ?? 1,
  };
  const hazardsHit = [];
  let lastCastMeta = null;
  if (result) {
    boss.lastWordLength = word.length;
    boss.lastDamage = damage;
    boss.usedWords = [...boss.usedWords, word.toUpperCase()];
    stats.totalWordsCast++;
    stats.totalDamage += damage;
    stats.damageDealt = (stats.damageDealt ?? 0) + state.boss.hp - hp;
    stats.bestMultiplier = Math.max(stats.bestMultiplier, result.effectiveMult);
    if (damage >= stats.bestDamage) {
      stats.bestDamage = damage;
      stats.bestWord = word;
    }
    stats.topSpells = [...stats.topSpells, { word, damage }].sort((a, b) => b.damage - a.damage).slice(0, 5);
    stats.relicTriggers = { ...stats.relicTriggers };
    stats.relicDamageBonus = { ...stats.relicDamageBonus };
    const triggers = creditRelics(state, result, stats);
    lastCastMeta = {
      word, damage, pierced: result.pierced, isLethal: lethal, isPalindrome: result.analysis.isPalindrome,
      effectiveMult: result.effectiveMult, rawMult: result.rawMult, shieldCountered: result.shieldCountered,
      shieldBroken: result.shieldCountered && damage > 0,
      triggers, hazardsHit, embersEarned: earned,
    };
  }

  boss.passive = getBossPassive(boss);
  const banner = result ? `"${word}" DEALT ${damage} DMG${result.shieldCountered ? ' [PIERCE]' : ''}`
    : 'SCRAP TURN · REDREW TILES FOR 0 DMG';
  const next = {
    ...state, boss, stats, embers: state.embers + earned, lastCastMeta, lastCastBanner: banner,
    lastTransmute: result ? null : state.lastTransmute, spark: resetSpark(state.spark),
    forgeLog: [receipt, ...state.forgeLog].slice(0, 3), anvilRackIndices: [], confirmZeroCast: false,
    wardKeyPrimed: !result && state.wardKeyPrimed, feedback: null,
  };
  if (lethal || state.turn >= boss.turns) return finishBattle(next, receipt, lethal);

  const { targets, turn, locks, bag, hand, discard, kept } = refillPlan ?? planTurnRefill(state, spentIndices);
  boss.isFinalTurn = turn === boss.turns;
  if (targets.size) hazardsHit.push({ kind: targets.values().next().value, letters: [...targets.keys()].map((i) => kept[i].letter) });
  if (locks.length) {
    const letters = [...new Set(hand.filter((tile) => tile?.locked).map((tile) => tile.letter))].sort();
    if (letters.length) hazardsHit.push({ kind: locks.some((l) => !VOWELS.has(l)) ? 'LOCK_CONS' : 'LOCK', letters });
  }
  const note = hazardsHit.map(({ kind, letters }) => ` · ${kind} ${letters.join(',')}`).join('');
  return { ...next, turn, hand, bag, discard, feedback: { kind: result ? 'good' : 'info', text: banner + note } };
}

function planTurnRefill(state, spentIndices) {
  const targets = keptHazardTargets(state, spentIndices);
  const spent = new Set(spentIndices);
  const discard = [...state.discard, ...spentIndices.map((i) => state.hand[i]).filter(Boolean).sort(byId)];
  const kept = state.hand.map((tile, i) => spent.has(i) || !tile ? null : {
    ...tile, turnsHeld: (tile.turnsHeld ?? 0) + 1, rusted: tile.rusted || targets.get(i) === 'RUST',
    hexed: tile.hexed || targets.get(i) === 'HEX',
  });
  const turn = state.turn + 1;
  const locks = getBossTurnRules(state.boss, turn).lockedLetters;
  const bag = [...state.bag];
  const hand = lockHand(refillHandBalanced(kept, bag, discard, battleRng(state, `:turn:${turn}`), locks), locks);
  return { targets, turn, locks, bag, hand, discard, kept };
}

export function castForgedWord(state) {
  if (state.phase !== 'battle' || state.reforgeMode) return state;
  const result = evaluateCurrentAnvil(state);
  if (!result.valid) return {
    ...state, confirmZeroCast: false,
    feedback: { kind: result.reasonCode === 'LOCKED_TILE' ? 'frost' : 'error', text: result.reasonText },
  };
  if (!result.finalDamage && !state.confirmZeroCast) {
    return { ...warn(state, '0 DMG CAST · PRESS ENTER AGAIN TO ADVANCE TURN'), confirmZeroCast: true };
  }
  return spendTurn(state, result, state.anvilRackIndices);
}

function planScrap(state) {
  const reason = state.phase !== 'battle' || state.turn > state.boss.turns ? 'No battle turn to spend.'
    : state.reforgeMode ? 'Exit Reforge to scrap this turn.' : '';
  const lastTurn = state.phase === 'battle' && state.turn === state.boss.turns;
  const spentIndices = reason || lastTurn ? [] : state.anvilRackIndices.length ? state.anvilRackIndices.filter((i) => state.hand[i])
    : state.hand.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile && !tile.locked)
      .sort((a, b) => byId(a.tile, b.tile)).slice(0, 4).map(({ i }) => i);
  const refill = reason || lastTurn ? null : planTurnRefill(state, spentIndices);
  const extraIndices = refill ? refill.kept.flatMap((tile, i) => tile && (!refill.hand[i] || refill.hand[i].justDrawn) ? [i] : []) : [];
  const discardIndices = [...spentIndices, ...extraIndices];
  const letters = discardIndices.map((i) => state.hand[i].letter).join(' ');
  const label = letters ? `SCRAP ${letters} · COSTS 1 TURN` : 'SCRAP · COSTS 1 TURN';
  return { info: { allowed: !reason, reason, discardIndices, extraIndices, label, turnCost: 1 }, spentIndices, refill };
}

export function getScrapInfo(state) {
  return planScrap(state).info;
}

export function scrapTurnFallback(state) {
  const { info, spentIndices, refill } = planScrap(state);
  return info.allowed ? spendTurn(state, null, spentIndices, refill) : state;
}

const playableCache = new WeakMap();

/** Any dictionary spell from unlocked tiles, including legal 0-damage casts. */
export function hasAnyPlayableWord(state) {
  if (state.phase !== 'battle') return true;
  const letters = state.hand.filter((tile) => tile && !tile.locked).map(({ letter }) => letter).sort().join('');
  const excluded = state.boss.noRepeatWords ? state.boss.usedWords ?? [] : [];
  let cache = playableCache.get(state.lexicon);
  if (!cache) playableCache.set(state.lexicon, (cache = new Map()));
  const key = [letters, ...excluded].join(':');
  if (cache.has(key)) {
    const found = cache.get(key);
    cache.delete(key);
    cache.set(key, found);
    return found;
  }
  let found = false;
  for (const word of state.lexicon.words) {
    if (word.length > letters.length || excluded.includes(word)) continue;
    let remaining = letters;
    for (const letter of word) {
      const i = remaining.indexOf(letter);
      if (i < 0) break;
      remaining = remaining.slice(0, i) + remaining.slice(i + 1);
    }
    if (remaining.length !== letters.length - word.length) continue;
    found = true;
    break;
  }
  cache.set(key, found);
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return found;
}

const commonIndexCache = new WeakMap();
const insightCache = new WeakMap();

function getCommonEntries(lexicon) {
  let entries = commonIndexCache.get(lexicon);
  if (entries) return entries;
  entries = [];
  for (const word of lexicon.origins.keys()) {
    if (word.length < 3 || word.length > 9 || !lexicon.words.has(word)) continue;
    let mask = 0;
    const counts = new Uint8Array(26);
    for (let i = 0; i < word.length; i++) {
      const code = word.charCodeAt(i) - 65;
      mask |= 1 << code;
      counts[code]++;
    }
    entries.push({ word, mask, counts });
  }
  commonIndexCache.set(lexicon, entries);
  return entries;
}

function unlockedRackProfile(state) {
  const byLetter = new Map();
  const handCounts = new Uint8Array(26);
  let handMask = 0;
  let totalHandTiles = 0;
  const seer = hasRelic(state, 'seer_eye');
  state.hand.forEach((tile, index) => {
    if (!tile) return;
    totalHandTiles++;
    if (tile.locked) return;
    const code = tile.letter.charCodeAt(0) - 65;
    handMask |= 1 << code;
    handCounts[code]++;
    if (!byLetter.has(tile.letter)) byLetter.set(tile.letter, []);
    byLetter.get(tile.letter).push({ tile, index });
  });
  for (const list of byLetter.values()) {
    list.sort((a, b) => Number(!seer && a.tile.hexed) - Number(!seer && b.tile.hexed)
      || Number(a.tile.rusted) - Number(b.tile.rusted)
      || tilePoints(b.tile) - tilePoints(a.tile)
      || byId(a.tile, b.tile));
  }
  const lettersKey = [...byLetter.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([l, list]) => l.repeat(list.length)).join('');
  return { byLetter, handCounts, handMask, totalHandTiles, lettersKey };
}

function commonMatchesForState(state, profile) {
  const excluded = state.boss.noRepeatWords ? new Set(state.boss.usedWords ?? []) : null;
  const entries = getCommonEntries(state.lexicon);
  const { handMask, handCounts } = profile;
  const matched = [];
  for (const entry of entries) {
    if ((entry.mask & handMask) !== entry.mask || excluded?.has(entry.word)) continue;
    const w = entry.word;
    let ok = true;
    for (let i = 0; i < w.length; i++) {
      const code = w.charCodeAt(i) - 65;
      if (entry.counts[code] > handCounts[code]) { ok = false; break; }
    }
    if (ok) matched.push(w);
  }
  return matched;
}

const tileCombatSig = ({ tile }) => `${Number(Boolean(tile.hexed))}${Number(Boolean(tile.rusted))}${Number((tile.turnsHeld ?? 0) >= 1)}:${tilePoints(tile)}`;

function distinctLetterSubsets(list, need) {
  if (list.length <= need) return [list.slice(0, need)];
  const subsets = [];
  const seenSig = new Set();
  const cur = [];
  const dfs = (start) => {
    if (cur.length === need) {
      const sig = cur.map(tileCombatSig).sort().join('|');
      if (!seenSig.has(sig)) {
        seenSig.add(sig);
        subsets.push([...cur]);
      }
      return;
    }
    for (let i = start; i <= list.length - (need - cur.length); i++) {
      cur.push(list[i]);
      dfs(i + 1);
      cur.pop();
    }
  };
  dfs(0);
  return subsets;
}

function evaluateCandidateWord(word, state, profile) {
  const counts = new Map();
  for (const ch of word) counts.set(ch, (counts.get(ch) ?? 0) + 1);

  const perLetterChoices = [];
  for (const [ch, need] of counts.entries()) {
    perLetterChoices.push([ch, distinctLetterSubsets(profile.byLetter.get(ch), need)]);
  }

  let assignments = [new Map()];
  for (const [ch, subsets] of perLetterChoices) {
    if (subsets.length === 1) {
      for (const map of assignments) map.set(ch, subsets[0]);
      continue;
    }
    const next = [];
    for (const map of assignments) {
      for (const sub of subsets) {
        const copy = new Map(map);
        copy.set(ch, sub);
        next.push(copy);
        if (next.length >= 16) break;
      }
      if (next.length >= 16) break;
    }
    assignments = next;
  }

  let best = null;
  for (const choiceMap of assignments) {
    const used = new Map();
    const indices = [];
    const tiles = [];
    for (const ch of word) {
      const k = used.get(ch) ?? 0;
      const pick = choiceMap.get(ch)[k];
      used.set(ch, k + 1);
      indices.push(pick.index);
      tiles.push(pick.tile);
    }
    const ev = computeSpellDamage({
      ...state, tiles, unspentCount: profile.totalHandTiles - tiles.length,
    });
    if (!best) {
      best = { word, indices, ev };
      continue;
    }
    const better = (Number(ev.isLethal) - Number(best.ev.isLethal))
      || (Number(ev.shieldCountered) - Number(best.ev.shieldCountered))
      || (ev.finalDamage - best.ev.finalDamage);
    if (better > 0) best = { word, indices, ev };
  }
  return best;
}

/** Count common formable words and effective pierce candidates on the current unlocked rack. */
export function getRackInsight(state) {
  if (state.phase !== 'battle' || !state.boss) return { count: 0, longest: 0, pierceCount: 0 };
  const profile = unlockedRackProfile(state);
  const rules = getBossTurnRules(state.boss, state.turn, Number(hasRelic(state, 'seer_eye')));
  const pierceMin = rules.shield > 0 && rules.pierceMinLen > 0 ? rules.pierceMinLen : 0;
  const minEffLen = Math.max(pierceMin, rules.minDamageLength);
  const excluded = state.boss.noRepeatWords ? (state.boss.usedWords ?? []).join(',') : '';
  const key = `${profile.lettersKey}|${pierceMin}|${rules.minDamageLength}|${excluded}`;
  let cache = insightCache.get(state.lexicon);
  if (!cache) insightCache.set(state.lexicon, (cache = new Map()));
  if (cache.has(key)) {
    const cached = cache.get(key);
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const matches = commonMatchesForState(state, profile);
  let longest = 0;
  let pierceCount = 0;
  for (const word of matches) {
    if (word.length > longest) longest = word.length;
    if (pierceMin && word.length >= minEffLen) pierceCount++;
  }
  const insight = { count: matches.length, longest, pierceCount };
  cache.set(key, insight);
  if (cache.size > 250) cache.delete(cache.keys().next().value);
  return insight;
}

function selectBestCommonWord(state, { preferOpening = false } = {}) {
  const profile = unlockedRackProfile(state);
  const matches = commonMatchesForState(state, profile);
  if (!matches.length) return null;
  const rules = getBossTurnRules(state.boss, state.turn, Number(hasRelic(state, 'seer_eye')));
  const needPierce = rules.shield > 0 && rules.pierceMinLen > 0;
  const pure = preferOpening && hasRelic(state, 'pure_forge');
  const pool = preferOpening && matches.some((w) => w.length >= 4 && w.length <= 6)
    ? matches.filter((w) => w.length >= 4 && w.length <= 6) : matches;

  let best = null;
  for (const word of pool) {
    const cand = evaluateCandidateWord(word, state, profile);
    if (!cand?.ev.valid) continue;
    const isIso5 = pure && word.length >= 5 && cand.ev.analysis.isIsogram;
    const dmg = cand.ev.finalDamage;
    const dealsDamage = dmg > 0;
    const pierce = Boolean(cand.ev.shieldCountered);
    const dist = Math.abs(word.length - 5);
    if (!best) {
      best = { ...cand, pierce, dealsDamage, isIso5, dmg, dist };
      continue;
    }
    const cmp = preferOpening
      ? (Number(dealsDamage) - Number(best.dealsDamage)) || (Number(isIso5) - Number(best.isIso5))
        || (dmg - best.dmg) || (best.dist - dist)
      : (Number(cand.ev.isLethal) - Number(best.ev.isLethal))
        || (Number(dealsDamage) - Number(best.dealsDamage))
        || (needPierce ? Number(pierce) - Number(best.pierce) : 0)
        || (dmg - best.dmg)
        || (best.dist - dist)
        || (best.word.length - word.length);
    if (cmp > 0 || (cmp === 0 && word < best.word)) {
      best = { ...cand, pierce, dealsDamage, isIso5, dmg, dist };
    }
  }
  return best;
}

export function getCommonOpeningHint(state) {
  if (state.phase !== 'battle' || !state.boss) return null;
  return selectBestCommonWord(state, { preferOpening: true })?.word ?? null;
}

export function getSparkState(state) {
  return state.spark ?? { left: 0, max: 0, stage: 0, pick: null };
}

export function useSpark(state) {
  if (state.phase !== 'battle' || !state.boss) return state;
  if (state.reforgeMode) return warn(state, 'EXIT REFORGE TO USE SPARK');
  const spark = getSparkState(state);
  if (spark.stage >= 2) return state;
  if (spark.stage === 1) return { ...state, spark: { ...spark, stage: 2 }, feedback: null };
  if (spark.left <= 0) return warn(state, spark.max > 0 ? 'NO SPARKS LEFT THIS FIGHT' : 'NO SPARKS AT THIS ASCENSION');
  const chosen = selectBestCommonWord(state);
  if (!chosen) return warn(state, 'NO COMMON WORD ON THIS RACK — TRY REFORGE');
  if (chosen.ev.finalDamage <= 0) return warn(state, 'NO DAMAGING COMMON WORD THIS TURN — TRY REFORGE');
  const { word, indices, ev } = chosen;
  const relicNames = [...new Set([
    ...ev.additives.map((a) => a.name),
    ...ev.multipliers.filter((m) => m.applied).map((m) => m.name),
  ])];
  const pick = {
    word, indices, length: word.length, prefix: word.slice(0, word.length <= 3 ? 1 : 2),
    damage: ev.finalDamage, pierce: Boolean(ev.shieldCountered), lethal: Boolean(ev.isLethal), relicNames,
  };
  return {
    ...state,
    spark: { ...spark, left: spark.left - 1, stage: 1, pick },
    stats: { ...state.stats, sparksUsed: (state.stats.sparksUsed ?? 0) + 1 },
    feedback: null,
  };
}

export function loadSparkWord(state) {
  if (state.phase !== 'battle' || state.reforgeMode) return state;
  const spark = state.spark;
  if (!spark || spark.stage < 1 || !spark.pick) return state;
  if (!spark.pick.indices.every((idx) => state.hand[idx] && !state.hand[idx].locked)) {
    return warn(state, 'SPARK HINT STALE — TRY ANOTHER CAST');
  }
  return {
    ...state,
    anvilRackIndices: [...spark.pick.indices],
    spark: { ...spark, stage: 2 },
    confirmZeroCast: false,
    feedback: null,
  };
}
