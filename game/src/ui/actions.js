/**
 * Single import point for engine actions used by the UI. Newer-contract helpers are feature-detected with fallbacks.
 */

import * as E from '../core/game-engine.js';
import * as R from '../core/records.js';
import { ASCENSIONS, scaleEncounter } from '../data/ascension.js';
import { BOSS_GAUNTLET, getBossIntent } from '../data/bosses.js';

export const {
  createRunState, setRunAscension, enterStarterDraft, chooseDraftRelic, resolveRelicReplace, chooseRouteNode,
  buyShopItem, rerollShop, sellOwnedRelic, leaveShop, forgeTileByRackIndex, forgeTileByLetter, unforgeTileAt,
  popLastForgedTile, clearAnvilTiles, shuffleRackOrder, toggleReforgeMode, toggleReforgeCandidate, commitReforgeSwap,
  castForgedWord, scrapTurnFallback, evaluateCurrentAnvil, predictKeptHazardTargets, hasAnyPlayableWord, getGradeTable,
  relicSellValue,
} = E;
export const { loadRecords, getSeedBest, recordCompletedRun } = R;
export { ASCENSIONS };
export const chooseRestOption = (s, opt, letter) => E.chooseRestOption(s, letter ? `${opt}:${letter}` : opt);
export const chooseShrineOption = (s, opt, relicId) => E.chooseShrineOption(s, relicId ? `${opt}:${relicId}` : opt);
const fn = (name) => (typeof E[name] === 'function' ? E[name] : null);
const pierceCut = (s) => Number(s.relics?.some((r) => r.id === 'seer_eye'));

export function getScrapInfo(s) {
  const info = E.getScrapInfo(s);
  return info && { ...info, extraIndices: info.extraIndices ?? [], turnCost: info.turnCost ?? 1 };
}

export function getShopQuote(s, slotId) {
  if (fn('getShopQuote')) return E.getShopQuote(s, slotId);
  const item = s.shop?.items?.find((i) => i.slotId === slotId);
  const cost = item?.cost ?? 0;
  return { cost, affordable: cost <= s.embers, shortBy: Math.max(0, cost - s.embers), needsReplace: item?.kind === 'relic' && s.relics.length >= s.maxRelicSlots };
}

export function getWardenPreview(asc) {
  if (fn('getWardenPreview')) return E.getWardenPreview(asc);
  return BOSS_GAUNTLET.map((b) => {
    const w = scaleEncounter(b, asc);
    const track = Array.from({ length: w.turns }, (_, i) => {
      const t = getBossIntent(w, i + 1);
      return { turn: i + 1, label: t.label, detail: t.detail };
    });
    return { id: w.id, name: w.name, roman: w.roman, act: w.act, maxHp: w.maxHp, turns: w.turns, baseShield: w.baseShield, passive: w.passiveTitle ? { label: w.passiveTitle, text: w.passiveText } : null, track };
  });
}

export function getTurnTrack(s) {
  if (fn('getTurnTrack')) return E.getTurnTrack(s);
  const b = s.boss;
  if (!b) return [];
  return Array.from({ length: b.turns }, (_, i) => {
    const t = getBossIntent(b, i + 1, pierceCut(s));
    return { turn: i + 1, label: t.label, detail: t.detail, current: i + 1 === s.turn, past: i + 1 < s.turn };
  });
}

export function getSeedBestAll(seed) {
  if (typeof R.getSeedBestAll === 'function') return R.getSeedBestAll(seed) ?? {};
  const out = {};
  for (let a = 0; a <= 5; a++) {
    const r = R.getSeedBest(seed, a);
    if (r) out[a] = r;
  }
  return out;
}
