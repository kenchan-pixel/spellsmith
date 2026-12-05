/**
 * End-of-run summary: grade seal, metrics, gauntlet ledger and relic build.
 */

import { getGradeTable } from './actions.js';
import { ascLabel, esc, mem, wardenImg } from './html.js';
import { relicIcon } from './icons.js';
import { pxText } from './pixel-sprites.js';

/** Grade bands from the engine turn-budget table. */
function gradeInfo(state) {
  const t = getGradeTable(state);
  return { total: t.total, text: t.thresholds.map((x) => `${x.grade} ≤ ${x.maxTurns}`).join(' · ') };
}

export function renderSummary(state) {
  const win = state.outcome === 'victory';
  const grade = state.stats.grade ?? (win ? 'B' : 'F');
  const rawRec = state.summaryRecord ?? {};
  const rec = grade === 'F' ? { ...rawRec, isNewBestGrade: false } : rawRec;
  const g = gradeInfo(state);
  mem.say = `${win ? 'Victory' : 'Defeated'}. Grade ${grade}. ${state.stats.totalTurnsUsed} of ${g.total} warden turns.`;
  const newRec = (on, label) => (on ? `<span class="new-rec">★ NEW ${label}</span>` : '');
  const last = state.bossRecords.length - 1;
  const ledger = state.bossRecords.map((r, i) => {
    const won = r.status === 'DEFEATED';
    const hpL = r.remainingHp ?? (i === last ? state.boss?.hp : null);
    const hpM = r.maxHp ?? (i === last ? state.boss?.maxHp : null);
    const tail = won ? `"${esc(r.killingWord)}" · ${r.killingDamage}` : `LAST "${esc(r.lastWord ?? r.killingWord ?? '—')}" · ${r.lastDamage ?? r.killingDamage ?? 0}${hpL != null ? ` · <em class="c-hp">HP LEFT ${hpL}/${hpM}</em>` : ''}`;
    return `<div class="ledger-row">${wardenImg(r)}<span>${won ? '<em class="c-pierce">✓</em>' : '<em class="c-hp">✕</em>'} ${r.roman ?? ''}. ${esc(r.name)}${r.isElite ? ' <em class="c-gold">ELITE</em>' : ''} <i class="dim">${r.turnsUsed}/${r.maxTurns}T</i></span><b>${tail}</b></div>`;
  }).join('');
  const build = state.relics.map((r) => {
    const n = state.stats.relicTriggers?.[r.id] ?? 0;
    const b = state.stats.relicDamageBonus?.[r.id] ?? 0;
    return `<div class="ledger-row">${relicIcon(r)}<span>${esc(r.name)}</span><b>${r.kind === 'util' && !b ? esc(r.badge) : `${n}× · ${b} HP`}</b></div>`;
  }).join('');
  return `<main class="screen summary">
    <div class="sum-hero panel ${win ? 'win' : 'loss'}">
      <div><h1>${pxText(win ? 'VICTORY' : 'DEFEATED', 7)}</h1>
        <p class="boss-sub">${win ? 'THE FORGE IS MASTERED' : `FELLED BY ${esc(state.boss?.name ?? 'THE WARDEN')}`} · SEED #${esc(state.seed)} · ${ascLabel(state.ascension ?? 0)} · ${state.embers ?? 0} EMBERS LEFT${state.stats.sparksUsed ? ` · SPARKS ${state.stats.sparksUsed}` : ''}</p>
        <p class="dim">GRADE: ${g.text} (warden turns; elites excluded)</p>
        <div class="recs">${newRec(rec.isNewBestGrade, 'BEST GRADE')}${newRec(rec.isNewBestTurns, 'FASTEST RUN')}${newRec(rec.isNewBestWord, 'BEST SPELL')}${rec.saved === false ? '<span class="dim">RECORDS UNAVAILABLE — BROWSER STORAGE BLOCKED</span>' : ''}</div>
      </div>
      <div class="seal g-${grade}" title="Run grade">${pxText(grade, 10)}${rec.isNewBestGrade ? '<span class="seal-new">NEW RECORD</span>' : ''}</div>
    </div>
    <section class="metrics">
      <div class="panel metric"><span>BEST SPELL</span><b>"${esc(state.stats.bestWord)}" ${state.stats.bestDamage}</b></div>
      <div class="panel metric"><span>WARDEN TURNS</span><b>${state.stats.totalTurnsUsed} / ${g.total}</b></div>
      <div class="panel metric"><span>WORDS FORGED</span><b>${state.stats.totalWordsCast}</b></div>
      <div class="panel metric"><span>PEAK MULT</span><b>×${state.stats.bestMultiplier}</b></div>
    </section>
    <section class="cols2">
      <div class="panel ledger"><div class="sec"><span>GAUNTLET LEDGER</span><span>${win ? 'FINISHING SPELL' : 'FINISHING / LAST SPELL'}</span></div>${ledger || '<div class="dim">—</div>'}</div>
      <div class="panel ledger"><div class="sec"><span>FINAL RELIC BUILD</span><span title="Extra boss HP removed by each relic, credited in a fixed relic order; overkill is not counted">TRIGGERS · BONUS HP REMOVED ⓘ</span></div>${build || '<div class="dim">—</div>'}</div>
    </section>
    <div class="sum-actions">
      <button type="button" class="btn" data-action="go-title">[T] TITLE</button>
      <button type="button" class="btn" data-action="replay-seed">[R] REPLAY #${esc(state.seed)}</button>
      <button type="button" class="btn cta burn" data-action="new-run">[ENTER] NEW RUN</button>
    </div>
  </main>`;
}
