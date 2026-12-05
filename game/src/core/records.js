import { normalizeSeed } from './seeded-rng.js';

const KEY = 'spellsmith_records_v2';
const GRADE_RANK = 'FCBAS';
const recordedRuns = new WeakMap();

function emptyRecords() {
  return { bySeed: {}, global: { highestAscensionCleared: null, topSpells: [], totalVictories: 0, recentRuns: [] } };
}

export function loadRecords() {
  try {
    const data = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (data?.bySeed && Array.isArray(data.global?.topSpells) && Array.isArray(data.global?.recentRuns)) return data;
  } catch {
    // Storage may be unavailable in private browsing or a Node simulation.
  }
  return emptyRecords();
}

export function getSeedBest(seed) {
  return loadRecords().bySeed[normalizeSeed(seed)] ?? null;
}

function extendSeedRecord(state, previous) {
  const { stats, ascension } = state;
  const won = state.outcome === 'victory';
  const best = previous ?? {
    bestGrade: null, bestTurns: null, highestAscensionCleared: null,
    bestWord: '-', bestDamage: 0, bestMult: 1, runs: 0, wins: 0,
  };
  const isNewBestGrade = GRADE_RANK.indexOf(stats.grade) > (best.bestGrade ? GRADE_RANK.indexOf(best.bestGrade) : -1);
  const isNewBestTurns = won && (best.bestTurns === null || stats.totalTurnsUsed < best.bestTurns);
  const isNewBestWord = stats.bestDamage > best.bestDamage;
  const seedRecord = {
    bestGrade: isNewBestGrade ? stats.grade : best.bestGrade,
    bestTurns: isNewBestTurns ? stats.totalTurnsUsed : best.bestTurns,
    highestAscensionCleared: won ? Math.max(best.highestAscensionCleared ?? 0, ascension) : best.highestAscensionCleared,
    bestWord: isNewBestWord ? stats.bestWord : best.bestWord,
    bestDamage: Math.max(best.bestDamage, stats.bestDamage),
    bestMult: Math.max(best.bestMult, stats.bestMultiplier),
    runs: best.runs + 1,
    wins: best.wins + Number(won),
  };
  return { isNewBestGrade, isNewBestTurns, isNewBestWord, seedRecord };
}

export function summarizeRunRecord(state, previous = null) {
  return extendSeedRecord(state, previous);
}

/** Call once on entering summary. Returns the summaryRecord for the UI to render. */
export function recordCompletedRun(state) {
  if (state.phase !== 'summary' || !state.outcome) return null;
  const key = state.stats;
  if (recordedRuns.has(key)) return recordedRuns.get(key);

  const records = loadRecords();
  const { seed, ascension, stats, outcome } = state;
  const summaryRecord = extendSeedRecord(state, records.bySeed[seed]);
  records.bySeed[seed] = summaryRecord.seedRecord;
  const { global } = records;
  if (outcome === 'victory') {
    global.highestAscensionCleared = Math.max(global.highestAscensionCleared ?? 0, ascension);
    global.totalVictories++;
  }
  global.topSpells = [...global.topSpells, ...stats.topSpells.map((spell) => ({ ...spell, seed, ascension }))]
    .sort((a, b) => b.damage - a.damage).slice(0, 5);
  global.recentRuns = [{ seed, ascension, outcome, grade: stats.grade, turns: stats.totalTurnsUsed, bestWord: stats.bestWord },
    ...global.recentRuns].slice(0, 10);
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(records));
  } catch {
    // A completed run remains usable if the browser denies writes.
  }
  recordedRuns.set(key, summaryRecord);
  return summaryRecord;
}
