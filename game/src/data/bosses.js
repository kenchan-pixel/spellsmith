export function intent(label, detail, rules = {}) {
  return { label, detail, trackLabel: label, nextLabel: detail, ...rules };
}

const open = intent('OPEN', '');
const rust = intent('RUST', '', { end: 'rust_1' });
const hex = intent('HEX 1', '', { end: 'hex_1' });
const hexTwo = intent('HEX 2', '', { end: 'hex_2' });
const lockAE = intent('LOCK AE', '', { lock: 'AE' });
const lockIOU = intent('LOCK IOU', '', { lock: 'IOU' });
const lockRST = intent('LOCK RST', '', { lock: 'RST' });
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
    emblem: 'wraith', maxHp: 284, turns: 6, baseShield: 12, basePierceMinLen: 6,
    passiveCode: 'EPILOGUE', passiveTitle: 'EPILOGUE', passiveText: 'No repeat words · <5 letters deal half until FINALE',
    noRepeatWords: true, shortHalfMaxLen: 4,
    schedule: schedule(rust, { ...lockIOU, end: 'hex_1' }, { ...dampen, end: 'hex_1' },
      intent('LOCK DLN', '', { lock: 'DLN', end: 'rust_1' }),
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
  const rawPierce = slot.pierceMinLen ?? boss.basePierceMinLen ?? 0;
  const pierce = Math.min(rawPierce, boss.pierceCap ?? Infinity);
  const pierceMinLen = pierce && pierceReduction ? Math.max(4, pierce - pierceReduction) : pierce;
  return { shield, pierceMinLen };
}

export function getBossIntent(boss, turn, pierceReduction = 0) {
  const slot = boss.schedule?.[turn] ?? open;
  const { shield, pierceMinLen } = defenses(boss, slot, pierceReduction);
  const nextSlot = boss.schedule?.[turn + 1] ?? open;
  const end = turn < boss.turns ? slot.end : undefined;
  const label = slot.showPierce ? `${pierceMinLen}+ PRC`
    : slot.showShield ? `${shield} SHD` : slot.end && !end && !slot.detail && !slot.lock ? 'OPEN' : slot.label;
  const lockDetail = slot.lock ? `lock ${[...slot.lock].join(', ')}.` : '';
  const castRules = [slot.detail,
    shield > 0 ? `${shield} Shield · ${pierceMinLen}+ Pierce.` : '',
  ].filter(Boolean).join(' ');
  const [kind, count] = end?.split('_') ?? [];
  const afterCast = kind ? `After cast: ${kind.toUpperCase()} ${count} highest kept ${count === '1' ? 'tile' : 'tiles'}.` : '';
  const detail = [lockDetail ? `Turn start: ${lockDetail}` : '', castRules ? `At cast: ${castRules}` : '', afterCast,
    slot.braceNext ? `Next turn start: raise ${defenses(boss, nextSlot, pierceReduction).shield} Shield.` : '',
  ].filter(Boolean).join(' ') || 'Open cast.';
  return { ...slot, end, label, detail, trackLabel: label, nextLabel: detail, lockDetail, castRules, afterCast, shield, pierceMinLen };
}

export function getBossPassive(boss) {
  const label = boss.passiveCode;
  if (!label) return null;
  if (label === 'MIRROR') {
    const last = boss.lastWordLength ?? 'none';
    return { label, text: `Matching the previous cast's length halves damage (last: ${last}).` };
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
      slot.afterCast,
      next?.lockDetail ? `Next turn start: ${next.lockDetail}` : '',
      next?.castRules ? `Next cast: ${next.castRules}` : '',
      next ? '' : 'Defeat the enemy this turn.',
    ].filter(Boolean).join(' ') || 'Open cast next turn.',
    nextTurnSeverity: next?.lock ? 'frost' : !next || kind === 'hex' || next.minLen ? 'danger' : kind || next.multCap ? 'warn' : 'calm',
  };
}
