/**
 * Codex modal: rules, relic catalogue, Warden values per ascension, records and the controls table.
 */

import { ELITES } from '../data/elites.js';
import { RELIC_CATALOG } from '../data/relics.js';
import { getWardenPreview, loadRecords } from './actions.js';
import { ascLabel, esc, wardenImg } from './html.js';
import { relicIcon } from './icons.js';
import { pxText } from './pixel-sprites.js';

function renderRecordsTab() {
  const rec = loadRecords();
  if (!rec) return '<p class="dim">Records will appear here after your first completed run.</p>';
  const g = rec.global ?? {};
  const top = (g.topSpells ?? []).slice(0, 5);
  const recent = (g.recentRuns ?? []).slice(0, 6);
  return `<div class="modal-grid">
    <div class="mblock"><h4>GLOBAL LEDGER</h4><p>Highest Ascension cleared: <b>${Number.isInteger(g.highestAscensionCleared) ? ascLabel(g.highestAscensionCleared) : '—'}</b><br>Total victories: <b>${g.totalVictories ?? 0}</b></p></div>
    <div class="mblock"><h4>TOP SPELLS</h4>${top.length ? top.map((s, i) => `<div class="ledger-row"><span>${i + 1}. "${esc(s.word)}"</span><b>${s.damage} DMG · ${ascLabel(s.ascension ?? 0)}</b></div>`).join('') : '<p class="dim">None yet</p>'}</div>
    <div class="mblock wide"><h4>RECENT RUNS</h4>${recent.length ? recent.map((r) => `<div class="ledger-row"><span>#${esc(r.seed)} · ${ascLabel(r.ascension ?? 0)}</span><b>${r.outcome === 'victory' ? `${esc(r.grade ?? '-')} · ${r.turns ?? '-'}T${r.sparksUsed ? ` · ${r.sparksUsed}⚡` : ''}` : `LOSS · BEST "${esc(r.bestWord ?? '—')}"`}</b></div>`).join('') : '<p class="dim">None yet</p>'}</div>
  </div>`;
}

const CONTROLS = [
  ['A–Z / click tile', 'Forge letter onto the anvil'], ['1–9', 'Forge rack slot (menus: pick option)'], ['BACKSPACE', 'Return last letter'],
  ['ENTER', 'Cast spell (0 DMG: press twice) · on a focused button: activate it'], ['SPACE', 'Shuffle rack'], ['TAB (nothing focused) / right-click', 'Reforge mode / mark tile (otherwise Tab moves focus)'],
  ['ESC', 'Clear anvil · cancel reforge · unfocus · close dialog'], ['0', 'Scrap turn: −1 turn, 0 DMG'], ['/', 'Forge Spark hint: clue, then load onto anvil'], ['← → ↑ ↓', 'Move between cards / Codex tabs'],
  ['R / L', 'Shop: reroll / leave'], ['?', 'Open / close Codex'],
];

export function renderCodex(flags, state) {
  if (!flags.showRules) return '';
  const tab = flags.codexTab ?? 'rules';
  const relics = Object.values(RELIC_CATALOG);
  const asc = state.ascension ?? 0;
  const TABS = { rules: 'RULES', relics: `RELICS (${relics.length})`, wardens: 'WARDENS', records: 'RECORDS' };
  const body = tab === 'records'
    ? renderRecordsTab()
    : tab === 'relics'
      ? `<div class="codex-list">${relics.map((r) => `<div class="cx-row r-${r.rarity}">${relicIcon(r)}<div><b>${esc(r.name)}</b> <span class="chip rar">${esc(r.badge)}</span> <span class="dim">${esc(r.rarity.toUpperCase())}</span><p>${esc(r.ruleShort)}${r.exampleWord ? ` <i>e.g. ${esc(r.exampleWord)}${r.exampleNote ? ` · ${esc(r.exampleNote)}` : ''}</i>` : ''}</p></div></div>`).join('')}</div>`
      : tab === 'wardens'
        ? `<div class="codex-list"><p class="c-gold">VALUES AT ${ascLabel(asc)}</p>${getWardenPreview(asc).map((b) => `<div class="cx-row">${wardenImg(b)}<div><b>${b.roman}. ${esc(b.name)}</b> <span class="dim">${b.maxHp} HP · ${b.turns} TURNS${b.baseShield ? ` · ${b.baseShield} SHIELD` : ''}</span>${b.passive ? `<p><b class="c-gold">${esc(b.passive.label)}:</b> ${esc(b.passive.text)}</p>` : ''}<p class="cx-sched">${b.track.map((t) => `<span title="${esc(t.detail ?? '')}">T${t.turn} ${esc(t.label)}</span>`).join('')}</p></div></div>`).join('')}<p class="c-gold">ELITES · 4 TURNS · A LOSS ENDS THE RUN</p>${ELITES.map((e) => `<div class="cx-row">${wardenImg(e)}<div><b>${esc(e.name)}</b> <span class="dim">BASE ${(e.hpByCrossroads ?? []).filter(Boolean).join('/')} HP</span><p><b class="c-gold">${esc(e.passiveTitle)}:</b> ${esc(e.passiveText)}</p></div></div>`).join('')}<p class="dim">Change difficulty / Ascension on the title screen to see other values.</p></div>`
        : `<div class="modal-grid">
        <div class="mblock"><h4>CORE FORMULA &amp; PIERCE</h4><p>Final DMG = (Letter Sum + Σ +ADD) × Π ×MULT − Shield. Shields reset each turn. A word at least as long as the turn's <b class="c-pierce">PIERCE</b> length ignores all Shield. Seer's Eye: ${esc(RELIC_CATALOG.seer_eye?.ruleShort ?? '')}</p></div>
        <div class="mblock"><h4>TILE STATES &amp; SPARK</h4><p><b class="c-rust">RUST</b> = 1 pt · <b class="c-hex">HEX</b> disables ×MULT · <b class="c-lock">LOCK</b> is blocked · <b class="c-ember">TEMPERED</b> held ≥1 turn. <b class="c-gold">[/] FORGE SPARK</b> gives a common word clue (3× STORY, 1× A0–A2). <b class="c-rust">[0] SCRAP</b> spends 1 turn for 0 DMG. <b class="c-frost">REFORGE</b> is free. Lexicon notices: data/WORDLIST-NOTICES.txt.</p></div>
        <div class="mblock"><h4>ROUTE &amp; EMBERS</h4><p>Between Wardens pick 1 of 3 paths: <b>Elite</b> (risky, 3-relic draft with ≥1 rare+, not graded; a loss ends the run), <b>Peddler</b> (buy / sell / gild), <b>Hearth</b> (free boon) or <b>Shrine</b> (gamble). Fast kills &amp; overkill earn Embers.</p></div>
        <div class="mblock"><h4>CONTROLS</h4><table class="keys">${CONTROLS.map(([k, t]) => `<tr><th>${esc(k)}</th><td>${esc(t)}</td></tr>`).join('')}</table><button type="button" class="btn sm" data-action="replay-tutorial">REPLAY TUTORIAL</button></div>
      </div>`;
  return `<div class="modal-back" data-action="close-rules">
    <div class="modal panel" role="dialog" aria-modal="true" aria-label="Codex">
      <div class="modal-head">${pxText('CODEX', 3)}
        <div class="tabs" role="tablist" aria-label="Codex sections">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" id="cx-tab-${k}" aria-controls="cx-panel" aria-selected="${tab === k}" tabindex="${tab === k ? 0 : -1}" class="btn sm ${tab === k ? 'on' : ''}" data-action="codex-tab" data-tab="${k}">${v}</button>`).join('')}</div>
        <button type="button" class="btn sm" data-action="close-rules">[ESC] CLOSE</button></div>
      <div class="modal-body" id="cx-panel" role="tabpanel" aria-labelledby="cx-tab-${tab}" tabindex="0">${body}</div>
    </div>
  </div>`;
}
