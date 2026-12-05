/**
 * Per-battle 100-tile bag, deterministic balanced draws, and Reforge cleansing swaps.
 */

import { BAG_COMPOSITION, HAND_SIZE, LETTER_POINTS, LETTER_TIERS, RARE_LETTERS, VOWELS } from '../data/letters.js';

/** Create a freshly shuffled 100-tile bag for a boss encounter. */
export function createBattleBag(rng, bagMods = { letterBonus: {}, extraLetters: [] }, bagGilds = {}) {
  const tiles = [];
  let seq = 1;
  const composition = { ...BAG_COMPOSITION };
  for (const letter of bagMods.extraLetters) composition[letter]++;
  const letters = Object.keys(BAG_COMPOSITION).sort();
  for (const letter of letters) {
    const copies = composition[letter];
    for (let i = 0; i < copies; i++) {
      tiles.push({
        id: `${letter}-${seq++}`,
        letter,
        basePoints: LETTER_POINTS[letter],
        bonusPoints: (bagMods.letterBonus[letter] ?? 0) + (i < 2 ? bagGilds[letter] ?? 0 : 0),
        turnsHeld: 0,
        tier: LETTER_TIERS[letter],
        rusted: false,
        hexed: false,
        justDrawn: true,
      });
    }
  }
  return rng.shuffle(tiles);
}

function recycleDiscardIntoBag(bag, discard, rng) {
  if (discard.length === 0) return;
  const cleaned = discard.splice(0, discard.length).filter(Boolean).map((t) => ({
    ...t,
    rusted: false,
    hexed: false,
    justDrawn: true,
  }));
  bag.push(...rng.shuffle(cleaned));
}

function countHandMetrics(hand, lockSet) {
  let vowels = 0;
  let unlockedVowels = 0;
  let rare = 0;
  let hasU = false;
  let hasQ = false;
  const counts = new Map();

  for (const tile of hand) {
    if (!tile) continue;
    counts.set(tile.letter, (counts.get(tile.letter) ?? 0) + 1);
    if (VOWELS.has(tile.letter)) {
      vowels++;
      if (!lockSet.has(tile.letter)) unlockedVowels++;
    }
    if (RARE_LETTERS.has(tile.letter)) rare++;
    if (tile.letter === 'U') hasU = true;
    if (tile.letter === 'Q') hasQ = true;
  }

  return { vowels, unlockedVowels, rare, hasU, hasQ, counts };
}

/**
 * Normal draws aim for 3–5 vowels. An extra vowel can satisfy the two-unlocked
 * floor or a retained Q's U pairing, and extra vowels can carry over after locks
 * lift. Exhausted pools relax draw preferences before leaving a slot empty.
 * Reforge restricts drawing to the selected slots, so other tiles always stay put.
 */
export function refillHandBalanced(hand, bag, discard, rng, nextTurnLocks = [], avoidLetters = null, refillIndices = null) {
  const nextHand = hand.map((tile) => (tile ? { ...tile, justDrawn: false } : null));
  while (nextHand.length < HAND_SIZE) nextHand.push(null);

  const lockSet = new Set(nextTurnLocks);
  const emptyIndices = [];
  for (let i = 0; i < HAND_SIZE; i++) {
    if (!nextHand[i] && (!refillIndices || refillIndices.includes(i))) emptyIndices.push(i);
  }
  // Long carryovers can leave too few empty slots after a new lock.
  const current = countHandMetrics(nextHand, lockSet);
  const needUnlocked = Math.max(0, 2 - current.unlockedVowels);
  const needPair = current.hasQ && !current.hasU;
  const neededSlots = Math.max(3 - current.vowels,
    needUnlocked + Number(needPair && (lockSet.has('U') || needUnlocked === 0)));
  const shortage = neededSlots - emptyIndices.length;
  if (shortage > 0 && !refillIndices) {
    const candidates = nextHand.filter((tile) => tile && (!VOWELS.has(tile.letter) || lockSet.has(tile.letter)))
      .sort((a, b) => Number(VOWELS.has(a.letter)) - Number(VOWELS.has(b.letter))
        || Number(lockSet.has(b.letter)) - Number(lockSet.has(a.letter)) || (a.id < b.id ? -1 : 1));
    for (const tile of candidates.slice(0, shortage)) {
      const index = nextHand.indexOf(tile);
      discard.push(tile);
      nextHand[index] = null;
      emptyIndices.push(index);
    }
  }
  const metrics = countHandMetrics(nextHand, lockSet);

  const canAccept = (tile, slotsLeft, enforceAvoid, enforceCaps) => {
    const ch = tile.letter;
    if (enforceAvoid && avoidLetters && avoidLetters.has(ch)) return false;

    const isVowel = VOWELS.has(ch);
    const isUnlockedVowel = isVowel && !lockSet.has(ch);
    const needUnlocked = Math.max(0, 2 - metrics.unlockedVowels);
    const needTotal = Math.max(0, 3 - metrics.vowels);
    const needU = metrics.hasQ && !metrics.hasU ? 1 : 0;

    if (needU && !lockSet.has('U') && slotsLeft <= Math.max(1, needUnlocked)) return ch === 'U';
    if (slotsLeft <= needUnlocked) return isUnlockedVowel;
    if (needU > 0 && slotsLeft <= needUnlocked + needU) return ch === 'U';
    if (slotsLeft <= needTotal && !isVowel) return false;

    if (!enforceCaps) return true;

    const currentCount = metrics.counts.get(ch) ?? 0;
    if (isVowel && currentCount >= 3) return false;
    if (!isVowel && currentCount >= 2) return false;
    if (isVowel && metrics.vowels >= 5 && needUnlocked === 0 && (needU === 0 || ch !== 'U')) return false;
    if (RARE_LETTERS.has(ch) && metrics.rare >= 2) return false;
    if (ch === 'Q' && !metrics.hasU) return false;

    return true;
  };

  const findMatchingIndex = (slotsLeft) => {
    const passes = [
      [true, true],
      [false, true],
      [false, false],
    ];
    for (const [enforceAvoid, enforceCaps] of passes) {
      for (let i = 0; i < bag.length; i++) {
        if (bag[i] && canAccept(bag[i], slotsLeft, enforceAvoid, enforceCaps)) return i;
      }
    }
    return -1;
  };

  for (let s = 0; s < emptyIndices.length; s++) {
    const slotsLeft = emptyIndices.length - s;
    if (bag.length < 12 && discard.length > 0) {
      recycleDiscardIntoBag(bag, discard, rng);
    }
    let idx = findMatchingIndex(slotsLeft);
    if (idx === -1 && discard.length > 0) {
      recycleDiscardIntoBag(bag, discard, rng);
      idx = findMatchingIndex(slotsLeft);
    }
    if (idx === -1) {
      idx = bag.findIndex(Boolean);
    }
    if (idx === -1) break;

    const [drawn] = bag.splice(idx, 1);
    const placed = { ...drawn, rusted: false, hexed: false, justDrawn: true, turnsHeld: 0 };
    nextHand[emptyIndices[s]] = placed;

    metrics.counts.set(placed.letter, (metrics.counts.get(placed.letter) ?? 0) + 1);
    if (VOWELS.has(placed.letter)) {
      metrics.vowels++;
      if (!lockSet.has(placed.letter)) metrics.unlockedVowels++;
    }
    if (RARE_LETTERS.has(placed.letter)) metrics.rare++;
    if (placed.letter === 'U') metrics.hasU = true;
    if (placed.letter === 'Q') metrics.hasQ = true;
  }

  return nextHand;
}

/** Swap selected rack indices via Reforge, cleansing RUST/HEX and avoiding swapped letters when possible. */
export function reforgeTilesBalanced(hand, selectedIndices, bag, discard, rng, nextTurnLocks = []) {
  const nextHand = [...hand];
  const avoidLetters = new Set();

  for (const idx of selectedIndices) {
    const tile = nextHand[idx];
    if (!tile) continue;
    avoidLetters.add(tile.letter);
    discard.push({ ...tile, rusted: false, hexed: false, justDrawn: false });
    nextHand[idx] = null;
  }

  const drawn = refillHandBalanced(nextHand, bag, discard, rng, nextTurnLocks, avoidLetters, selectedIndices);
  return drawn.map((tile, i) => selectedIndices.includes(i) ? tile : hand[i] ?? null);
}
