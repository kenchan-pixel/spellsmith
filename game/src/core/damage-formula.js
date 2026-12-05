import { getBossTurnRules } from '../data/bosses.js';
import { isValidWord } from '../lexicon/lexicon.js';
import { analyzeWordTiles } from './word-analysis.js';

const additiveRules = {
  prefix_anvil: (a) => [a.prefixMatch ? 18 : 6, a.prefixMatch?.affix ?? 'Starter bonus'],
  suffix_forge: (a) => [a.suffixMatch ? 6 : 0, a.suffixMatch?.affix],
  heavy_metal: (a) => [a.rareTiles.length * 5, a.rareTiles.join(',')],
  longbow_seal: (a) => [(a.length - 4) * 3, `${a.length} letters`],
  vowel_spark: (a) => [a.vowelCount >= 3 ? a.vowelCount * 2 : 0, `${a.vowelCount} vowels`],
  twin_tongs: (a) => [a.repeatedLetters.length * 4, a.repeatedLetters.join(',')],
  grammarian_glass: (a) => a.origin?.inflected ? [5, `${a.origin.root} → ${a.word}`] : [],
  ember_tongs: (a) => [a.temperedCount * 2, `${a.temperedCount} Tempered`],
  quench_oil: (a, c) => [Math.min(18, c.unspentCount * 3), `${c.unspentCount} kept`],
  twin_runes: (a) => [a.hasAdjacentDouble ? 6 : 0, 'Adjacent double'],
  alphabet_sigil: (a) => [a.seqPairs * 3, `${a.seqPairs} ascending pairs`],
  runesmith_scroll: (a, c) => [c.pierced || (c.shield === 0 && a.length >= 5) ? 5 : 0, c.pierced ? 'Pierced' : 'Unshielded'],
  feather_quill: (a) => [a.counts.size, `${a.counts.size} distinct`],
  gilded_die: (a) => [a.tier2Count * 2, `${a.tier2Count} iron tiles`],
  alchemist_gem: (a) => [a.length >= 5 && a.rareTiles.length ? 8 : 0, a.rareTiles.join(',')],
  miser_purse: (a, c) => [Math.min(12, Math.floor(c.embers / 10)), `${c.embers} Embers`],
  ward_key: (a, c) => [c.wardKeyPrimed ? 4 : 0, 'First Reforge'],
};

const multiplierRules = {
  echo_rune: (a) => a.hasRepeats ? 2 : 1,
  pure_forge: (a) => a.isIsogram ? 2 : 1,
  starmetal_core: (a) => a.rareTiles.length ? 2 : 1,
  magnum_seal: (a) => a.length >= 7 ? 2 : 1,
  bookend_crest: (a) => a.bookendMatch ? 2 : 1,
  final_strike: (a, c) => c.turn >= c.boss.turns - 1 ? 2 : 1,
  patient_crucible: (a) => a.temperedCount >= 3 ? 2 : 1,
  cadence_bell: (a, c) => a.word[0] === c.boss.usedWords?.at(-1)?.[0] ? 2 : 1,
  mirror_die: (a) => a.isPalindrome ? 3 : 1,
  colossus_hammer: (a) => a.length >= 8 ? 3 : 1,
  obsidian_skull: (a) => a.length >= 4 && a.vowelCount <= 1 ? 2 : 1,
};

export function tilePoints(tile) {
  return tile.rusted ? 1 : tile.basePoints + (tile.bonusPoints ?? 0);
}

export function computeSpellDamage({ tiles, relics, boss, turn, lexicon, embers = 0, unspentCount = 9 - tiles.length, wardKeyPrimed = false }) {
  const analysis = analyzeWordTiles(tiles, lexicon);
  const { word, length } = analysis;
  const seer = relics.some(({ id }) => id === 'seer_eye');
  const turnRules = getBossTurnRules(boss, turn, Number(seer));
  const { shield, lockedLetters, finale, multCap } = turnRules;
  const warnings = [];
  const warn = (kind, text) => warnings.push({ kind, text });
  const hexSuppressed = analysis.hasHex && !seer;
  const invalid = (reasonCode, reasonText) => ({
    valid: false, reasonCode, reasonText, analysis, turnRules, warnings, bossModifiers: warnings,
    base: 0, additives: [], multipliers: [], suppressedMultipliers: [], hexSuppressed,
    rawMult: 1, effectiveMult: 1, subtotal: 0, raw: 0, afterBoss: 0, bossRuleNote: null,
    shield, effectiveShield: shield, pierced: false, shieldCountered: false,
    finalDamage: 0, projectedHp: boss.hp, isLethal: false, overkill: 0,
  });
  if (!length) return invalid('EMPTY', 'CLICK TILES OR TYPE A-Z TO FORGE A SPELL');
  const locked = tiles.find((tile) => tile.locked || lockedLetters.includes(tile.letter));
  if (locked) return invalid('LOCKED_TILE', `LOCKED LETTER "${locked.letter}" CANNOT BE USED THIS TURN`);
  if (length < 3) return invalid('TOO_SHORT', `FORGE AT LEAST 3 LETTERS TO CAST (${length}/3)`);
  if (!isValidWord(lexicon, word)) return invalid('NOT_IN_LEXICON', `"${word}" — NOT IN DICTIONARY`);
  if (boss.noRepeatWords && boss.usedWords?.includes(word)) {
    warn('EPILOGUE', `EPILOGUE: ${word} WAS ALREADY CAST`);
    return invalid('REPEATED_WORD', warnings[0].text);
  }

  const { pierceMinLen } = turnRules;
  const pierced = shield > 0 && pierceMinLen > 0 && length >= pierceMinLen;
  const context = { turn, boss, pierced, shield, embers, unspentCount, wardKeyPrimed };
  const base = tiles.reduce((sum, tile) => sum + tilePoints(tile) + Number(finale), 0);
  const additives = [];
  const multipliers = [];
  let subtotal = base;
  for (const { id, name, ruleShort } of relics) {
    const [amount, detail] = additiveRules[id]?.(analysis, context) ?? [];
    if (amount > 0) {
      additives.push({ id, name, amount, detail });
      subtotal += amount;
    }
    const factor = multiplierRules[id]?.(analysis, context) ?? 1;
    if (factor > 1) {
      multipliers.push({ id, name, factor, detail: ruleShort });
    }
  }
  let rawMult = 1;
  let effectiveMult = 1;
  multipliers.sort((a, b) => a.id.localeCompare(b.id));
  for (const multiplier of multipliers) {
    rawMult *= multiplier.factor;
    const next = hexSuppressed ? 1 : Math.min(effectiveMult * multiplier.factor, multCap);
    multiplier.applied = next > effectiveMult;
    multiplier.appliedFactor = next / effectiveMult;
    effectiveMult = next;
  }
  const suppressedMultipliers = hexSuppressed ? multipliers : [];
  if (hexSuppressed) warn('HEX', 'HEX: MULTIPLIER RELICS SUPPRESSED');
  if (!hexSuppressed && rawMult > multCap) warn('DAMPEN', `DAMPEN: ×${rawMult} → ×${multCap}`);
  if (finale) warn('FINALE', 'FINALE: +1 PT PER TILE · 0 SHIELD');

  const raw = subtotal * effectiveMult;
  let afterBoss = raw;
  let bossRuleNote = null;
  if (length < turnRules.minDamageLength) {
    const kind = turnRules.minDamageLength === 5 ? 'SILENCE' : 'VOID';
    afterBoss = 0;
    bossRuleNote = `${kind}: <${turnRules.minDamageLength} LETTERS DEAL 0 DMG`;
    warn(kind, bossRuleNote);
  } else {
    const half = boss.mirrorLengthHalf && length === boss.lastWordLength ? 'MIRROR'
      : !finale && length <= boss.shortHalfMaxLen ? 'EPILOGUE'
      : turnRules.threeLetterHalf && length === 3 ? 'BLUNT' : null;
    if (half) {
      afterBoss = Math.floor(raw / 2);
      bossRuleNote = `${half}: ${length} LETTERS · ½ DMG (${raw} → ${afterBoss})`;
      warn(half, bossRuleNote);
    }
  }
  const effectiveShield = pierced ? 0 : shield;
  const finalDamage = Math.max(0, afterBoss - effectiveShield);
  return {
    valid: true, reasonCode: 'VALID', reasonText: 'VALID SPELL', analysis,
    turnRules, warnings, bossModifiers: warnings, base, additives, multipliers,
    suppressedMultipliers, hexSuppressed, rawMult, effectiveMult, subtotal, raw, afterBoss, bossRuleNote,
    shield, effectiveShield, pierced, shieldCountered: pierced && afterBoss > 0,
    finalDamage, projectedHp: Math.max(0, boss.hp - finalDamage),
    isLethal: finalDamage >= boss.hp, overkill: Math.max(0, finalDamage - boss.hp),
  };
}
