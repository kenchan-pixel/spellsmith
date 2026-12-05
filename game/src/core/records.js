import { normalizeSeed } from './seeded-rng.js';
import { isEngineRunCompletion } from './game-engine.js';

// v3 = starter-kit (|K1) seed keys. v2 is read once as a fallback and never written, so an
// older build open in another tab cannot wipe or overwrite the v3 records.
const KEY = 'spellsmith_records_v3';
const LEGACY_KEY = 'spellsmith_records_v2';
const GRADE_RANK = 'FCBAS';
const recordedRuns = new WeakMap();
const MAX_SEEDS = 200;
const MAX_SPELLS = 10;
const MAX_RUNS = 20;
// '|K1' = starter-kit ruleset: seed bests from the old single fixed starter trio stay stored but no longer count.
const seedKey = (seed, ascension) => `${normalizeSeed(seed)}|A${ascension}|K1`;
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value) => Number.isSafeInteger(value) && value >= 0;
const level = (value) => Number.isSafeInteger(value) && value >= -1 && value <= 5;
const nullable = (check, value) => value === null || check(value);
const grade = (value) => typeof value === 'string' && value.length === 1 && GRADE_RANK.includes(value);
const word = (value) => typeof value === 'string' && /^(?:-|[A-Z]{3,9})$/.test(value);
const seed = (value) => typeof value === 'string' && /^[A-Z0-9-]{1,18}$/.test(value);
const validBest = (r) => isObject(r) && nullable(grade, r.bestGrade) && nullable(count, r.bestTurns)
  && nullable(level, r.highestAscensionCleared) && word(r.bestWord) && count(r.bestDamage)
  && count(r.bestMult) && r.bestMult >= 1 && count(r.runs) && count(r.wins) && r.wins <= r.runs;
const validSpell = (r) => isObject(r) && word(r.word) && count(r.damage) && seed(r.seed) && level(r.ascension);
const validRun = (r) => isObject(r) && seed(r.seed) && level(r.ascension) && grade(r.grade)
  && ['victory', 'defeat'].includes(r.outcome) && count(r.turns) && word(r.bestWord)
  && (r.sparksUsed === undefined || count(r.sparksUsed))
  && (r.sparked === undefined || typeof r.sparked === 'boolean');

function emptyRecords() {
  return { bySeed: {}, global: { highestAscensionCleared: null, topSpells: [], totalVictories: 0, recentRuns: [] } };
}

export function loadRecords() {
  try {
    const store = globalThis.localStorage;
    const data = JSON.parse(store?.getItem(KEY) ?? store?.getItem(LEGACY_KEY) ?? 'null');
    if (!isObject(data?.bySeed) || !isObject(data.global)) return emptyRecords();
    const { global } = data;
    if (!nullable(level, global.highestAscensionCleared) || !count(global.totalVictories)
      || !Array.isArray(global.topSpells) || !global.topSpells.every(validSpell)
      || !Array.isArray(global.recentRuns) || !global.recentRuns.every(validRun)) return emptyRecords();
    const entries = Object.entries(data.bySeed);
    if (!entries.every(([key, best]) => (/^[A-Z0-9-]{1,18}\|A(?:-1|[0-5])(?:\|K1)?$/.test(key) || seed(key)) && validBest(best))) {
      return emptyRecords();
    }
    // Legacy entries combined ascensions. Keep the aggregate under its recorded highest clear (pre-kit key, so it is kept but not shown as a K1 best).
    const bySeed = new Map();
    for (const [key, best] of entries) {
      if (seed(key)) bySeed.set(`${normalizeSeed(key)}|A${best.highestAscensionCleared ?? 0}`, best);
    }
    for (const [key, best] of entries) {
      if (!seed(key)) bySeed.set(key, best);
    }
    return { bySeed: Object.fromEntries([...bySeed].slice(-MAX_SEEDS)), global: {
      ...global, topSpells: global.topSpells.slice(0, MAX_SPELLS), recentRuns: global.recentRuns.slice(0, MAX_RUNS),
    } };
  } catch {
    // Storage may be unavailable in private browsing or a Node simulation.
  }
  return emptyRecords();
}

export function getSeedBest(seed, ascension = 0) {
  return loadRecords().bySeed[seedKey(seed, ascension)] ?? null;
}

export function getSeedBestAll(seed) {
  const { bySeed } = loadRecords();
  const best = {};
  for (let ascension = -1; ascension <= 5; ascension++) {
    const record = bySeed[seedKey(seed, ascension)];
    if (record) best[ascension] = record;
  }
  return best;
}

const bumpCleared = (prev, ascension) => (prev == null ? ascension : Math.max(prev, ascension));

function extendSeedRecord(state, previous) {
  const { stats, ascension } = state;
  const won = state.outcome === 'victory';
  const sparksUsed = stats.sparksUsed ?? 0;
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
    highestAscensionCleared: won ? bumpCleared(best.highestAscensionCleared, ascension) : best.highestAscensionCleared,
    bestWord: isNewBestWord ? stats.bestWord : best.bestWord,
    bestDamage: Math.max(best.bestDamage, stats.bestDamage),
    bestMult: Math.max(best.bestMult, stats.bestMultiplier),
    runs: best.runs + 1,
    wins: best.wins + Number(won),
    lastSparksUsed: sparksUsed,
    sparked: sparksUsed > 0,
  };
  return { isNewBestGrade, isNewBestTurns, isNewBestWord, sparksUsed, sparked: sparksUsed > 0, seedRecord };
}

export function summarizeRunRecord(state, previous = null) {
  return {
    ...extendSeedRecord(state, previous), saved: null,
    isNewBestGrade: false, isNewBestTurns: false, isNewBestWord: false,
  };
}

/** Persists only during the engine's summary transition. Direct calls return a read-only summary. */
export function recordCompletedRun(state) {
  if (state.phase !== 'summary' || !state.outcome) return null;
  if (recordedRuns.has(state)) return recordedRuns.get(state);
  if (!isEngineRunCompletion(state)) return summarizeRunRecord(state);

  const records = loadRecords();
  const { seed, ascension, stats, outcome } = state;
  const sparksUsed = stats.sparksUsed ?? 0;
  const key = seedKey(seed, ascension);
  const previous = records.bySeed[key];
  const summaryRecord = { ...extendSeedRecord(state, previous), saved: true };
  delete records.bySeed[key];
  records.bySeed[key] = summaryRecord.seedRecord;
  const seedKeys = Object.keys(records.bySeed);
  for (const oldest of seedKeys.slice(0, Math.max(0, seedKeys.length - MAX_SEEDS))) delete records.bySeed[oldest];
  const { global } = records;
  if (outcome === 'victory') {
    global.highestAscensionCleared = bumpCleared(global.highestAscensionCleared, ascension);
    global.totalVictories++;
  }
  global.topSpells = [...global.topSpells, ...stats.topSpells.map((spell) => ({ ...spell, seed, ascension }))]
    .sort((a, b) => b.damage - a.damage).slice(0, MAX_SPELLS);
  global.recentRuns = [{
    seed, ascension, outcome, grade: stats.grade, turns: stats.totalTurnsUsed,
    bestWord: stats.bestWord, sparksUsed, sparked: sparksUsed > 0,
  }, ...global.recentRuns].slice(0, MAX_RUNS);
  let result = summaryRecord;
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    result = { ...summarizeRunRecord(state, previous), saved: false };
  }
  recordedRuns.set(state, result);
  return result;
}
