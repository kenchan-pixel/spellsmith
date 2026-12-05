/**
 * 10x10 palette-indexed pixel icons for relics, map nodes and UI glyphs (rendered once to cached data URLs).
 */

import { cachedURL } from './pixel-sprites.js';

const PAL = { k: '#120e14', w: '#f7ecd8', g: '#c27d19', h: '#ffd25a', b: '#8c6239', s: '#8a94a6', c: '#5cc8ff', v: '#c466ff', r: '#b0303a', e: '#ff6b2b' };
const ICONS = {
  gem: '|..kkkkkk..|.kwcwccbk.|kcccccccbk|.kcccccbk.|..kcccbk..|...kcbk...|....kk....',
  scroll: '.kkkkkkkk.|kbbbbbbbbk|.kwwwwwwk.|.kwkkkkwk.|.kwwwwwwk.|.kwkkkwwk.|.kwwwwwwk.|kbbbbbbbbk|.kkkkkkkk.',
  hammer: '.kkkkkk...|kwssssskk.|kssssssssk|.kkkkkkkk.|....kbk...|....kbk...|....kbk...|....kbk...|....kbk...|....kkk...',
  eye: '|...kkkk...|.kkwwwwkk.|kwwvvvvwwk|kwvvkkvvwk|kwwvvvvwwk|.kkwwwwkk.|...kkkk...',
  book: '|.kkkkkkkk.|krrrrrrrwk|krhhrrrrwk|krrrrrrrwk|krrhhhrrwk|krrrrrrrwk|krrrrrrrwk|.kkkkkkkk.',
  flame: '....k.....|...kek....|...keek...|..keehek..|.keehhhek.|.kehhwhek.|.kehwwhek.|..kehhek..|...kkkk...',
  coin: '|...kkkk...|..khhhhk..|.khgkkghk.|.khgkhghk.|.khgkkghk.|.khghhghk.|..kggggk..|...kkkk...',
  skull: '|..kkkkkk..|.kwwwwwwk.|kwwwwwwwwk|kwkkwwkkwk|kwkkwwkkwk|.kwwkkwwk.|..kwwwwk..|..kwkwkk..|...kkkk...',
  mirror: '...kkkk...|..khhhhk..|.khwccchk.|.khcwcchk.|.khccwchk.|.khcccchk.|..khhhhk..|...kkkk...|....kk....|...khhk...',
  feather: '.......kk.|......kwwk|.....kwwk.|....kwwwk.|...kwwwk..|..kwswk...|..kswk....|.kskk.....|ksk.......|kk........',
  key: '||.kkk......|khhhk.....|khkhkkkkkk|khhhhhhhhk|.kkk.khkhk|.....kk.kk',
  bell: '....kk....|...khhk...|..khhhhk..|..khhhgk..|.khhhhhgk.|.khhhhhgk.|kkhhhhhggk|kkkkkkkkkk|....kk....|...kggk...',
  star: '....kk....|...khhk...|kkkkhhkkkk|khhhhhhhhk|.khhhhhhk.|..khhhhk..|.khhkkhhk.|.khk..khk.|.kk....kk.',
  hourglass: 'kkkkkkkkkk|kbbbbbbbbk|.kwhhhhwk.|..kwhhwk..|...kwhk...|...kwwk...|..kwwhwk..|.kwhhhhwk.|kbbbbbbbbk|kkkkkkkkkk',
  fort: 'k.k.kk.k.k|kkkkkkkkkk|kssssssssk|kssskksssk|ksskeekssk|ksskeekssk|ksskeekssk|kkkkkkkkkk',
  prefix_anvil: 'e.........|ee........|kkkkkkkkk.|kwsssssssk|.kkssssskk|...kssk...|...kssk...|..kssssk..|.kkkkkkkk.',
  suffix_forge: '...kkkk...|...kbbk...|.kkkkkkkk.|kbbbbbbbbk|kbkkkkkkbk|kbkehhekbk|kbkeheekbk|kbkkkkkkbk|kbbbbbbbbk|kkkkkkkkkk',
  echo_rune: '..kkkkkk..|.kvvvvvvk.|kvwvvvvwvk|kvwwvvwwvk|kvwvwwvwvk|kvwvvvvwvk|kvwvvvvwvk|.kvvvvvvk.|..kkkkkk..',
  twin_runes: '|kkkk..kkkk|kssk..kssk|khsk..khsk|khsk..khsk|khhk..khhk|kssk..kssk|kkkk..kkkk',
};
// Per-relic palette swaps (pairs of from→to palette keys) so relics sharing a base icon stay distinguishable.
const TINT = { twin_tongs: 'sh', colossus_hammer: 'sr', starmetal_core: 'cv', quench_oil: 'cr', alchemist_gem: 'ch', ember_tongs: 'er', seer_eye: 'vh', alphabet_sigil: 'rc', mirror_die: 'hv', obsidian_skull: 'wv', patient_crucible: 'he', cadence_bell: 'hc', ward_key: 'hc', miser_purse: 'he' };
const ALIAS = { prefix: 'scroll', suffix: 'feather', ingot: 'coin', bow: 'key', spark: 'flame', tongs: 'hammer', lens: 'eye', echo: 'bell', prism: 'gem', seal: 'book', clasp: 'key', bellows: 'flame', elite: 'skull', shop: 'coin', rest: 'flame', shrine: 'eye', embers: 'flame', temper: 'hammer', transmute: 'mirror', gold_vein: 'gem', pass: 'feather', gild: 'star' };
const NAMES = Object.keys(ICONS).slice(0, 15);

export function iconName(name) {
  if (ICONS[name]) return name;
  if (ALIAS[name]) return ALIAS[name];
  let h = 0;
  for (const ch of String(name ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return NAMES[h % NAMES.length];
}

export function iconURL(name, tint = '') {
  const n = iconName(name);
  const sw = Object.fromEntries((tint.match(/../g) ?? []).map(([a, b]) => [a, b]));
  return cachedURL(`i${n}${tint}`, 10, 10, (c) => {
    ICONS[n].split('|').forEach((row, y) => [...row].forEach((ch, x) => {
      if (!PAL[ch]) return;
      c.fillStyle = PAL[sw[ch] ?? ch];
      c.fillRect(x, y, 1, 1);
    }));
  });
}

/** `<img>` pixel icon; size in CSS px (multiples of 10 stay crisp). */
export const pxIcon = (name, size = 30, cls = '', tint = '') => `<img class="pxi ${cls}" src="${iconURL(name, tint)}" width="${size}" height="${size}" alt="">`;

/** Relic icon: a dedicated sprite keyed by relic id when one exists, else the shared icon with a per-relic tint. */
export const relicIcon = (r, size = 20) => pxIcon(ICONS[r?.id] ? r.id : r?.icon, size, '', TINT[r?.id] ?? '');
