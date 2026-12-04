/**
 * Letter values, tile tiers, bag distribution, and hand limits for SPELLSMITH.
 */

export const HAND_SIZE = 9;

export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

export const RARE_LETTERS = new Set(['J', 'K', 'Q', 'X', 'Z']);

export const LETTER_POINTS = {
  A: 2, E: 2, I: 2, O: 2, U: 2, L: 2, N: 2, R: 2, S: 2, T: 2,
  B: 3, C: 3, D: 3, F: 3, G: 3, H: 3, M: 3, P: 3, V: 3, W: 3, Y: 3,
  J: 5, K: 5, Q: 5, X: 5, Z: 5,
};

export const LETTER_TIERS = {
  A: 1, E: 1, I: 1, O: 1, U: 1, L: 1, N: 1, R: 1, S: 1, T: 1,
  B: 2, C: 2, D: 2, F: 2, G: 2, H: 2, M: 2, P: 2, V: 2, W: 2, Y: 2,
  J: 3, K: 3, Q: 3, X: 3, Z: 3,
};

// 100 tiles total: 65 Tier-1 (2 pts), 29 Tier-2 (3 pts), 6 Tier-3 (5 pts).
export const BAG_COMPOSITION = {
  A: 8, E: 11, I: 7, O: 7, U: 3,
  L: 5, N: 6, R: 6, S: 6, T: 6,
  B: 2, C: 3, D: 4, F: 2, G: 3, H: 4, M: 3, P: 2, V: 2, W: 2, Y: 2,
  J: 1, K: 2, Q: 1, X: 1, Z: 1,
};
