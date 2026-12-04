/**
 * Pure run & combat state machine for SPELLSMITH (zero DOM dependencies).
 */

import { BOSS_GAUNTLET, getBossTurnRules } from '../data/bosses.js';
import { HAND_SIZE } from '../data/letters.js';
import { RELIC_CATALOG, RELIC_ORDER, STARTER_RELIC_IDS } from '../data/relics.js';
import { computeSpellDamage } from './damage-formula.js';
import { createSeededRng, normalizeSeed } from './seeded-rng.js';
import { createBattleBag, refillHandBalanced, reforgeTilesBalanced } from './tile-bag.js';

function cloneBoss(template) {
  return {
    ...template,
    hp: template.maxHp,
    turnsUsed: 0,
  };
}

function getNextTurnLockList(boss, turn) {
  if (turn >= boss.turns) return [];
  return getBossTurnRules(boss, turn + 1).lockedVowels;
}

function syncHandLocks(hand, boss, turn) {
  const lockSet = new Set(getBossTurnRules(boss, turn).lockedVowels);
  return hand.map((tile) =>
    tile ? { ...tile, locked: lockSet.has(tile.letter) } : null,
  );
}

/** Pick 3 distinct draft relics deterministically, preferring 1 synergy + 1 varied/tactical. */
export function buildDraftChoices(state) {
  if (state.actIndex === 0 && state.relics.length === 0) {
    return STARTER_RELIC_IDS.map((id) => RELIC_CATALOG[id]);
  }
  const ownedIds = new Set(state.relics.map((r) => r.id));
  const ownedTags = new Set(state.relics.map((r) => r.tag));
  const pool = RELIC_ORDER.filter((id) => !ownedIds.has(id)).map((id) => RELIC_CATALOG[id]);

  const synergyPool = state.rng.shuffle(pool.filter((r) => ownedTags.has(r.tag)));
  const generalPool = state.rng.shuffle(pool);
  const picked = [];
  const pickedIds = new Set();

  if (synergyPool.length > 0) {
    picked.push(synergyPool[0]);
    pickedIds.add(synergyPool[0].id);
  }
  for (const relic of generalPool) {
    if (picked.length >= 3) break;
    if (pickedIds.has(relic.id)) continue;
    picked.push(relic);
    pickedIds.add(relic.id);
  }
  return picked;
}

/** Create a brand-new seeded run starting on the Ceremonial Title screen (`3B`). */
export function createRunState(seedInput, lexicon) {
  const seed = normalizeSeed(seedInput);
  const rng = createSeededRng(seed);

  return {
    seed,
    rng,
    lexicon,
    phase: 'title', // 'title' | 'draft' | 'battle' | 'summary'
    outcome: null, // null | 'victory' | 'defeat'
    actIndex: 0,
    boss: null,
    turn: 1,
    relics: [],
    draftOffers: [],
    draftTitle: '',
    draftSubtitle: '',
    bag: [],
    discard: [],
    hand: Array(HAND_SIZE).fill(null),
    anvilRackIndices: [],
    reforgeMode: false,
    reforgeSelected: [],
    reforgesLeft: 2,
    reforgeSwapLimit: 3,
    reforgesMax: 2,
    confirmZeroCast: false,
    feedback: null,
    lastCastBanner: null,
    forgeLog: [],
    bossRecords: [],
    stats: {
      bestWord: '-',
      bestDamage: 0,
      bestMultiplier: 1,
      totalWordsCast: 0,
      totalTurnsUsed: 0,
      totalDamage: 0,
      relicDamageBonus: {},
      relicTriggers: {},
    },
  };
}

/** Transition from Ceremonial Title screen into Starter Relic Draft. */
export function enterStarterDraft(state) {
  const draftOffers = buildDraftChoices(state);
  return {
    ...state,
    phase: 'draft',
    draftOffers,
    draftTitle: 'CHOOSE YOUR STARTER RELIC',
    draftSubtitle: 'SELECT 1 OF 3 FORGE RELICS TO BEGIN ACT I',
    feedback: null,
  };
}

function startBossEncounter(state, actIndex) {
  const template = BOSS_GAUNTLET[actIndex];
  const boss = cloneBoss(template);
  const hasBellows = state.relics.some((r) => r.id === 'master_bellows');
  const reforgesMax = hasBellows ? 3 : 2;
  const reforgeSwapLimit = hasBellows ? 4 : 3;

  const bag = createBattleBag(state.rng);
  const discard = [];
  const nextTurnLocks = getNextTurnLockList(boss, 1);
  let hand = refillHandBalanced(Array(HAND_SIZE).fill(null), bag, discard, state.rng, nextTurnLocks);
  hand = syncHandLocks(hand, boss, 1);

  return {
    ...state,
    phase: 'battle',
    actIndex,
    boss,
    turn: 1,
    bag,
    discard,
    hand,
    anvilRackIndices: [],
    reforgeMode: false,
    reforgeSelected: [],
    reforgesLeft: reforgesMax,
    reforgesMax,
    reforgeSwapLimit,
    confirmZeroCast: false,
    feedback: null,
    lastCastBanner: null,
    forgeLog: [],
  };
}

/** Equip a drafted relic and start the next Boss encounter. */
export function chooseDraftRelic(state, relicId) {
  const picked = state.draftOffers.find((r) => r.id === relicId);
  if (!picked) return state;

  const nextRelics = [...state.relics, picked];
  const nextAct = state.relics.length === 0 ? 0 : state.actIndex + 1;
  return startBossEncounter({ ...state, relics: nextRelics, draftOffers: [] }, nextAct);
}

/** Move a rack tile onto the Spell Anvil if not already forged or locked. */
export function forgeTileByRackIndex(state, rackIndex) {
  if (state.phase !== 'battle') return state;
  const tile = state.hand[rackIndex];
  if (!tile) return state;
  if (state.reforgeMode) return toggleReforgeCandidate(state, rackIndex);
  if (state.anvilRackIndices.includes(rackIndex)) return unforgeTileAt(state, state.anvilRackIndices.indexOf(rackIndex));

  if (tile.locked) {
    return {
      ...state,
      confirmZeroCast: false,
      feedback: { kind: 'frost', text: `"${tile.letter}" IS LOCKED THIS TURN BY ${state.boss.name}` },
    };
  }

  return {
    ...state,
    anvilRackIndices: [...state.anvilRackIndices, rackIndex],
    confirmZeroCast: false,
    feedback: null,
  };
}

/** Smart keyboard selection when player presses A-Z: prefer unlocked -> un-hexed -> un-rusted -> highest pts -> leftmost. */
export function forgeTileByLetter(state, letterRaw) {
  if (state.phase !== 'battle') return state;
  const letter = letterRaw.toUpperCase();
  if (!/^[A-Z]$/.test(letter)) return state;

  if (state.reforgeMode) {
    const idx = state.hand.findIndex(
      (t, i) => t && t.letter === letter && !state.reforgeSelected.includes(i),
    );
    if (idx !== -1) return toggleReforgeCandidate(state, idx);
    return { ...state, feedback: { kind: 'warn', text: `NO AVAILABLE "${letter}" LEFT TO MARK` } };
  }

  const usedSet = new Set(state.anvilRackIndices);
  const candidates = [];
  for (let i = 0; i < state.hand.length; i++) {
    const t = state.hand[i];
    if (t && t.letter === letter && !usedSet.has(i)) {
      candidates.push({ index: i, tile: t });
    }
  }

  if (candidates.length === 0) {
    return {
      ...state,
      confirmZeroCast: false,
      feedback: { kind: 'warn', text: `NO "${letter}" AVAILABLE IN HAND` },
    };
  }

  const unlocked = candidates.filter((c) => !c.tile.locked);
  if (unlocked.length === 0) {
    return {
      ...state,
      confirmZeroCast: false,
      feedback: { kind: 'frost', text: `LOCKED LETTER "${letter}" CANNOT BE USED THIS TURN` },
    };
  }

  unlocked.sort((a, b) => {
    if (a.tile.hexed !== b.tile.hexed) return a.tile.hexed ? 1 : -1;
    if (a.tile.rusted !== b.tile.rusted) return a.tile.rusted ? 1 : -1;
    const ptsA = a.tile.rusted ? 1 : a.tile.basePoints;
    const ptsB = b.tile.rusted ? 1 : b.tile.basePoints;
    if (ptsA !== ptsB) return ptsB - ptsA;
    return a.index - b.index;
  });

  return {
    ...state,
    anvilRackIndices: [...state.anvilRackIndices, unlocked[0].index],
    confirmZeroCast: false,
    feedback: null,
  };
}

/** Remove one tile at `anvilPos` back to its original rack slot. */
export function unforgeTileAt(state, anvilPos) {
  if (state.phase !== 'battle') return state;
  if (anvilPos < 0 || anvilPos >= state.anvilRackIndices.length) return state;
  const next = state.anvilRackIndices.filter((_, idx) => idx !== anvilPos);
  return { ...state, anvilRackIndices: next, confirmZeroCast: false, feedback: null };
}

/** Pop the rightmost tile off the Spell Anvil (Backspace). */
export function popLastForgedTile(state) {
  if (state.phase !== 'battle' || state.anvilRackIndices.length === 0) return state;
  return unforgeTileAt(state, state.anvilRackIndices.length - 1);
}

/** Clear all tiles from the Spell Anvil back to the rack (Esc). */
export function clearAnvilTiles(state) {
  if (state.phase !== 'battle') return state;
  return { ...state, anvilRackIndices: [], confirmZeroCast: false, feedback: null };
}

/** Shuffle display positions of rack tiles while preserving anvil selection indices accurately. */
export function shuffleRackOrder(state) {
  if (state.phase !== 'battle') return state;
  const order = state.rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const inverse = new Array(HAND_SIZE);
  order.forEach((oldIdx, newIdx) => {
    inverse[oldIdx] = newIdx;
  });

  const nextHand = order.map((oldIdx) => state.hand[oldIdx]);
  const nextAnvil = state.anvilRackIndices.map((oldIdx) => inverse[oldIdx]);
  const nextReforge = state.reforgeSelected.map((oldIdx) => inverse[oldIdx]);

  return {
    ...state,
    hand: nextHand,
    anvilRackIndices: nextAnvil,
    reforgeSelected: nextReforge,
    feedback: null,
  };
}

/** Toggle Reforge mode or select/deselect rack tiles for swapping. */
export function toggleReforgeMode(state, forceState = null) {
  if (state.phase !== 'battle') return state;
  const target = forceState === null ? !state.reforgeMode : forceState;
  if (target && state.reforgesLeft <= 0) {
    return {
      ...state,
      reforgeMode: false,
      reforgeSelected: [],
      feedback: { kind: 'warn', text: 'NO REFORGE CHARGES LEFT IN THIS BATTLE' },
    };
  }
  return {
    ...state,
    reforgeMode: target,
    reforgeSelected: [],
    anvilRackIndices: target ? [] : state.anvilRackIndices,
    confirmZeroCast: false,
    feedback: target
      ? { kind: 'info', text: `REFORGE MODE: SELECT UP TO ${state.reforgeSwapLimit} TILES, THEN PRESS ENTER` }
      : null,
  };
}

/** Toggle one tile index for Reforge swapping (enters Reforge mode automatically on right-click). */
export function toggleReforgeCandidate(state, rackIndex) {
  if (state.phase !== 'battle') return state;
  if (state.reforgesLeft <= 0) {
    return {
      ...state,
      feedback: { kind: 'warn', text: 'NO REFORGE CHARGES LEFT IN THIS BATTLE' },
    };
  }
  if (!state.hand[rackIndex]) return state;

  const already = state.reforgeSelected.includes(rackIndex);
  let nextSelected;
  if (already) {
    nextSelected = state.reforgeSelected.filter((i) => i !== rackIndex);
  } else {
    if (state.reforgeSelected.length >= state.reforgeSwapLimit) {
      return {
        ...state,
        reforgeMode: true,
        feedback: { kind: 'warn', text: `MAX ${state.reforgeSwapLimit} TILES PER REFORGE` },
      };
    }
    nextSelected = [...state.reforgeSelected, rackIndex];
  }

  return {
    ...state,
    reforgeMode: nextSelected.length > 0 || state.reforgeMode,
    anvilRackIndices: [],
    reforgeSelected: nextSelected,
    confirmZeroCast: false,
    feedback: null,
  };
}

/** Execute Reforge swap without costing a turn. */
export function commitReforgeSwap(state) {
  if (state.phase !== 'battle') return state;
  if (state.reforgesLeft <= 0 || state.reforgeSelected.length === 0) {
    return {
      ...state,
      feedback: { kind: 'warn', text: 'SELECT 1+ TILES TO REFORGE' },
    };
  }

  const nextLocks = getBossTurnRules(state.boss, state.turn).lockedVowels;
  const swappedText = state.reforgeSelected.map((i) => state.hand[i].letter).join(', ');
  let nextHand = reforgeTilesBalanced(
    state.hand,
    state.reforgeSelected,
    state.bag,
    state.discard,
    state.rng,
    nextLocks,
  );
  nextHand = syncHandLocks(nextHand, state.boss, state.turn);

  return {
    ...state,
    hand: nextHand,
    reforgeMode: false,
    reforgeSelected: [],
    reforgesLeft: state.reforgesLeft - 1,
    feedback: { kind: 'good', text: `REFORGED [${swappedText}] — FREE ACTION` },
  };
}

/** Return the current live damage preview for whatever is sitting on the Spell Anvil. */
export function evaluateCurrentAnvil(state) {
  if (state.phase !== 'battle') return null;
  const tiles = state.anvilRackIndices.map((idx) => state.hand[idx]).filter(Boolean);
  return computeSpellDamage({
    tiles,
    relics: state.relics,
    boss: state.boss,
    turn: state.turn,
    lexicon: state.lexicon,
  });
}

/** Predict which kept tile indices will be hit by end-of-turn RUST or HEX hazards. */
export function predictKeptHazardTargets(state) {
  if (state.phase !== 'battle') return new Map();
  const rules = getBossTurnRules(state.boss, state.turn);
  if (!rules.endHazardKind || rules.endHazardCount <= 0) return new Map();

  const usedSet = new Set(state.anvilRackIndices);
  const candidates = [];
  for (let i = 0; i < state.hand.length; i++) {
    const t = state.hand[i];
    if (!t || usedSet.has(i)) continue;
    if (rules.endHazardKind === 'RUST' && t.rusted) continue;
    if (rules.endHazardKind === 'HEX' && t.hexed) continue;
    const pts = t.rusted ? 1 : t.basePoints;
    candidates.push({ index: i, pts });
  }

  candidates.sort((a, b) => b.pts - a.pts || a.index - b.index);
  const map = new Map();
  for (const picked of candidates.slice(0, rules.endHazardCount)) {
    map.set(picked.index, rules.endHazardKind);
  }
  return map;
}

function applyEndOfTurnHazards(hand, boss, turn) {
  const rules = getBossTurnRules(boss, turn);
  if (!rules.endHazardKind || rules.endHazardCount <= 0) return { hand, hitLetters: [] };

  const candidates = [];
  for (let i = 0; i < hand.length; i++) {
    const t = hand[i];
    if (!t) continue;
    if (rules.endHazardKind === 'RUST' && t.rusted) continue;
    if (rules.endHazardKind === 'HEX' && t.hexed) continue;
    const pts = t.rusted ? 1 : t.basePoints;
    candidates.push({ index: i, pts });
  }
  candidates.sort((a, b) => b.pts - a.pts || a.index - b.index);

  const nextHand = [...hand];
  const hitLetters = [];
  for (const target of candidates.slice(0, rules.endHazardCount)) {
    const orig = nextHand[target.index];
    nextHand[target.index] =
      rules.endHazardKind === 'RUST'
        ? { ...orig, rusted: true }
        : { ...orig, hexed: true };
    hitLetters.push(orig.letter);
  }
  return { hand: nextHand, hitLetters };
}

function computeRunGrade(totalTurnsUsed) {
  if (totalTurnsUsed <= 11) return 'S';
  if (totalTurnsUsed <= 13) return 'A';
  if (totalTurnsUsed <= 15) return 'B';
  return 'C';
}

/** Cast the forged word on the Spell Anvil, apply damage, check defeat/victory, and advance turn. */
export function castForgedWord(state) {
  if (state.phase !== 'battle') return state;
  const evalResult = evaluateCurrentAnvil(state);
  if (!evalResult || !evalResult.valid) {
    return {
      ...state,
      confirmZeroCast: false,
      feedback: {
        kind: evalResult?.reasonCode === 'LOCKED_TILE' ? 'frost' : 'error',
        text: evalResult?.reasonText ?? 'INVALID SPELL',
      },
    };
  }

  // Warn once before casting a 0-DMG word (prevents accidental misclicks while still allowing tactical tile burn).
  if (evalResult.finalDamage === 0 && !state.confirmZeroCast) {
    return {
      ...state,
      confirmZeroCast: true,
      feedback: {
        kind: 'warn',
        text: '0 DMG CAST — PRESS ENTER AGAIN TO BURN TILES & ADVANCE TURN',
      },
    };
  }

  const word = evalResult.analysis.word;
  const dmg = evalResult.finalDamage;
  const hpBefore = state.boss.hp;
  const hpAfter = Math.max(0, hpBefore - dmg);
  const nextBoss = { ...state.boss, hp: hpAfter, turnsUsed: state.boss.turnsUsed + 1 };

  const receipt = {
    turn: state.turn,
    word,
    length: evalResult.analysis.length,
    damage: dmg,
    hpBefore,
    hpAfter,
    pierced: evalResult.pierced,
    hexSuppressed: evalResult.hexSuppressed,
    shieldBlocked: Math.min(evalResult.effectiveShield, evalResult.afterBoss),
    mult: evalResult.effectiveMult,
  };

  const nextLog = [receipt, ...state.forgeLog].slice(0, 3);
  const nextStats = {
    ...state.stats,
    totalWordsCast: state.stats.totalWordsCast + 1,
    totalTurnsUsed: state.stats.totalTurnsUsed + 1,
    totalDamage: state.stats.totalDamage + dmg,
    bestMultiplier: Math.max(state.stats.bestMultiplier, evalResult.effectiveMult),
    bestWord: dmg >= state.stats.bestDamage ? word : state.stats.bestWord,
    bestDamage: Math.max(state.stats.bestDamage, dmg),
    relicDamageBonus: { ...state.stats.relicDamageBonus },
    relicTriggers: { ...state.stats.relicTriggers },
  };

  for (const add of evalResult.additives) {
    nextStats.relicTriggers[add.id] = (nextStats.relicTriggers[add.id] ?? 0) + 1;
    nextStats.relicDamageBonus[add.id] = (nextStats.relicDamageBonus[add.id] ?? 0) + add.amount * evalResult.effectiveMult;
  }
  for (const mult of evalResult.multipliers) {
    nextStats.relicTriggers[mult.id] = (nextStats.relicTriggers[mult.id] ?? 0) + 1;
    const extraFromMult = evalResult.subtotal * (mult.factor - 1);
    nextStats.relicDamageBonus[mult.id] = (nextStats.relicDamageBonus[mult.id] ?? 0) + extraFromMult;
  }

  // Boss defeated!
  if (hpAfter <= 0) {
    const bossRecord = {
      act: nextBoss.act,
      roman: nextBoss.roman,
      name: nextBoss.name,
      turnsUsed: nextBoss.turnsUsed,
      maxTurns: nextBoss.turns,
      killingWord: word,
      killingDamage: dmg,
      status: 'DEFEATED',
    };
    const nextRecords = [...state.bossRecords, bossRecord];

    if (state.actIndex >= BOSS_GAUNTLET.length - 1) {
      return {
        ...state,
        phase: 'summary',
        outcome: 'victory',
        boss: nextBoss,
        forgeLog: nextLog,
        bossRecords: nextRecords,
        stats: { ...nextStats, grade: computeRunGrade(nextStats.totalTurnsUsed) },
        anvilRackIndices: [],
        confirmZeroCast: false,
        feedback: null,
      };
    }

    const nextBossPreview = BOSS_GAUNTLET[state.actIndex + 1];
    const draftOffers = buildDraftChoices({ ...state, relics: state.relics, actIndex: state.actIndex + 1 });
    return {
      ...state,
      phase: 'draft',
      boss: nextBoss,
      forgeLog: nextLog,
      bossRecords: nextRecords,
      stats: nextStats,
      draftOffers,
      draftTitle: `✓ ${nextBoss.name} DEFEATED · CHOOSE 1 RELIC`,
      draftSubtitle: `NEXT WARDEN: ${nextBossPreview.name} (${nextBossPreview.summaryShort})`,
      anvilRackIndices: [],
      confirmZeroCast: false,
      feedback: null,
    };
  }

  // Boss survived: check turn limit defeat.
  if (state.turn >= nextBoss.turns) {
    const bossRecord = {
      act: nextBoss.act,
      roman: nextBoss.roman,
      name: nextBoss.name,
      turnsUsed: nextBoss.turnsUsed,
      maxTurns: nextBoss.turns,
      killingWord: word,
      killingDamage: dmg,
      status: 'SURVIVED',
    };
    return {
      ...state,
      phase: 'summary',
      outcome: 'defeat',
      boss: nextBoss,
      forgeLog: nextLog,
      bossRecords: [...state.bossRecords, bossRecord],
      stats: { ...nextStats, grade: 'F' },
      anvilRackIndices: [],
      confirmZeroCast: false,
      feedback: null,
    };
  }

  // Remove used tiles -> discard, apply end-of-turn hazard on kept tiles, refill for turn + 1.
  const usedSet = new Set(state.anvilRackIndices);
  const nextDiscard = [...state.discard];
  let keptHand = state.hand.map((tile, idx) => {
    if (!tile) return null;
    if (usedSet.has(idx)) {
      nextDiscard.push({ ...tile, rusted: false, hexed: false, justDrawn: false });
      return null;
    }
    return tile;
  });

  const hazardOutcome = applyEndOfTurnHazards(keptHand, nextBoss, state.turn);
  keptHand = hazardOutcome.hand;

  const nextTurn = state.turn + 1;
  const nextTurnLocks = getBossTurnRules(nextBoss, nextTurn).lockedVowels;
  let refilledHand = refillHandBalanced(keptHand, state.bag, nextDiscard, state.rng, nextTurnLocks);
  refilledHand = syncHandLocks(refilledHand, nextBoss, nextTurn);

  const hazardMsg =
    hazardOutcome.hitLetters.length > 0
      ? ` · ${evalResult.turnRules.endHazardKind}: ${hazardOutcome.hitLetters.join(',')}`
      : '';

  return {
    ...state,
    boss: nextBoss,
    turn: nextTurn,
    discard: nextDiscard,
    hand: refilledHand,
    anvilRackIndices: [],
    confirmZeroCast: false,
    forgeLog: nextLog,
    stats: nextStats,
    lastCastBanner: `"${word}" DEALT ${dmg} DMG${evalResult.pierced ? ' [PIERCE]' : ''}${hazardMsg}`,
    feedback: {
      kind: 'good',
      text: `"${word}" -> ${dmg} DMG${evalResult.pierced ? ' [⚡ PIERCE]' : ''}${hazardMsg}`,
    },
  };
}

/** Emergency fallback: discard selected/all unlocked tiles, deal 0 DMG, and advance turn. */
export function scrapTurnFallback(state) {
  if (state.phase !== 'battle') return state;
  const nextDiscard = [...state.discard];
  const indicesToDump =
    state.anvilRackIndices.length > 0
      ? new Set(state.anvilRackIndices)
      : new Set([0, 1, 2, 3].filter((i) => state.hand[i] && !state.hand[i].locked));

  let keptHand = state.hand.map((tile, idx) => {
    if (!tile) return null;
    if (indicesToDump.has(idx)) {
      nextDiscard.push({ ...tile, rusted: false, hexed: false, justDrawn: false });
      return null;
    }
    return tile;
  });

  const receipt = {
    turn: state.turn,
    word: 'SCRAP',
    length: 0,
    damage: 0,
    hpBefore: state.boss.hp,
    hpAfter: state.boss.hp,
    pierced: false,
    hexSuppressed: false,
    shieldBlocked: 0,
    mult: 1,
  };
  const nextLog = [receipt, ...state.forgeLog].slice(0, 3);
  const nextTurnsUsed = state.stats.totalTurnsUsed + 1;
  const nextBoss = { ...state.boss, turnsUsed: state.boss.turnsUsed + 1 };

  if (state.turn >= nextBoss.turns) {
    return {
      ...state,
      phase: 'summary',
      outcome: 'defeat',
      boss: nextBoss,
      forgeLog: nextLog,
      bossRecords: [
        ...state.bossRecords,
        {
          act: nextBoss.act,
          roman: nextBoss.roman,
          name: nextBoss.name,
          turnsUsed: nextBoss.turnsUsed,
          maxTurns: nextBoss.turns,
          killingWord: 'SCRAP',
          killingDamage: 0,
          status: 'SURVIVED',
        },
      ],
      stats: { ...state.stats, totalTurnsUsed: nextTurnsUsed, grade: 'F' },
      anvilRackIndices: [],
    };
  }

  const hazardOutcome = applyEndOfTurnHazards(keptHand, nextBoss, state.turn);
  keptHand = hazardOutcome.hand;
  const hazardKind = getBossTurnRules(nextBoss, state.turn).endHazardKind;
  const hazardMsg =
    hazardOutcome.hitLetters.length > 0 ? ` · ${hazardKind}: ${hazardOutcome.hitLetters.join(',')}` : '';

  const nextTurn = state.turn + 1;
  const nextTurnLocks = getBossTurnRules(nextBoss, nextTurn).lockedVowels;
  let refilledHand = refillHandBalanced(keptHand, state.bag, nextDiscard, state.rng, nextTurnLocks);
  refilledHand = syncHandLocks(refilledHand, nextBoss, nextTurn);

  return {
    ...state,
    boss: nextBoss,
    turn: nextTurn,
    discard: nextDiscard,
    hand: refilledHand,
    anvilRackIndices: [],
    confirmZeroCast: false,
    forgeLog: nextLog,
    stats: { ...state.stats, totalTurnsUsed: nextTurnsUsed },
    feedback: { kind: 'info', text: `SCRAP TURN — REDREW TILES FOR 0 DMG${hazardMsg}` },
  };
}

const playableCache = new WeakMap();

/** Check quickly whether any valid >=3 letter word can currently be forged from unlocked tiles. */
export function hasAnyPlayableWord(state) {
  if (state.phase !== 'battle') return true;
  const available = new Map();
  const letters = [];
  for (const t of state.hand) {
    if (t && !t.locked) {
      available.set(t.letter, (available.get(t.letter) ?? 0) + 1);
      letters.push(t.letter);
    }
  }

  // Render calls this every frame; memoise per lexicon by sorted unlocked letters.
  let cache = playableCache.get(state.lexicon);
  if (!cache) playableCache.set(state.lexicon, (cache = new Map()));
  const key = letters.sort().join('');
  if (cache.has(key)) return cache.get(key);

  let found = false;
  for (const word of state.lexicon.words) {
    if (word.length > letters.length) continue;
    const needed = new Map();
    let ok = true;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      const next = (needed.get(ch) ?? 0) + 1;
      if (next > (available.get(ch) ?? 0)) {
        ok = false;
        break;
      }
      needed.set(ch, next);
    }
    if (ok) {
      found = true;
      break;
    }
  }
  cache.set(key, found);
  return found;
}
