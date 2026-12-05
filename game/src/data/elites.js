import { intent, schedule } from './bosses.js';

export const ELITES = [
  {
    id: 'rust_hound', name: 'OXIDE HOUND', paletteVariant: 'rust', hpByCrossroads: [46, 62],
    baseShield: 0, basePierceMinLen: 0, passiveCode: 'BLUNT', passiveTitle: 'BLUNT',
    passiveText: '3-letter words deal half damage.',
    schedule: schedule(intent('RUST 2', 'RUST the two highest kept tiles.', { end: 'rust_2' }),
      intent('OPEN', 'No extra hazard.'),
      intent('BRACE 8', '8 Shield, 5+ Pierce. RUST one kept tile.', { shield: 8, pierceMinLen: 5, end: 'rust_1' }),
      intent('CLIMAX', 'Last chance to defeat the Hound.')),
  },
  {
    id: 'seal_warden', name: 'WAX INQUISITOR', paletteVariant: 'frost', hpByCrossroads: [null, 72, 92],
    baseShield: 10, basePierceMinLen: 5, passiveCode: 'SHIELD', passiveTitle: '10 SHIELD',
    passiveText: 'Forge 5+ letters to pierce Shield.',
    schedule: schedule(intent('LOCK AE', 'A and E are unavailable.', { lock: 'AE' }),
      intent('HEX 1', 'HEX the highest kept tile.', { end: 'hex_1' }),
      intent('LOCK RST', 'R, S and T are unavailable.', { lock: 'RST' }),
      intent('6+ PRC', 'Forge 6+ letters to pierce Shield.', { pierceMinLen: 6 })),
  },
  {
    id: 'hex_weaver', name: 'RUNE REAVER', paletteVariant: 'void', hpByCrossroads: [null, null, 98, 122],
    baseShield: 6, basePierceMinLen: 5, passiveCode: 'VOID', passiveTitle: 'VOID',
    passiveText: '3-letter words deal 0 damage.',
    schedule: schedule(intent('HEX 2', 'HEX the two highest kept tiles.', { end: 'hex_2' }),
      intent('DAMPEN ×2', 'Caps the spell multiplier at ×2.', { multCap: 2 }),
      intent('SILENCE', 'Words under 5 letters deal 0 damage. HEX one kept tile.', { minLen: 5, end: 'hex_1' }),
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
