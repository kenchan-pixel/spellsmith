/**
 * Three-act Boss gauntlet definitions, deterministic turn schedules, and intent text helpers.
 */

export const BOSS_GAUNTLET = [
  {
    id: 'iron_gate',
    act: 1,
    roman: 'I',
    name: 'THE IRON GATE',
    subtitle: 'ACT I · WARDEN OF RUST',
    emblem: 'gate',
    maxHp: 38,
    turns: 5,
    baseShield: 0,
    basePierceMinLen: 0,
    passiveCode: 'BLUNT',
    passiveTitle: 'BLUNT PASSIVE',
    passiveText: '3-letter words deal half DMG (floor)',
    summaryShort: '38 HP · 5 Turns · Half DMG on 3-letter words · Rusts best kept tile',
    schedule: {
      1: { start: null, end: 'rust_1', trackLabel: 'RUST', nextLabel: 'T1 END: RUST BEST KEPT TILE (-> 1 PT)' },
      2: { start: null, end: null, trackLabel: 'OPEN', nextLabel: 'OPEN TURN · NO HAZARD' },
      3: { start: null, end: 'rust_1', trackLabel: 'RUST', nextLabel: 'T3 END: RUST BEST KEPT TILE (-> 1 PT)' },
      4: { start: null, end: null, trackLabel: 'BRACE!', nextLabel: 'T5 PREP: 6 SHIELD + 5+ PIERCE NEXT' },
      5: { start: 'brace_6', end: null, trackLabel: '6 SHD', nextLabel: 'FINAL TURN OF ACT I' },
    },
  },
  {
    id: 'censor',
    act: 2,
    roman: 'II',
    name: 'THE CENSOR',
    subtitle: 'ACT II · WARDEN OF SILENCE',
    emblem: 'censor',
    maxHp: 55,
    turns: 5,
    baseShield: 10,
    basePierceMinLen: 5,
    passiveCode: 'SHIELD',
    passiveTitle: '10 SHIELD · 5+ PIERCE',
    passiveText: 'Blocks 10 DMG per cast · 5+ letters PIERCE',
    summaryShort: '55 HP · 10 Shield (5+ PIERCE) · Locks vowel groups',
    schedule: {
      1: { start: null, end: null, trackLabel: '10 SHD', nextLabel: 'OPEN TURN · 10 SHIELD ACTIVE' },
      2: { start: 'lock_ae', end: null, trackLabel: 'LOCK AE', nextLabel: 'LOCK VOWELS A, E THIS TURN' },
      3: { start: null, end: null, trackLabel: '10 SHD', nextLabel: 'LOCK VOWELS I, O, U NEXT TURN' },
      4: { start: 'lock_iou', end: null, trackLabel: 'LOCK IOU', nextLabel: 'LOCK VOWELS I, O, U · 6+ PIERCE NEXT' },
      5: { start: 'scrutiny_6', end: null, trackLabel: '6+ PRC', nextLabel: 'FINAL TURN · 6+ LETTERS TO PIERCE' },
    },
  },
  {
    id: 'lexicon_wraith',
    act: 3,
    roman: 'III',
    name: 'THE LEXICON WRAITH',
    subtitle: 'ACT III · BANE OF HUBRIS',
    emblem: 'wraith',
    maxHp: 80,
    turns: 6,
    baseShield: 0,
    basePierceMinLen: 0,
    passiveCode: 'VOID',
    passiveTitle: 'VOID PASSIVE',
    passiveText: '3-letter words deal 0 DMG · Hexes kept tiles',
    summaryShort: '80 HP · 3-letter 0 DMG · Hexes best kept tile (disables xMULT)',
    schedule: {
      1: { start: null, end: 'hex_1', trackLabel: 'HEX 1', nextLabel: 'T1 END: HEX BEST KEPT TILE' },
      2: { start: null, end: 'hex_1', trackLabel: 'HEX 1', nextLabel: 'T2 END: HEX BEST KEPT TILE' },
      3: { start: null, end: 'hex_2', trackLabel: 'HEX 2', nextLabel: 'T3 END: HEX 2 BEST KEPT TILES' },
      4: { start: 'silence_5', end: 'hex_1', trackLabel: '<5 ZERO', nextLabel: 'T4: <5 LETTERS DEAL 0 DMG' },
      5: { start: null, end: 'hex_1', trackLabel: 'HEX 1', nextLabel: 'T5 END: HEX BEST KEPT TILE' },
      6: { start: null, end: null, trackLabel: 'CLIMAX', nextLabel: 'FINAL TURN · UNLEASH LETHAL SPELL' },
    },
  },
];

/** Resolve active turn rules, locks, end-of-turn hazards, and next-turn telegraph for a boss turn. */
export function getBossTurnRules(boss, turn) {
  const slot = boss.schedule[turn] ?? { start: null, end: null, trackLabel: '-', nextLabel: '-' };
  const nextSlot = turn < boss.turns ? boss.schedule[turn + 1] : null;

  let shield = boss.baseShield;
  let pierceMinLen = boss.basePierceMinLen;
  let lockedVowels = [];
  let minDamageLength = boss.id === 'lexicon_wraith' ? 4 : 3;
  let threeLetterHalf = boss.id === 'iron_gate';
  let activeRuleBadge = boss.passiveTitle;
  let activeRuleDetail = boss.passiveText;

  if (slot.start === 'brace_6') {
    shield = 6;
    pierceMinLen = 5;
    activeRuleBadge = 'BRACE: 6 SHIELD';
    activeRuleDetail = '6 Shield active · 5+ letters PIERCE';
  } else if (slot.start === 'lock_ae') {
    lockedVowels = ['A', 'E'];
    activeRuleBadge = 'LOCKED: A, E';
    activeRuleDetail = 'A & E locked this turn · 10 Shield (5+ PIERCE)';
  } else if (slot.start === 'lock_iou') {
    lockedVowels = ['I', 'O', 'U'];
    activeRuleBadge = 'LOCKED: I, O, U';
    activeRuleDetail = 'I, O, U locked this turn · 10 Shield (5+ PIERCE)';
  } else if (slot.start === 'scrutiny_6') {
    pierceMinLen = 6;
    activeRuleBadge = 'SCRUTINY: 6+ PIERCE';
    activeRuleDetail = '10 Shield active · Need 6+ letters to PIERCE';
  } else if (slot.start === 'silence_5') {
    minDamageLength = 5;
    activeRuleBadge = 'SILENCE: <5 = 0 DMG';
    activeRuleDetail = 'Words under 5 letters deal 0 DMG this turn';
  }

  // Build explicit end-of-turn + next-turn telegraph for the player warning card.
  const endHazardCount = slot.end === 'hex_2' ? 2 : slot.end === 'hex_1' || slot.end === 'rust_1' ? 1 : 0;
  const endHazardKind = slot.end === 'rust_1' ? 'RUST' : slot.end?.startsWith('hex') ? 'HEX' : null;

  let nextTurnTitle = 'NO NEW HAZARD';
  let nextTurnBody = 'Keep your strongest letters for next turn.';
  let nextTurnSeverity = 'calm';

  if (endHazardKind === 'RUST') {
    nextTurnTitle = 'TURN END: RUST 1 KEPT TILE';
    nextTurnBody = 'Highest kept tile drops to 1 pt. Spend high tiles!';
    nextTurnSeverity = 'warn';
  } else if (endHazardKind === 'HEX') {
    nextTurnTitle = `TURN END: HEX ${endHazardCount} KEPT TILE${endHazardCount > 1 ? 'S' : ''}`;
    nextTurnBody = 'Hexed tiles disable xMULT if cast. Purge or spend!';
    nextTurnSeverity = 'danger';
  }

  if (nextSlot) {
    if (nextSlot.start === 'lock_ae') {
      nextTurnTitle = 'NEXT TURN: LOCK A, E';
      nextTurnBody = 'A & E unusable next turn. Hold I, O, U or consonants!';
      nextTurnSeverity = 'frost';
    } else if (nextSlot.start === 'lock_iou') {
      nextTurnTitle = 'NEXT TURN: LOCK I, O, U';
      nextTurnBody = 'I, O, U unusable next turn. Hold consonants or A, E!';
      nextTurnSeverity = 'frost';
    } else if (nextSlot.start === 'brace_6') {
      nextTurnTitle = 'NEXT TURN: BRACE (6 SHIELD)';
      nextTurnBody = '6 Shield rises next turn. Save 5+ letters to PIERCE!';
      nextTurnSeverity = 'warn';
    } else if (nextSlot.start === 'scrutiny_6') {
      nextTurnTitle = 'NEXT TURN: 6+ PIERCE';
      nextTurnBody = 'Shield requires 6+ letters to PIERCE next turn.';
      nextTurnSeverity = 'warn';
    } else if (nextSlot.start === 'silence_5') {
      nextTurnTitle = 'NEXT TURN: SILENCE (<5 = 0)';
      nextTurnBody = 'Words under 5 letters deal 0 DMG + 1 kept tile HEXED.';
      nextTurnSeverity = 'danger';
    }
  } else if (turn === boss.turns) {
    nextTurnTitle = 'FINAL TURN';
    nextTurnBody = 'Last chance to defeat this warden before defeat!';
    nextTurnSeverity = 'danger';
  }

  return {
    shield,
    pierceMinLen,
    lockedVowels,
    minDamageLength,
    threeLetterHalf,
    endHazardKind,
    endHazardCount,
    nextLockedVowels:
      nextSlot?.start === 'lock_ae'
        ? ['A', 'E']
        : nextSlot?.start === 'lock_iou'
          ? ['I', 'O', 'U']
          : [],
    activeRuleBadge,
    activeRuleDetail,
    nextTurnTitle,
    nextTurnBody,
    nextTurnSeverity,
  };
}
