/**
 * Pure SPELLSMITH run transitions. Phases: title, draft, map, shop, rest, shrine, battle, summary.
 * Run state: seed/ascension, embers, relics/maxRelicSlots, pendingRelicReplace, bagMods
 * (letterBonus/extraLetters), routeMap (crossroadsIndex/choices/visited), shop/rest/shrine
 * offers, boss (isElite/spriteId/paletteVariant/lastWordLength/usedWords), hand tiles
 * (turnsHeld/bonusPoints), lastCastMeta, summaryRecord and cumulative stats.
 * Flow: createRunState(seed, lexicon, ascension=0), setRunAscension(state, level),
 * enterStarterDraft(state), chooseDraftRelic(state, relicId), chooseRouteNode(state, nodeId).
 * Shop: buyShopItem(state, slotId), rerollShop(state), sellOwnedRelic(state, relicId),
 * leaveShop(state). Draft/shop: resolveRelicReplace(state, dropRelicIdOrNull).
 * chooseRestOption(state, optionId) accepts temper:LETTER. chooseShrineOption(state, optionId)
 * accepts transmute:RELIC_ID. Bare temper/transmute select the first offered target.
 * Combat actions (state first): forgeTileByRackIndex(rackIndex), forgeTileByLetter(letter),
 * unforgeTileAt(anvilPos), popLastForgedTile(), clearAnvilTiles(), shuffleRackOrder(),
 * toggleReforgeMode(forceState=null), toggleReforgeCandidate(rackIndex), commitReforgeSwap(),
 * castForgedWord(), scrapTurnFallback(). Read-only previews: evaluateCurrentAnvil(state)
 * (formula + warnings), predictKeptHazardTargets(state), hasAnyPlayableWord(state).
 * lastCastMeta: word/damage/pierced/isLethal/isPalindrome/effectiveMult/triggers/hazardsHit/
 * embersEarned. It changes on a cast and clears on scrap or a new encounter. Save summary with
 * summaryRecord: recordCompletedRun(state) from records.js.
 */
import { BOSS_GAUNTLET, getBossTurnRules } from '../data/bosses.js';
import { scaleEncounter, wardenTurnBudget } from '../data/ascension.js';
import { HAND_SIZE, VOWELS } from '../data/letters.js';
import { RELIC_CATALOG, STARTER_RELIC_IDS } from '../data/relics.js';
import { computeSpellDamage, tilePoints } from './damage-formula.js';
import { normalizeSeed } from './seeded-rng.js';
import { createBattleBag, refillHandBalanced, reforgeTilesBalanced } from './tile-bag.js';
import { buildRest, buildRouteMap, buildShop, buildShrine, RARITY_PRICE, scopedRng, unownedRelics } from './route-map.js';
import { summarizeRunRecord } from './records.js';

const hasRelic = (state, id) => state.relics.some((relic) => relic.id === id);
const warn = (state, text) => ({ ...state, feedback: { kind: 'warn', text } });
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const resale = (relic) => Math.floor(RARITY_PRICE[relic.rarity] / 2);
const battleRng = (state, scope) => scopedRng(state, `bag:${state.actIndex}:${state.boss.id}${scope}`);
const lockHand = (hand, locks) => hand.map((tile) => tile && ({ ...tile, locked: locks.includes(tile.letter) }));

export function createRunState(seed, lexicon, ascension = 0) {
  const level = Number.isInteger(ascension) && ascension >= 0 && ascension <= 5 ? ascension : 0;
  return {
    seed: normalizeSeed(seed), lexicon, ascension: level, turnBudget: wardenTurnBudget(level),
    phase: 'title', outcome: null, actIndex: 0, boss: null, turn: 1, embers: level >= 2 ? 0 : 15,
    maxRelicSlots: 5, relics: [], pendingRelicReplace: null, draftOffers: [], draftTitle: '', draftSubtitle: '',
    bagMods: { letterBonus: {}, extraLetters: [] }, bagGilds: {}, bellowsBoon: 0,
    routeMap: { crossroadsIndex: 0, choices: [], visited: [] }, shop: null, rest: null, shrine: null,
    bag: [], discard: [], hand: Array(HAND_SIZE).fill(null), anvilRackIndices: [],
    reforgeMode: false, reforgeSelected: [], reforgesLeft: 2, reforgesMax: 2, reforgeSwapLimit: 3, wardKeyPrimed: false,
    visualShuffleCount: 0, confirmZeroCast: false, feedback: null, lastCastBanner: null, lastCastMeta: null,
    forgeLog: [], bossRecords: [], summaryRecord: null,
    stats: {
      bestWord: '-', bestDamage: 0, bestMultiplier: 1, totalWordsCast: 0, totalTurnsUsed: 0,
      totalDamage: 0, relicDamageBonus: {}, relicTriggers: {}, topSpells: [],
    },
  };
}

export function setRunAscension(state, level) {
  if (state.phase !== 'title' || !Number.isInteger(level) || level < 0 || level > 5 || level === state.ascension) return state;
  return createRunState(state.seed, state.lexicon, level);
}

export function buildDraftChoices(state) {
  if (!state.boss) return STARTER_RELIC_IDS.map((id) => RELIC_CATALOG[id]);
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
  return {
    ...state, phase: 'draft', draftOffers: buildDraftChoices(state),
    draftTitle: 'CHOOSE YOUR STARTER RELIC', draftSubtitle: 'SELECT 1 OF 3 FORGE RELICS TO BEGIN ACT I',
  };
}

function startEncounter(state, actIndex, elitePreview = null) {
  const template = elitePreview ?? scaleEncounter(BOSS_GAUNTLET[actIndex], state.ascension);
  const boss = { ...template, hp: template.maxHp, turnsUsed: 0, lastWordLength: null, usedWords: [] };
  const hasBellows = hasRelic(state, 'master_bellows');
  const reforgesMax = (state.ascension === 5 && boss.id === 'last_word' ? 1 : 2)
    + Number(hasBellows) + (boss.isElite ? 0 : state.bellowsBoon);
  const rng = battleRng({ ...state, actIndex, boss }, '');
  const bag = createBattleBag(rng, state.bagMods, state.bagGilds);
  const discard = [];
  const locks = getBossTurnRules(boss, 1).lockedLetters;
  let hand = lockHand(refillHandBalanced([], bag, discard, rng, locks), locks);
  if (state.ascension >= 4) {
    const consonants = hand.filter((tile) => !VOWELS.has(tile.letter));
    const target = consonants[rng.int(consonants.length)];
    const status = boss.act <= 3 ? 'rusted' : 'hexed';
    hand = hand.map((tile) => tile === target ? { ...tile, [status]: true } : tile);
  }
  return {
    ...state, phase: 'battle', actIndex, boss, turn: 1, bag, discard, hand,
    draftOffers: [], shop: null, rest: null, shrine: null, bellowsBoon: boss.isElite ? state.bellowsBoon : 0,
    reforgesLeft: reforgesMax, reforgesMax, reforgeSwapLimit: hasBellows ? 4 : 3, wardKeyPrimed: false,
    anvilRackIndices: [], reforgeSelected: [], reforgeMode: false, confirmZeroCast: false,
    feedback: null, lastCastBanner: null, lastCastMeta: null, forgeLog: [],
  };
}

function finishDraft(state) {
  const next = { ...state, draftOffers: [] };
  if (!state.boss) return startEncounter(next, 0);
  if (state.boss.isElite) return startEncounter(next, state.actIndex + 1);
  return { ...next, phase: 'map', routeMap: buildRouteMap(state, state.actIndex) };
}

function offerRelic(state, relic) {
  if (state.relics.length >= state.maxRelicSlots) return { ...state, pendingRelicReplace: relic };
  const next = { ...state, relics: [...state.relics, relic] };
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
  let next = { ...state, pendingRelicReplace: null };
  if (dropRelicIdOrNull === null) {
    next.embers += 25;
  } else {
    const dropping = state.relics.find(({ id }) => id === dropRelicIdOrNull);
    if (!dropping) return state;
    next.relics = state.relics.map((relic) => relic === dropping ? pending : relic);
    next.embers += resale(dropping);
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
  if (state.embers < item.cost) return warn(state, 'NOT ENOUGH EMBERS');
  const next = {
    ...state, embers: state.embers - item.cost, feedback: null,
    shop: { ...state.shop, items: state.shop.items.map((offer) => offer === item ? { ...offer, sold: true } : offer) },
  };
  if (item.kind === 'relic') return offerRelic(next, item.relic);
  return { ...next, bagGilds: { ...state.bagGilds, [item.letter]: (state.bagGilds[item.letter] ?? 0) + item.bonus } };
}

export function rerollShop(state) {
  if (state.phase !== 'shop' || state.pendingRelicReplace) return state;
  if (state.embers < state.shop.rerollCost) return warn(state, 'NOT ENOUGH EMBERS');
  return { ...state, shop: buildShop(state, state.shop.rerollCount + 1), embers: state.embers - state.shop.rerollCost, feedback: null };
}

export function sellOwnedRelic(state, relicId) {
  if (state.phase !== 'shop' || state.pendingRelicReplace) return state;
  const relic = state.relics.find(({ id }) => id === relicId);
  return relic ? { ...state, relics: state.relics.filter((r) => r !== relic), embers: state.embers + resale(relic) } : state;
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
    const old = RELIC_CATALOG[chosen];
    const pool = unownedRelics(state, scopedRng(state, `shrine:${state.actIndex}`));
    const relic = pool.find((r) => RARITY_PRICE[r.rarity] > RARITY_PRICE[old.rarity]);
    if (!relic) return state;
    next.relics = state.relics.map((r) => r.id === chosen ? relic : r);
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
  candidates.sort((a, b) => Number(a.tile.locked) - Number(b.tile.locked) ||
    Number(a.tile.hexed) - Number(b.tile.hexed) || Number(a.tile.rusted) - Number(b.tile.rusted) ||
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
    reforgeSelected: state.reforgeSelected.map((i) => order.indexOf(i)), feedback: null,
  };
}

export function toggleReforgeMode(state, forceState = null) {
  if (state.phase !== 'battle') return state;
  const target = forceState ?? !state.reforgeMode;
  if (target && state.reforgesLeft <= 0) return warn(state, 'NO REFORGE CHARGES LEFT IN THIS BATTLE');
  return {
    ...state, reforgeMode: target, reforgeSelected: [], anvilRackIndices: target ? [] : state.anvilRackIndices,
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
    reforgeSelected: removing ? selected.filter((i) => i !== rackIndex) : [...selected, rackIndex],
  };
}

export function commitReforgeSwap(state) {
  if (state.phase !== 'battle') return state;
  if (state.reforgesLeft <= 0 || !state.reforgeSelected.length) return warn(state, 'SELECT 1+ TILES TO REFORGE');
  const bag = [...state.bag];
  const discard = [...state.discard];
  const locks = getBossTurnRules(state.boss, state.turn).lockedLetters;
  const rng = battleRng(state, `:reforge:${state.reforgesLeft}`);
  const selected = [...state.reforgeSelected].sort((a, b) => byId(state.hand[a], state.hand[b]));
  const hand = lockHand(reforgeTilesBalanced(state.hand, selected, bag, discard, rng, locks), locks);
  return {
    ...state, bag, discard, hand, reforgeMode: false, reforgeSelected: [], reforgesLeft: state.reforgesLeft - 1,
    wardKeyPrimed: state.wardKeyPrimed || (state.reforgesLeft === state.reforgesMax && hasRelic(state, 'ward_key')),
    feedback: { kind: 'good', text: 'REFORGED · FREE ACTION' },
  };
}

export function evaluateCurrentAnvil(state) {
  if (state.phase !== 'battle') return null;
  const tiles = state.anvilRackIndices.map((idx) => state.hand[idx]);
  return computeSpellDamage({ ...state, tiles, unspentCount: state.hand.filter(Boolean).length - tiles.length });
}

export function predictKeptHazardTargets(state) {
  if (state.phase !== 'battle') return new Map();
  const { endHazardKind, endHazardCount } = getBossTurnRules(state.boss, state.turn);
  if (!endHazardCount) return new Map();
  const status = endHazardKind === 'RUST' ? 'rusted' : 'hexed';
  const kept = state.hand.map((tile, i) => ({ tile, i })).filter(
    ({ tile, i }) => tile && !tile[status] && !state.anvilRackIndices.includes(i),
  );
  kept.sort((a, b) => tilePoints(b.tile) - tilePoints(a.tile) || byId(a.tile, b.tile));
  return new Map(kept.slice(0, endHazardCount).map(({ i }) => [i, endHazardKind]));
}

function runGrade(turns, ascension) {
  if (turns <= (ascension === 5 ? 16 : 17)) return 'S';
  if (turns <= 21) return 'A';
  return turns <= 25 ? 'B' : 'C';
}

function finishBattle(state, receipt, lethal) {
  const { boss, actIndex } = state;
  const record = {
    id: boss.id, isElite: boss.isElite, act: boss.act, roman: boss.roman, name: boss.name,
    turnsUsed: boss.turnsUsed, maxTurns: boss.turns, killingWord: receipt.word,
    killingDamage: receipt.damage, status: lethal ? 'DEFEATED' : 'SURVIVED',
  };
  const next = { ...state, bossRecords: [...state.bossRecords, record] };
  if (!lethal || (!boss.isElite && actIndex === BOSS_GAUNTLET.length - 1)) {
    next.phase = 'summary';
    next.outcome = lethal ? 'victory' : 'defeat';
    next.stats = { ...next.stats, grade: lethal ? runGrade(next.stats.totalTurnsUsed, next.ascension) : 'F' };
    next.summaryRecord = summarizeRunRecord(next);
    return next;
  }
  return {
    ...next, phase: 'draft', draftOffers: buildDraftChoices(next),
    draftTitle: `✓ ${boss.name} DEFEATED · CHOOSE 1 RELIC`,
    draftSubtitle: boss.isElite ? 'ELITE REWARD · RARE+ DRAFT' : 'TAKE A RELIC BEFORE THE CROSSROADS',
  };
}

function spendTurn(state, result, spentIndices) {
  const word = result?.analysis.word ?? 'SCRAP';
  const damage = result?.finalDamage ?? 0;
  const hp = Math.max(0, state.boss.hp - damage);
  const lethal = hp === 0;
  const boss = { ...state.boss, hp, turnsUsed: state.boss.turnsUsed + 1 };
  const stats = { ...state.stats, totalTurnsUsed: state.stats.totalTurnsUsed + Number(!boss.isElite) };
  const earned = lethal ? (boss.isElite ? 45 : 25) + (boss.turns - state.turn) * 5 + Math.min(10, Math.floor(result.overkill / 10)) : 0;
  const receipt = {
    turn: state.turn, word, length: result?.analysis.length ?? 0, damage, hpBefore: state.boss.hp, hpAfter: hp,
    pierced: result?.pierced ?? false, hexSuppressed: result?.hexSuppressed ?? false,
    shieldBlocked: result ? Math.min(result.effectiveShield, result.afterBoss) : 0, mult: result?.effectiveMult ?? 1,
  };
  const hazardsHit = [];
  let lastCastMeta = null;
  if (result) {
    boss.lastWordLength = word.length;
    boss.usedWords = [...boss.usedWords, word];
    stats.totalWordsCast++;
    stats.totalDamage += damage;
    stats.bestMultiplier = Math.max(stats.bestMultiplier, result.effectiveMult);
    if (damage >= stats.bestDamage) {
      stats.bestDamage = damage;
      stats.bestWord = word;
    }
    stats.topSpells = [...stats.topSpells, { word, damage }].sort((a, b) => b.damage - a.damage).slice(0, 5);
    stats.relicTriggers = { ...stats.relicTriggers };
    stats.relicDamageBonus = { ...stats.relicDamageBonus };
    const triggers = [];
    let mult = 1;
    for (const relic of state.relics) {
      const add = result.additives.find(({ id }) => id === relic.id);
      const multiplier = result.multipliers.find(({ id }) => id === relic.id);
      if (relic.id === 'seer_eye') {
        const naturalPierce = getBossTurnRules(boss, state.turn).pierceMinLen;
        const label = result.pierced && word.length < naturalPierce ? '−1 PRC'
          : result.analysis.hasHex && result.effectiveMult > 1 ? 'HEX BYPASS' : null;
        if (label) {
          triggers.push({ relicId: relic.id, label });
          stats.relicTriggers[relic.id] = (stats.relicTriggers[relic.id] ?? 0) + 1;
        }
      }
      if (!add && !multiplier) continue;
      const nextMult = Math.min(result.effectiveMult, mult * (multiplier?.factor ?? 1));
      if (!add && nextMult === mult) continue;
      const extra = add ? add.amount * result.effectiveMult : result.subtotal * (nextMult - mult);
      stats.relicDamageBonus[relic.id] = (stats.relicDamageBonus[relic.id] ?? 0) + extra;
      stats.relicTriggers[relic.id] = (stats.relicTriggers[relic.id] ?? 0) + 1;
      triggers.push({ relicId: relic.id, label: add ? `+${add.amount}` : `×${nextMult / mult}` });
      mult = nextMult;
    }
    lastCastMeta = {
      word, damage, pierced: result.pierced, isLethal: lethal, isPalindrome: result.analysis.isPalindrome,
      effectiveMult: result.effectiveMult, triggers, hazardsHit, embersEarned: earned,
    };
  }

  const banner = result ? `"${word}" DEALT ${damage} DMG${result.pierced ? ' [PIERCE]' : ''}`
    : 'SCRAP TURN · REDREW TILES FOR 0 DMG';
  const next = {
    ...state, boss, stats, embers: state.embers + earned, lastCastMeta, lastCastBanner: banner,
    forgeLog: [receipt, ...state.forgeLog].slice(0, 3), anvilRackIndices: [], confirmZeroCast: false,
    wardKeyPrimed: !result && state.wardKeyPrimed, feedback: null,
  };
  if (lethal || state.turn >= boss.turns) return finishBattle(next, receipt, lethal);

  const targets = predictKeptHazardTargets({ ...state, anvilRackIndices: spentIndices });
  const spent = new Set(spentIndices);
  const discard = [...state.discard, ...spentIndices.map((i) => state.hand[i]).sort(byId)];
  const kept = state.hand.map((tile, i) => spent.has(i) ? null : {
    ...tile, turnsHeld: tile.turnsHeld + 1, rusted: tile.rusted || targets.get(i) === 'RUST',
    hexed: tile.hexed || targets.get(i) === 'HEX',
  });
  if (targets.size) hazardsHit.push({ kind: targets.values().next().value, letters: [...targets.keys()].map((i) => kept[i].letter) });
  const turn = state.turn + 1;
  const locks = getBossTurnRules(boss, turn).lockedLetters;
  const bag = [...state.bag];
  const hand = lockHand(refillHandBalanced(kept, bag, discard, battleRng(state, `:turn:${turn}`), locks), locks);
  if (locks.length) {
    const letters = [...new Set(hand.filter((tile) => tile.locked).map((tile) => tile.letter))].sort();
    if (letters.length) hazardsHit.push({ kind: locks.some((l) => !VOWELS.has(l)) ? 'LOCK_CONS' : 'LOCK', letters });
  }
  const note = hazardsHit.map(({ kind, letters }) => ` · ${kind} ${letters.join(',')}`).join('');
  return { ...next, turn, hand, bag, discard, feedback: { kind: result ? 'good' : 'info', text: banner + note } };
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

export function scrapTurnFallback(state) {
  if (state.phase !== 'battle' || state.reforgeMode) return state;
  const indices = state.anvilRackIndices.length ? state.anvilRackIndices
    : state.hand.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile && !tile.locked)
      .sort((a, b) => byId(a.tile, b.tile)).slice(0, 4).map(({ i }) => i);
  return spendTurn(state, null, indices);
}

const playableCache = new WeakMap();

/** Any dictionary spell from unlocked tiles, including legal 0-damage casts. */
export function hasAnyPlayableWord(state) {
  if (state.phase !== 'battle') return true;
  const letters = state.hand.filter((tile) => tile && !tile.locked).map(({ letter }) => letter).sort().join('');
  const excluded = state.boss.noRepeatWords ? state.boss.usedWords : [];
  let cache = playableCache.get(state.lexicon);
  if (!cache) playableCache.set(state.lexicon, (cache = new Map()));
  const key = [letters, ...excluded].join(':');
  if (cache.has(key)) return cache.get(key);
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
  return found;
}
