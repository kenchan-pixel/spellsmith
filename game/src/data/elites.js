import { intent, schedule } from './bosses.js';

export const ELITES = [
  {
    id: 'rust_hound', name: 'OXIDE HOUND', paletteVariant: 'rust', hpByCrossroads: [46, 62],
    baseShield: 0, basePierceMinLen: 0, passiveCode: 'BLUNT', passiveTitle: 'BLUNT',
    passiveText: '3-letter words deal half damage.',
    schedule: schedule(intent('RUST 2', '', { end: 'rust_2' }),
      intent('OPEN', ''),
      intent('BRACE', '', { shield: 8, pierceMinLen: 5, end: 'rust_1', showShield: true }),
      intent('CLIMAX', 'Last chance to defeat the Hound.')),
  },
  {
    id: 'seal_warden', name: 'WAX INQUISITOR', paletteVariant: 'frost', hpByCrossroads: [null, 72, 92],
    baseShield: 10, basePierceMinLen: 5, passiveCode: 'SHIELD', passiveTitle: 'SHIELD',
    passiveText: 'Long spells pierce Shield.',
    schedule: schedule(intent('LOCK AE', '', { lock: 'AE' }),
      intent('HEX 1', '', { end: 'hex_1' }),
      intent('LOCK RST', '', { lock: 'RST' }),
      intent('PIERCE', '', { pierceMinLen: 6, showPierce: true })),
  },
  {
    id: 'hex_weaver', name: 'RUNE REAVER', paletteVariant: 'void', hpByCrossroads: [null, null, 108, 138],
    baseShield: 6, basePierceMinLen: 5, passiveCode: 'VOID', passiveTitle: 'VOID',
    passiveText: '3-letter words deal 0 damage.',
    schedule: schedule(intent('HEX 2', '', { end: 'hex_2' }),
      intent('DAMPEN ×2', 'Caps the spell multiplier at ×2.', { multCap: 2 }),
      intent('SILENCE', 'Words under 5 letters deal 0 damage.', { minLen: 5, end: 'hex_1' }),
      intent('CLIMAX', 'Last chance to defeat the Reaver.')),
  },
];

export function eliteAtCrossroads(elite, index) {
  return {
    ...elite, maxHp: elite.hpByCrossroads[index], turns: 4, isElite: true,
    spriteId: 'elite', emblem: 'wraith', act: index + 1, roman: ['I', 'II', 'III', 'IV'][index],
    subtitle: 'CROSSROADS · ELITE',
  };
}
