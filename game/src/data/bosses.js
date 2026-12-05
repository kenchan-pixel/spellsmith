export function intent(label, detail, rules = {}) {
  return { label, detail, trackLabel: label, nextLabel: detail, ...rules };
}

const open = intent('OPEN', 'No extra hazard.');
const rust = intent('RUST', 'Highest kept tile drops to 1 pt.', { end: 'rust_1' });
const hex = intent('HEX 1', 'HEX the highest kept tile.', { end: 'hex_1' });
const hexTwo = intent('HEX 2', 'HEX the two highest kept tiles.', { end: 'hex_2' });
const lockAE = intent('LOCK AE', 'A and E are unavailable this turn.', { lock: 'AE' });
const lockIOU = intent('LOCK IOU', 'I, O and U are unavailable this turn.', { lock: 'IOU' });
const lockRST = intent('LOCK RST', 'R, S and T are unavailable this turn.', { lock: 'RST' });
const dampen = intent('DAMPEN ×2', 'Caps the spell multiplier at ×2.', { multCap: 2 });
const pierceSix = intent('PIERCE', '', { pierceMinLen: 6, showPierce: true });
const climax = intent('CLIMAX', 'Last chance to forge a lethal spell.');
const silence = intent('SILENCE', 'Words under 5 letters deal 0 damage.', { minLen: 5 });

export function schedule(...slots) {
  return Object.fromEntries(slots.map((slot, i) => [i + 1, slot]));
}

export const BOSS_GAUNTLET = [
  {
    id: 'iron_gate', roman: 'I', name: 'THE IRON GATE', subtitle: 'ACT I · WARDEN OF RUST',
    emblem: 'gate', maxHp: 50, turns: 5, baseShield: 0, basePierceMinLen: 0,
    passiveCode: 'BLUNT', passiveTitle: 'BLUNT PASSIVE', passiveText: '3-letter words deal half damage.',
    schedule: schedule(rust, open, rust, intent('BRACE!', '', { braceNext: true }),
      intent('SHIELD', '', { shield: 6, pierceMinLen: 5, showShield: true })),
  },
  {
    id: 'censor', roman: 'II', name: 'THE CENSOR', subtitle: 'ACT II · WARDEN OF SILENCE',
    emblem: 'censor', maxHp: 76, turns: 5, baseShield: 10, basePierceMinLen: 5,
    passiveCode: 'SHIELD', passiveTitle: 'SHIELD', passiveText: 'Long spells pierce Shield.',
    schedule: schedule(intent('SHIELD', '', { showShield: true }), lockAE, open, lockIOU, pierceSix),
  },
  {
    id: 'lexicon_wraith', roman: 'III', name: 'THE LEXICON WRAITH', subtitle: 'ACT III · BANE OF HUBRIS',
    emblem: 'wraith', maxHp: 138, turns: 6, baseShield: 0, basePierceMinLen: 0,
    passiveCode: 'VOID', passiveTitle: 'VOID PASSIVE', passiveText: '3-letter words deal 0 damage.',
    schedule: schedule(hex, hex, hexTwo, { ...silence, end: 'hex_1' }, hex, climax),
  },
  {
    id: 'mirror_scribe', roman: 'IV', name: 'THE MIRROR SCRIBE', subtitle: 'ACT IV · WARDEN OF REFLECTION',
    emblem: 'wraith', maxHp: 225, turns: 6, baseShield: 8, basePierceMinLen: 5,
    passiveCode: 'MIRROR', passiveTitle: 'MIRROR', passiveText: 'Matching the previous word length halves damage.',
    mirrorLengthHalf: true,
    schedule: schedule(rust, lockRST, { ...dampen, end: 'hex_1' }, lockAE,
      { ...pierceSix, shield: 12, end: 'hex_1' }, climax),
  },
  {
    id: 'last_word', roman: 'V', name: 'THE LAST WORD', subtitle: 'ACT V · SOVEREIGN OF THE LEXICON',
    emblem: 'wraith', maxHp: 292, turns: 6, baseShield: 12, basePierceMinLen: 6,
    passiveCode: 'EPILOGUE', passiveTitle: 'EPILOGUE', passiveText: 'Each word once. Words of 3–4 letters deal half damage.',
    noRepeatWords: true, shortHalfMaxLen: 4,
    schedule: schedule(rust, { ...lockIOU, end: 'hex_1' }, { ...dampen, end: 'hex_1' },
      intent('LOCK DLN', 'D, L and N are unavailable this turn.', { lock: 'DLN', end: 'rust_1' }),
      { ...silence, end: 'hex_2' },
      intent('FINALE!', 'Shield falls. Each letter gains 1 point.', { shield: 0, finale: true })),
  },
].map((boss, index) => ({
  ...boss, act: index + 1, isElite: false, spriteId: boss.id, paletteVariant: 'default',
  summaryShort: `${boss.maxHp} HP · ${boss.turns} turns · ${boss.passiveText}`,
}));

function defenses(boss, slot, pierceReduction) {
  const rawShield = slot.shield ?? boss.baseShield;
  const shield = rawShield > 0 ? rawShield + (boss.shieldBonus ?? 0) : 0;
  const pierce = slot.pierceMinLen ?? boss.basePierceMinLen ?? 0;
  const pierceMinLen = pierce && pierceReduction ? Math.max(4, pierce - pierceReduction) : pierce;
  return { shield, pierceMinLen };
}

export function getBossIntent(boss, turn, pierceReduction = 0) {
  const slot = boss.schedule?.[turn] ?? open;
  const { shield, pierceMinLen } = defenses(boss, slot, pierceReduction);
  const nextSlot = boss.schedule?.[turn + 1] ?? open;
  const label = slot.showPierce ? `${pierceMinLen}+ PRC`
    : slot.showShield ? `${shield} SHD` : slot.label;
  const detail = [
    slot.detail,
    slot.braceNext ? `Next turn raises ${defenses(boss, nextSlot, pierceReduction).shield} Shield.` : '',
    shield > 0 ? `${shield} Shield · ${pierceMinLen}+ Pierce.` : '',
  ].filter(Boolean).join(' ');
  return { ...slot, label, detail, trackLabel: label, nextLabel: detail, shield, pierceMinLen };
}

export function getBossPassive(boss) {
  const label = boss.passiveCode;
  if (!label) return null;
  if (label === 'MIRROR') {
    const last = boss.lastWordLength ?? 'none';
    return { label, text: `Matching the previous cast's length halves damage (last: ${last}).` };
  }
  if (label === 'EPILOGUE') {
    const used = boss.usedWords?.length ?? 0;
    return { label, text: `No repeated words (${used} used). Words of 3–${boss.shortHalfMaxLen} letters deal half damage until Finale.` };
  }
  return { label, text: boss.passiveText };
}

export function getBossTurnRules(boss, turn, pierceReduction = 0) {
  const slot = getBossIntent(boss, turn, pierceReduction);
  const next = turn < boss.turns ? getBossIntent(boss, turn + 1, pierceReduction) : null;
  const { label, detail, shield, pierceMinLen } = slot;
  const lockedLetters = [...(slot.lock ?? '')];
  const nextLockedLetters = [...(next?.lock ?? '')];
  const [kind, count] = slot.end?.split('_') ?? [];
  const endHazardKind = kind?.toUpperCase() ?? null;
  const endHazardCount = Number(count ?? 0);
  const activeRuleBadge = label === 'OPEN' ? boss.passiveTitle : label;
  const activeRuleDetail = label === 'OPEN' && shield === 0 ? boss.passiveText : detail;
  return {
    label, detail, shield, pierceMinLen, lockedLetters, nextLockedLetters,
    lockedVowels: lockedLetters, nextLockedVowels: nextLockedLetters, // v1 render aliases
    minDamageLength: slot.minLen ?? (boss.passiveCode === 'VOID' ? 4 : 3),
    threeLetterHalf: boss.passiveCode === 'BLUNT', finale: Boolean(slot.finale),
    multCap: slot.multCap ?? Infinity, endHazardKind, endHazardCount, activeRuleBadge, activeRuleDetail,
    nextTurnTitle: next ? `NEXT TURN: ${next.label}` : 'FINAL TURN',
    nextTurnBody: [
      next && endHazardCount ? `Turn end: ${endHazardKind} ${endHazardCount} highest kept tile(s).` : '',
      next?.detail ?? 'Defeat the enemy this turn.',
    ].filter(Boolean).join(' '),
    nextTurnSeverity: next?.lock ? 'frost' : !next || kind === 'hex' || next.minLen ? 'danger' : kind || next.multCap ? 'warn' : 'calm',
  };
}
