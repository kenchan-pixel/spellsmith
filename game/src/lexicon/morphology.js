/**
 * English morphological inflection rules for expanding root entries into 3-9 letter words.
 */

const VOWEL_RE = /[aeiou]/;
const CONSONANT_Y_RE = /[^aeiou]y$/;
const ES_ENDING_RE = /(?:s|x|z|ch|sh)$/;
const KEEP_FINAL_E_RE = /(?:ee|ye|oe)$/;

/** Append a vowel-initial suffix (-ed, -ing, -er, -est) using English stem adjustments. */
function addVowelSuffix(root, suffix, flags) {
  if (flags.includes('k') && root.endsWith('c')) {
    return `${root}k${suffix}`;
  }
  if (flags.includes('d')) {
    return `${root}${root[root.length - 1]}${suffix}`;
  }
  if (CONSONANT_Y_RE.test(root)) {
    if (suffix === 'ing') return `${root}${suffix}`;
    return `${root.slice(0, -1)}i${suffix}`;
  }
  if (root.endsWith('ie') && suffix === 'ing') {
    return `${root.slice(0, -2)}ying`;
  }
  if (root.endsWith('e')) {
    if (suffix === 'ing') {
      if (KEEP_FINAL_E_RE.test(root)) return `${root}ing`;
      return `${root.slice(0, -1)}ing`;
    }
    return `${root.slice(0, -1)}${suffix}`;
  }
  return `${root}${suffix}`;
}

/** Generate plural form for regular nouns (`s`, `es`, `zzes`, or `ies`). */
export function pluralizeNoun(root, forceEs = false, doubleFinal = false) {
  if (doubleFinal && root.endsWith('z')) return `${root}zes`;
  if (forceEs || ES_ENDING_RE.test(root)) return `${root}es`;
  if (CONSONANT_Y_RE.test(root)) return `${root.slice(0, -1)}ies`;
  return `${root}s`;
}

/** Generate 3rd-person singular, past, and present participle verb forms. */
export function inflectVerb(root, flags = '') {
  const sForm = pluralizeNoun(root, false, flags.includes('d'));
  const edForm = addVowelSuffix(root, 'ed', flags);
  const ingForm = addVowelSuffix(root, 'ing', flags);
  return [sForm, edForm, ingForm];
}

/** Generate comparative (-er) and superlative (-est) forms for adjectives. */
export function inflectAdjective(root, flags = '') {
  return [
    addVowelSuffix(root, 'er', flags),
    addVowelSuffix(root, 'est', flags),
  ];
}

/** Expand a coded `word:flags` lexicon entry into `{ word, root, inflected }` items (3-9 letters). */
export function expandRootEntry(entry) {
  const colonIdx = entry.indexOf(':');
  const rawRoot = (colonIdx === -1 ? entry : entry.slice(0, colonIdx)).trim().toLowerCase();
  const flags = colonIdx === -1 ? '' : entry.slice(colonIdx + 1).trim().toLowerCase();
  if (!/^[a-z]{2,9}$/.test(rawRoot)) return [];

  const rootUpper = rawRoot.toUpperCase();
  const results = [];
  const pushForm = (form, inflected) => {
    const upper = form.toUpperCase();
    if (upper.length >= 3 && upper.length <= 9 && /^[A-Z]+$/.test(upper)) {
      results.push({ word: upper, root: rootUpper, inflected });
    }
  };

  pushForm(rawRoot, false);

  if (flags.includes('n')) {
    pushForm(pluralizeNoun(rawRoot, flags.includes('e'), flags.includes('d')), true);
  }
  if (flags.includes('v')) {
    for (const f of inflectVerb(rawRoot, flags)) pushForm(f, true);
  }
  if (flags.includes('r')) {
    const agent = addVowelSuffix(rawRoot, 'er', flags);
    pushForm(agent, true);
    pushForm(`${agent}s`, true);
  }
  if (flags.includes('a')) {
    for (const f of inflectAdjective(rawRoot, flags)) pushForm(f, true);
  }
  if (flags.includes('l') && VOWEL_RE.test(rawRoot)) {
    const lyForm = CONSONANT_Y_RE.test(rawRoot)
      ? `${rawRoot.slice(0, -1)}ily`
      : rawRoot.endsWith('le') && rawRoot.length > 3
        ? `${rawRoot.slice(0, -1)}y`
        : `${rawRoot}ly`;
    pushForm(lyForm, true);
  }

  return results;
}
