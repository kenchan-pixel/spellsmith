/**
 * Builds the in-memory Set of valid 3-9 letter English words and root origin map.
 */

import { expandRootEntry } from './morphology.js';

/** ENABLE defines validity. Curated roots and irregulars annotate matching words. */
export function buildLexicon(extraWords = [], rootsText = '') {
  const words = new Set();
  const origins = new Map();

  for (const raw of extraWords) {
    const word = raw.trim().toUpperCase();
    if (/^[A-Z]{3,9}$/.test(word)) words.add(word);
  }

  const register = (word, root, inflected) => {
    if (!words.has(word)) return;
    const prev = origins.get(word);
    // Prefer marking a word as an inflected derivative when a non-identical root produced it.
    if (!prev || (!prev.inflected && inflected)) {
      origins.set(word, { root, inflected: inflected && word !== root });
    }
  };

  const lines = rootsText.split(/\r?\n/);
  const irregularForms = lines.filter((line) => line.includes('>'));
  const entries = lines.filter((line) => !line.includes('>')).join(' ').split(/\s+/);

  // Irregular verbs supply their own past forms; drop generated "-ED" forms like FINDED.
  const irregularRoots = new Set(
    irregularForms.map((line) => line.slice(0, line.indexOf('>')).trim().toUpperCase()),
  );

  for (const entry of entries) {
    if (!entry) continue;
    for (const item of expandRootEntry(entry)) {
      if (item.inflected && irregularRoots.has(item.root) && item.word.endsWith('ED')) continue;
      register(item.word, item.root, item.inflected);
    }
  }

  for (const line of irregularForms) {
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

  return { words, origins };
}

/** Fetch the bundled word list (game/data/words.txt: one line per initial letter, words space-separated); [] if unavailable. */
export async function loadBundledWords(url = './data/words.txt') {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    return (await res.text()).split(/\s+/);
  } catch {
    return [];
  }
}

/** Fetch space-separated tagged roots and ROOT>FORM,FORM irregular rows. */
export async function loadBundledRoots(url = './data/roots.txt') {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Bundled roots unavailable');
  return response.text();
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
