/**
 * Pure-integer damage pipeline returning a complete live formula breakdown for UI & simulation.
 */

import { getBossTurnRules } from '../data/bosses.js';
import { isValidWord } from '../lexicon/lexicon.js';
import { analyzeWordTiles } from './word-analysis.js';

function evaluateAdditiveRelic(relicId, analysis) {
  switch (relicId) {
    case 'prefix_anvil':
      return analysis.prefixMatch
        ? { amount: 6, detail: `[${analysis.prefixMatch.affix}]` }
        : { amount: 0, detail: '' };
    case 'suffix_forge':
      return analysis.suffixMatch
        ? { amount: 6, detail: `[${analysis.suffixMatch.affix}]` }
        : { amount: 0, detail: '' };
    case 'heavy_metal':
      return analysis.rareTiles.length > 0
        ? { amount: analysis.rareTiles.length * 5, detail: analysis.rareTiles.join(',') }
        : { amount: 0, detail: '' };
    case 'longbow_seal':
      return analysis.length > 4
        ? { amount: (analysis.length - 4) * 3, detail: `${analysis.length} len` }
        : { amount: 0, detail: '' };
    case 'vowel_spark':
      return analysis.vowelCount >= 3
        ? { amount: analysis.vowelCount * 2, detail: `${analysis.vowelCount} vowels` }
        : { amount: 0, detail: '' };
    case 'twin_tongs':
      return analysis.repeatedLetters.length > 0
        ? { amount: analysis.repeatedLetters.length * 4, detail: analysis.repeatedLetters.join(',') }
        : { amount: 0, detail: '' };
    case 'grammarian_glass':
      return analysis.origin?.inflected
        ? { amount: 5, detail: `${analysis.origin.root}->${analysis.word}` }
        : { amount: 0, detail: '' };
    default:
      return { amount: 0, detail: '' };
  }
}

function evaluateMultiplierRelic(relicId, analysis, boss, turn) {
  switch (relicId) {
    case 'echo_rune':
      return analysis.hasRepeats
        ? { factor: 2, detail: `${analysis.repeatedLetters.join(',')} repeat` }
        : { factor: 1, detail: '' };
    case 'pure_forge':
      return analysis.isIsogram
        ? { factor: 2, detail: `${analysis.length} unique` }
        : { factor: 1, detail: '' };
    case 'starmetal_core':
      return analysis.rareTiles.length > 0
        ? { factor: 2, detail: analysis.rareTiles.join(',') }
        : { factor: 1, detail: '' };
    case 'magnum_seal':
      return analysis.length >= 7
        ? { factor: 2, detail: `${analysis.length} len` }
        : { factor: 1, detail: '' };
    case 'bookend_crest':
      return analysis.bookendMatch
        ? { factor: 2, detail: `${analysis.word[0]}...${analysis.word[0]}` }
        : { factor: 1, detail: '' };
    case 'final_strike':
      return turn >= boss.turns - 1
        ? { factor: 2, detail: `T${turn}/${boss.turns}` }
        : { factor: 1, detail: '' };
    default:
      return { factor: 1, detail: '' };
  }
}

/**
 * Compute full spell validation and damage breakdown for a given Anvil tile sequence.
 */
export function computeSpellDamage({ tiles, relics, boss, turn, lexicon }) {
  const analysis = analyzeWordTiles(tiles, lexicon);
  const turnRules = getBossTurnRules(boss, turn);
  const lockedSet = new Set(turnRules.lockedVowels);
  const word = analysis.word;

  if (tiles.length === 0) {
    return {
      valid: false,
      reasonCode: 'EMPTY',
      reasonText: 'CLICK TILES OR TYPE A-Z TO FORGE A SPELL',
      analysis,
      turnRules,
      base: 0,
      additives: [],
      multipliers: [],
      suppressedMultipliers: [],
      hexSuppressed: false,
      effectiveMult: 1,
      subtotal: 0,
      raw: 0,
      bossRuleNote: null,
      shield: turnRules.shield,
      effectiveShield: turnRules.shield,
      pierced: false,
      finalDamage: 0,
      projectedHp: boss.hp,
      isLethal: false,
      overkill: 0,
    };
  }

  const lockedUsed = tiles.find((t) => lockedSet.has(t.letter));
  if (lockedUsed) {
    return {
      valid: false,
      reasonCode: 'LOCKED_TILE',
      reasonText: `LOCKED LETTER "${lockedUsed.letter}" CANNOT BE USED THIS TURN`,
      analysis,
      turnRules,
      base: 0,
      additives: [],
      multipliers: [],
      suppressedMultipliers: [],
      hexSuppressed: analysis.hasHex,
      effectiveMult: 1,
      subtotal: 0,
      raw: 0,
      bossRuleNote: null,
      shield: turnRules.shield,
      effectiveShield: turnRules.shield,
      pierced: false,
      finalDamage: 0,
      projectedHp: boss.hp,
      isLethal: false,
      overkill: 0,
    };
  }

  if (tiles.length < 3) {
    return {
      valid: false,
      reasonCode: 'TOO_SHORT',
      reasonText: `FORGE AT LEAST 3 LETTERS TO CAST (${tiles.length}/3)`,
      analysis,
      turnRules,
      base: 0,
      additives: [],
      multipliers: [],
      suppressedMultipliers: [],
      hexSuppressed: analysis.hasHex,
      effectiveMult: 1,
      subtotal: 0,
      raw: 0,
      bossRuleNote: null,
      shield: turnRules.shield,
      effectiveShield: turnRules.shield,
      pierced: false,
      finalDamage: 0,
      projectedHp: boss.hp,
      isLethal: false,
      overkill: 0,
    };
  }

  if (!isValidWord(lexicon, word)) {
    return {
      valid: false,
      reasonCode: 'NOT_IN_LEXICON',
      reasonText: `"${word}" — NOT IN DICTIONARY`,
      analysis,
      turnRules,
      base: 0,
      additives: [],
      multipliers: [],
      suppressedMultipliers: [],
      hexSuppressed: analysis.hasHex,
      effectiveMult: 1,
      subtotal: 0,
      raw: 0,
      bossRuleNote: null,
      shield: turnRules.shield,
      effectiveShield: turnRules.shield,
      pierced: false,
      finalDamage: 0,
      projectedHp: boss.hp,
      isLethal: false,
      overkill: 0,
    };
  }

  // Step 2: Base tile sum (rusted tiles are clamped to 1).
  const base = tiles.reduce((sum, tile) => sum + (tile.rusted ? 1 : tile.basePoints), 0);

  // Step 3: Additive relics in equipped slot order.
  const additives = [];
  let additiveSum = 0;
  for (const relic of relics) {
    if (relic.kind !== 'add') continue;
    const res = evaluateAdditiveRelic(relic.id, analysis);
    if (res.amount > 0) {
      additives.push({ id: relic.id, name: relic.name, amount: res.amount, detail: res.detail });
      additiveSum += res.amount;
    }
  }

  // Step 4: Subtotal.
  const subtotal = base + additiveSum;

  // Step 5: Multiplier relics (suppressed when any HEX tile is forged).
  const matchedMultipliers = [];
  for (const relic of relics) {
    if (relic.kind !== 'mult') continue;
    const res = evaluateMultiplierRelic(relic.id, analysis, boss, turn);
    if (res.factor > 1) {
      matchedMultipliers.push({ id: relic.id, name: relic.name, factor: res.factor, detail: res.detail });
    }
  }

  const hexSuppressed = analysis.hasHex;
  const multipliers = hexSuppressed ? [] : matchedMultipliers;
  const suppressedMultipliers = hexSuppressed ? matchedMultipliers : [];
  const effectiveMult = multipliers.reduce((prod, m) => prod * m.factor, 1);

  // Step 6: Raw damage.
  const raw = subtotal * effectiveMult;

  // Step 7: Boss rule passives (BLUNT / VOID / SILENCE).
  let afterBoss = raw;
  let bossRuleNote = null;
  if (analysis.length < turnRules.minDamageLength) {
    afterBoss = 0;
    bossRuleNote =
      turnRules.minDamageLength >= 5
        ? 'SILENCE: <5 LETTERS DEAL 0 DMG'
        : 'VOID: 3-LETTER SPELLS DEAL 0 DMG';
  } else if (turnRules.threeLetterHalf && analysis.length === 3) {
    afterBoss = Math.floor(raw / 2);
    bossRuleNote = `BLUNT: 3 LETTERS HALVED (${raw} -> ${afterBoss})`;
  }

  // Step 8: Shield & PIERCE check.
  const shield = turnRules.shield;
  const pierced = shield > 0 && turnRules.pierceMinLen > 0 && analysis.length >= turnRules.pierceMinLen;
  const effectiveShield = pierced ? 0 : shield;
  const finalDamage = afterBoss === 0 ? 0 : Math.max(0, afterBoss - effectiveShield);

  // Step 9: Boss HP projection.
  const isLethal = finalDamage >= boss.hp;
  const projectedHp = Math.max(0, boss.hp - finalDamage);
  const overkill = Math.max(0, finalDamage - boss.hp);

  return {
    valid: true,
    reasonCode: 'VALID',
    reasonText: 'VALID SPELL',
    analysis,
    turnRules,
    base,
    additives,
    multipliers,
    suppressedMultipliers,
    hexSuppressed,
    effectiveMult,
    subtotal,
    raw,
    afterBoss,
    bossRuleNote,
    shield,
    effectiveShield,
    pierced,
    finalDamage,
    projectedHp,
    isLethal,
    overkill,
  };
}
