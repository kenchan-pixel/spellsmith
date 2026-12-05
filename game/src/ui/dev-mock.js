/**
 * Dev-only visual mocks for screens the engine may not provide yet. Dormant unless `?mock=` is present.
 * Usage: ?mock=map|shop|rest|shrine|replace|summary|elite|boss[&sprite=last_word][&variant=frost]
 */

import { RELIC_CATALOG } from '../data/relics.js';
import { chooseDraftRelic, enterStarterDraft } from './actions.js';

const RAR = ['common', 'rare', 'legendary'];
const ICONS = ['gem', 'scroll', 'hammer', 'eye', 'book', 'flame', 'coin', 'skull', 'mirror', 'feather', 'key', 'bell'];

export function buildMockState(kind, base, params) {
  const all = Object.values(RELIC_CATALOG).map((r, i) => ({ ...r, rarity: r.rarity ?? RAR[i % 3], icon: ICONS[i % 12] }));
  let s = enterStarterDraft(base);
  s = chooseDraftRelic(s, s.draftOffers[0].id);
  const relics = all.slice(0, 4);
  const hand = s.hand.map((t, i) => t && { ...t, turnsHeld: i === 2 || i === 5 ? 1 : 0, bonusPoints: i === 4 ? 2 : 0 });
  const done = [{ act: 1, roman: 'I', name: 'THE IRON GATE', status: 'DEFEATED', turnsUsed: 3, maxTurns: 5, killingWord: 'QUARTZ', killingDamage: 41 }];
  s = { ...s, hand, relics, embers: 87, ascension: 2, maxRelicSlots: 5, bossRecords: done, feedback: null };
  const routeMap = {
    crossroadsIndex: 0,
    visited: [],
    choices: [
      { id: 'n1', kind: 'elite', title: 'Oxide Hound', subtitle: '4-turn fight · +45 Embers · Rare relic draft', dangerTag: 'HIGH RISK', elitePreview: { name: 'OXIDE HOUND', maxHp: 46, turns: 4, passive: 'BLUNT' } },
      { id: 'n2', kind: 'shop', title: 'Wandering Peddler', subtitle: 'Buy relics, gild letters, sell spares', dangerTag: 'SAFE' },
      { id: 'n3', kind: 'rest', title: 'Quiet Hearth', subtitle: 'Pick one free boon', dangerTag: 'SAFE' },
    ],
  };
  const elite = (variant) => ({ ...s.boss, isElite: true, spriteId: 'elite', paletteVariant: variant, name: { rust: 'OXIDE HOUND', frost: 'WAX INQUISITOR', void: 'RUNE REAVER' }[variant] ?? 'ELITE', subtitle: 'ELITE SENTINEL · 4 TURNS', turns: 4 });
  switch (kind) {
    case 'map':
      return { ...s, phase: 'map', routeMap };
    case 'shop':
      return { ...s, phase: 'shop', routeMap, shop: { rerollCost: 15, items: [
        { slotId: 's1', kind: 'relic', cost: 30, sold: false, relic: all[5] },
        { slotId: 's2', kind: 'relic', cost: 50, sold: true, relic: all[7] },
        { slotId: 's3', kind: 'relic', cost: 90, sold: false, relic: all[8] },
        { slotId: 's4', kind: 'gild', cost: 25, sold: false, letter: 'K', bonus: 2 },
      ] } };
    case 'rest':
      return { ...s, phase: 'rest', routeMap, rest: { options: [
        { id: 'bellows', title: 'Stoke the Bellows', detail: '+1 Reforge charge for the next Warden.' },
        { id: 'temper', title: 'Temper the Bag', detail: '+1 pt permanently to every E in your bag.', letter: 'E' },
        { id: 'embers', title: 'Rake the Embers', detail: 'Gain +35 Embers.' },
      ] } };
    case 'shrine':
      return { ...s, phase: 'shrine', routeMap, shrine: { options: [
        { id: 'transmute', title: 'Transmute', detail: 'Offer 1 relic; receive a random higher-rarity relic.' },
        { id: 'gold_vein', title: 'Gold Vein', detail: 'Add 1 extra K and X to your bag permanently.' },
        { id: 'pass', title: 'Pass', detail: 'Walk on and take +20 Embers.' },
      ] } };
    case 'replace':
      return { ...s, phase: 'shop', relics: all.slice(0, 5), pendingRelicReplace: all[9], shop: { rerollCost: 15, items: [] } };
    case 'summary':
      return { ...s, phase: 'summary', outcome: 'victory', stats: { ...s.stats, grade: 'A', bestWord: 'JUXTAPOSE', bestDamage: 88, totalTurnsUsed: 12, totalWordsCast: 12, bestMultiplier: 4 },
        bossRecords: [...done, { act: 2, roman: 'II', name: 'THE CENSOR', status: 'DEFEATED', turnsUsed: 4, maxTurns: 5, killingWord: 'REWIRED', killingDamage: 57 }, { act: 3, roman: 'III', name: 'THE LEXICON WRAITH', status: 'DEFEATED', turnsUsed: 5, maxTurns: 6, killingWord: 'EXPLAINING', killingDamage: 96 }],
        summaryRecord: { isNewBestGrade: true, isNewBestTurns: true, isNewBestWord: false, seedRecord: null } };
    case 'elite':
      return { ...s, boss: elite(params.get('variant') ?? 'rust') };
    case 'boss':
      return { ...s, boss: { ...s.boss, spriteId: params.get('sprite') ?? 'last_word', paletteVariant: params.get('variant') ?? 'default' } };
    default:
      return s;
  }
}
