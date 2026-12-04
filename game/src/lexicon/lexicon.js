/**
 * Builds the in-memory Set of valid 3-9 letter English words and root origin map.
 */

import { expandRootEntry } from './morphology.js';
import { IRREGULAR_FORMS, LEXICON_ROOTS } from './lexicon-roots.js';

/** Build the complete lexicon lookup table from roots, morphology, irregulars, and an optional bundled word list. */
export function buildLexicon(extraWords = []) {
  const words = new Set();
  const origins = new Map();

  const register = (word, root, inflected) => {
    if (word.length < 3 || word.length > 9 || !/^[A-Z]+$/.test(word)) return;
    words.add(word);
    const prev = origins.get(word);
    // Prefer marking a word as an inflected derivative when a non-identical root produced it.
    if (!prev || (!prev.inflected && inflected)) {
      origins.set(word, { root, inflected: inflected && word !== root });
    }
  };

  // Irregular verbs supply their own past forms; drop generated "-ED" forms like FINDED.
  const irregularRoots = new Set(
    IRREGULAR_FORMS.map((line) => line.slice(0, line.indexOf('>')).trim().toUpperCase()),
  );

  for (const chunk of Object.values(LEXICON_ROOTS)) {
    const entries = chunk.trim().split(/\s+/);
    for (const entry of entries) {
      if (!entry) continue;
      for (const item of expandRootEntry(entry)) {
        if (item.inflected && irregularRoots.has(item.root) && item.word.endsWith('ED')) continue;
        register(item.word, item.root, item.inflected);
      }
    }
  }

  for (const line of IRREGULAR_FORMS) {
    const arrow = line.indexOf('>');
    if (arrow === -1) continue;
    const root = line.slice(0, arrow).trim().toUpperCase();
    register(root, root, false);
    const forms = line.slice(arrow + 1).split(',');
    for (const raw of forms) {
      const form = raw.trim().toUpperCase();
      if (form) register(form, root, form !== root);
    }
  }

  // Bundled ENABLE list widens validity only; root origins stay with the curated entries above.
  for (const raw of extraWords) {
    const word = raw.trim().toUpperCase();
    if (word.length >= 3 && word.length <= 9 && /^[A-Z]+$/.test(word)) words.add(word);
  }

  return { words, origins };
}

/** Fetch the bundled newline-separated word list (game/data/words.txt); returns [] if unavailable. */
export async function loadBundledWords(url = './data/words.txt') {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    return (await res.text()).split('\n');
  } catch {
    return [];
  }
}

/** Check whether an uppercase string is a recognized lexicon word. */
export function isValidWord(lexicon, word) {
  return lexicon.words.has(word.toUpperCase());
}

/** Return `{ root, inflected }` if the word exists in the lexicon, else null. */
export function getWordOrigin(lexicon, word) {
  return lexicon.origins.get(word.toUpperCase()) ?? null;
}

/** Return total valid word count in the built lexicon. */
export function getLexiconCount(lexicon) {
  return lexicon.words.size;
}
