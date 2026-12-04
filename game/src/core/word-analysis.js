/**
 * Linguistic & structural analyzer for a forged word's tile sequence.
 */

import { RARE_LETTERS, VOWELS } from '../data/letters.js';
import { getWordOrigin } from '../lexicon/lexicon.js';

export const AFFIX_PREFIXES = ['RE', 'UN', 'EX'];
export const AFFIX_SUFFIXES = ['ING', 'ED', 'ER'];

/** Inspect a forged array of tile objects for affixes, repeats, rarity, vowels, and lexicon root origin. */
export function analyzeWordTiles(tiles, lexicon) {
  const word = tiles.map((t) => t.letter).join('');
  const length = word.length;
  const counts = new Map();
  const rareTiles = [];
  let vowelCount = 0;
  let hasHex = false;
  let hasRust = false;

  for (const tile of tiles) {
    counts.set(tile.letter, (counts.get(tile.letter) ?? 0) + 1);
    if (VOWELS.has(tile.letter)) vowelCount++;
    if (RARE_LETTERS.has(tile.letter)) rareTiles.push(tile.letter);
    if (tile.hexed) hasHex = true;
    if (tile.rusted) hasRust = true;
  }

  const repeatedLetters = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([letter]) => letter);

  const hasRepeats = repeatedLetters.length > 0;
  const isIsogram = length >= 5 && !hasRepeats;
  const bookendMatch = length >= 3 && word[0] === word[length - 1];

  let prefixMatch = null;
  for (const prefix of AFFIX_PREFIXES) {
    if (word.startsWith(prefix) && length - prefix.length >= 2) {
      prefixMatch = { affix: prefix, start: 0, end: prefix.length };
      break;
    }
  }

  let suffixMatch = null;
  for (const suffix of AFFIX_SUFFIXES) {
    if (word.endsWith(suffix) && length - suffix.length >= 2) {
      suffixMatch = { affix: suffix, start: length - suffix.length, end: length };
      break;
    }
  }

  const origin = length >= 3 && lexicon ? getWordOrigin(lexicon, word) : null;

  return {
    word,
    length,
    counts,
    vowelCount,
    rareTiles,
    repeatedLetters,
    hasRepeats,
    isIsogram,
    bookendMatch,
    prefixMatch,
    suffixMatch,
    origin,
    hasHex,
    hasRust,
  };
}
