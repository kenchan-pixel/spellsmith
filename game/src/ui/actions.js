/**
 * Single import point for engine actions used by the UI. Missing (not-yet-merged) actions fall back to safe no-ops.
 */

import * as E from '../core/game-engine.js';

const id = (s) => s;
export const createRunState = (seed, lexicon, asc = 0) => {
  const s = E.createRunState(seed, lexicon, asc);
  return s.ascension === undefined ? { ...s, ascension: asc } : s;
};
export const {
  enterStarterDraft,
  chooseDraftRelic,
  forgeTileByRackIndex,
  forgeTileByLetter,
  unforgeTileAt,
  popLastForgedTile,
  clearAnvilTiles,
  shuffleRackOrder,
  toggleReforgeMode,
  toggleReforgeCandidate,
  commitReforgeSwap,
  castForgedWord,
  scrapTurnFallback,
  evaluateCurrentAnvil,
  predictKeptHazardTargets,
  hasAnyPlayableWord,
} = E;
export const setRunAscension = E.setRunAscension ?? ((s, lvl) => ({ ...s, ascension: lvl }));
export const chooseRouteNode = E.chooseRouteNode ?? id;
export const buyShopItem = E.buyShopItem ?? id;
export const rerollShop = E.rerollShop ?? id;
export const sellOwnedRelic = E.sellOwnedRelic ?? id;
export const leaveShop = E.leaveShop ?? id;
export const chooseRestOption = (s, opt, letter) => E.chooseRestOption(s, letter ? `${opt}:${letter}` : opt);
export const chooseShrineOption = (s, opt, relicId) => E.chooseShrineOption(s, relicId ? `${opt}:${relicId}` : opt);
export const resolveRelicReplace = E.resolveRelicReplace ?? id;
/** Newer-engine helpers (feature-detected; null → UI falls back to its own derivation). */
export const getGradeTable = (s) => (typeof E.getGradeTable === 'function' ? E.getGradeTable(s) : null);
export const getScrapInfo = (s) => (typeof E.getScrapInfo === 'function' ? E.getScrapInfo(s) : null);

/** records.js is owned by Track A; loaded lazily so the UI works before it exists. */
export const records = { mod: null };
export const recordsReady = import('../core/records.js').then(
  (m) => (records.mod = m),
  () => null,
);
export const loadRecords = () => {
  try {
    return records.mod?.loadRecords?.() ?? null;
  } catch {
    return null;
  }
};
export const getSeedBest = (seed) => {
  try {
    return records.mod?.getSeedBest?.(seed) ?? null;
  } catch {
    return null;
  }
};
export const recordCompletedRun = (state) => {
  try {
    return records.mod?.recordCompletedRun?.(state) ?? null;
  } catch {
    return null;
  }
};
