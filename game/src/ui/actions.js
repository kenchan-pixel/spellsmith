/**
 * Single import point for the engine actions and read-only queries used by the UI.
 */

import * as E from '../core/game-engine.js';
import * as R from '../core/records.js';
import { ASCENSIONS } from '../data/ascension.js';

export const {
  createRunState, setRunAscension, enterStarterDraft, chooseDraftRelic, resolveRelicReplace, chooseRouteNode,
  buyShopItem, rerollShop, sellOwnedRelic, leaveShop, forgeTileByRackIndex, forgeTileByLetter, unforgeTileAt,
  popLastForgedTile, clearAnvilTiles, shuffleRackOrder, toggleReforgeMode, toggleReforgeCandidate, commitReforgeSwap,
  castForgedWord, scrapTurnFallback, useSpark, loadSparkWord, evaluateCurrentAnvil, predictKeptHazardTargets,
  getGradeTable, relicSellValue, getScrapInfo, getShopQuote, getWardenPreview, getTurnTrack,
  sparkQuota, getSparkState, getRackInsight, getCommonOpeningHint,
} = E;
export const { loadRecords, getSeedBest, getSeedBestAll } = R;
export { ASCENSIONS };
export const chooseRestOption = (s, opt, letter) => E.chooseRestOption(s, letter ? `${opt}:${letter}` : opt);
export const chooseShrineOption = (s, opt, relicId) => E.chooseShrineOption(s, relicId ? `${opt}:${relicId}` : opt);
