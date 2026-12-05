/**
 * Deterministic seed normalization, FNV-1a hashing, and Mulberry32 PRNG.
 */

/** Normalize user-supplied seed text into a canonical uppercase code. */
export function normalizeSeed(raw) {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 18);
  return cleaned || 'FORGE-4821';
}

/** Generate a fresh human-readable seed code using current timestamp + entropy. */
export function randomSeedCode() {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `FORGE-${n}`;
}

/** Deterministic UTC-day seed string for repeatable daily runs. */
export function getDailySeedCode(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `DAILY-${y}${m}${d}`;
}

/** Compute 32-bit FNV-1a hash of a seed string. */
export function hashSeedString(seedStr) {
  const text = String(seedStr);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Create a deterministic PRNG instance from a seed string or integer. */
export function createSeededRng(seedInput) {
  let state = typeof seedInput === 'number' ? seedInput >>> 0 : hashSeedString(seedInput);
  if (state === 0) state = 0x6d2b79f5;

  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    return Math.floor(next() * maxExclusive);
  }

  function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = int(i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  return { next, int, shuffle };
}
