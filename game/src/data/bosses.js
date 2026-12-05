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
const pierceSix = intent('6+ PRC', 'Forge 6+ letters to pierce Shield.', { pierceMinLen: 6 });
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
    schedule: schedule(rust, open, rust, intent('BRACE!', 'Next turn raises 6 Shield.'),
      intent('6 SHD', 'Forge 5+ letters to pierce Shield.', { shield: 6, pierceMinLen: 5 })),
  },
  {
    id: 'censor', roman: 'II', name: 'THE CENSOR', subtitle: 'ACT II · WARDEN OF SILENCE',
    emblem: 'censor', maxHp: 76, turns: 5, baseShield: 10, basePierceMinLen: 5,
    passiveCode: 'SHIELD', passiveTitle: '10 SHIELD · 5+ PIERCE', passiveText: 'Forge 5+ letters to pierce Shield.',
    schedule: schedule(intent('10 SHD', 'Forge 5+ letters to pierce Shield.'), lockAE, open, lockIOU, pierceSix),
  },
  {
    id: 'lexicon_wraith', roman: 'III', name: 'THE LEXICON WRAITH', subtitle: 'ACT III · BANE OF HUBRIS',
    emblem: 'wraith', maxHp: 110, turns: 6, baseShield: 0, basePierceMinLen: 0,
    passiveCode: 'VOID', passiveTitle: 'VOID PASSIVE', passiveText: '3-letter words deal 0 damage.',
    schedule: schedule(hex, hex, hexTwo, { ...silence, end: 'hex_1' }, hex, climax),
  },
  {
    id: 'mirror_scribe', roman: 'IV', name: 'THE MIRROR SCRIBE', subtitle: 'ACT IV · WARDEN OF REFLECTION',
    emblem: 'wraith', maxHp: 155, turns: 6, baseShield: 8, basePierceMinLen: 5,
    passiveCode: 'MIRROR', passiveTitle: 'MIRROR', passiveText: 'Matching the previous word length halves damage.',
    mirrorLengthHalf: true,
    schedule: schedule(rust, lockRST, { ...dampen, end: 'hex_1' }, lockAE,
      { ...pierceSix, shield: 12, end: 'hex_1' }, climax),
  },
  {
    id: 'last_word', roman: 'V', name: 'THE LAST WORD', subtitle: 'ACT V · SOVEREIGN OF THE LEXICON',
    emblem: 'wraith', maxHp: 338, turns: 6, baseShield: 12, basePierceMinLen: 6,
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

export function getBossTurnRules(boss, turn) {
  const slot = boss.schedule[turn] ?? open;
  const next = turn < boss.turns ? boss.schedule[turn + 1] : null;
  const rawShield = slot.shield ?? boss.baseShield;
  const shield = rawShield > 0 ? rawShield + (boss.shieldBonus ?? 0) : 0;
  const pierceMinLen = slot.pierceMinLen ?? boss.basePierceMinLen;
  const lockedLetters = [...(slot.lock ?? '')];
  const nextLockedLetters = [...(next?.lock ?? '')];
  const [kind, count] = slot.end?.split('_') ?? [];
  const endHazardKind = kind?.toUpperCase() ?? null;
  const endHazardCount = Number(count ?? 0);
  const detail = shield > 0 ? `${slot.detail} ${shield} Shield · ${pierceMinLen}+ Pierce.` : slot.detail;
  const activeRuleBadge = slot === open ? boss.passiveTitle : slot.label;
  const activeRuleDetail = slot === open ? boss.passiveText : detail;
  return {
    label: slot.label, detail, shield, pierceMinLen, lockedLetters, nextLockedLetters,
    lockedVowels: lockedLetters, nextLockedVowels: nextLockedLetters, // v1 render aliases
    minDamageLength: slot.minLen ?? (boss.passiveCode === 'VOID' ? 4 : 3),
    threeLetterHalf: boss.passiveCode === 'BLUNT', finale: Boolean(slot.finale),
    multCap: slot.multCap ?? Infinity, endHazardKind, endHazardCount, activeRuleBadge, activeRuleDetail,
    nextTurnTitle: next ? `NEXT TURN: ${next.label}` : 'FINAL TURN',
    nextTurnBody: [
      endHazardCount ? `Turn end: ${endHazardKind} ${endHazardCount} highest kept tile(s).` : '',
      next?.detail ?? 'Defeat the enemy this turn.',
    ].filter(Boolean).join(' '),
    nextTurnSeverity: next?.lock ? 'frost' : !next || kind === 'hex' || next.minLen ? 'danger' : kind || next.multCap ? 'warn' : 'calm',
  };
}
