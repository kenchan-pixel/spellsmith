/**
 * 10x10 palette-indexed pixel icons for relics, map nodes and UI glyphs (grids in data/pixels.txt; rendered once to cached data URLs).
 */

import { ART } from './pixel-art.js';
import { cachedURL } from './pixel-sprites.js';

const PAL = { k: '#120e14', w: '#f7ecd8', g: '#c27d19', h: '#ffd25a', b: '#8c6239', s: '#8a94a6', c: '#5cc8ff', v: '#c466ff', r: '#b0303a', e: '#ff6b2b' };
const ICONS = ART.icons;
// Per-relic palette swaps (pairs of from→to palette keys) giving a relic its own colourway of a shared glyph.
const TINT = { seer_eye: 'vh', alphabet_sigil: 'rc', mirror_die: 'hv', obsidian_skull: 'wv', cadence_bell: 'hc', ward_key: 'hc' };
const ALIAS = { prefix: 'scroll', suffix: 'feather', ingot: 'coin', echo: 'bell', prism: 'gem', clasp: 'key', elite: 'skull', shop: 'coin', rest: 'flame', shrine: 'eye', embers: 'flame', temper: 'hammer', transmute: 'mirror', gold_vein: 'gem', pass: 'feather', gild: 'star' };

export function iconName(name) {
  if (ICONS[name]) return name;
  if (ALIAS[name]) return ALIAS[name];
  let h = 0;
  for (const ch of String(name ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const names = Object.keys(ICONS).slice(0, 15);
  return names[h % names.length];
}

export function iconURL(name, tint = '') {
  const n = iconName(name);
  const sw = Object.fromEntries((tint.match(/../g) ?? []).map(([a, b]) => [a, b]));
  return cachedURL(`i${n}${tint}`, 10, 10, (c) => {
    ICONS[n].forEach((row, y) => [...row].forEach((ch, x) => {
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
