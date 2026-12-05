/**
 * Renders all SPELLSMITH views into #app in a code-generated pixel-RPG style.
 */

import { BOSS_GAUNTLET } from '../data/bosses.js';
import { RELIC_CATALOG } from '../data/relics.js';
import { getLexiconCount } from '../lexicon/lexicon.js';
import { evaluateCurrentAnvil, getSeedBest, hasAnyPlayableWord, loadRecords, predictKeptHazardTargets, recordCompletedRun } from './actions.js';
import { pxIcon } from './icons.js';
import { anvilURL, getTitleStage, getWardenView, pxText, spriteURL } from './pixel-sprites.js';
import { renderMap, renderRelicReplace, renderRest, renderShop, renderShrine } from './screens.js';
import { renderTutorial, tutorialStep } from './tutorial.js';

export const esc = (t) => String(t ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
export const kc = (k) => `<span class="keycap">${k}</span>`;
export const tilePts = (t) => (t.rusted ? 1 : t.basePoints + (t.bonusPoints ?? 0));
const RARITY_COST = { common: 30, rare: 50, legendary: 75 };
export const sellValue = (r) => r.sellValue ?? Math.floor((RARITY_COST[r.rarity] ?? 30) / 2);

export const ASCENSIONS = [
  ['APPRENTICE', 'Standard rules · 15 starting Embers'],
  ['IRONCLAD', 'Wardens & Elites +15% max HP'],
  ['LEAN FORGE', 'Start with 0 Embers · Shop prices +20%'],
  ['HEAVY BASTION', 'Wardens +2 Shield on shielded turns'],
  ['CURSED CRUCIBLE', 'Every battle starts with 1 tile Rusted / Hexed'],
  ['GRANDMASTER', 'Acts III–V lose 1 turn · 25-turn budget'],
];

const mem = { phaseKey: '', turnKey: '', anvilLen: 0, hpKey: '', hp: 0, summaryRec: null, summaryKey: '' };

function emberPill(state) {
  return `<span class="embers" title="Embers (currency)">${pxIcon('flame', 20)}<b>${state.embers ?? 0}</b></span>`;
}

function renderHeader(state, audio) {
  const visited = state.routeMap?.visited ?? [];
  const steps =
    state.phase === 'title'
      ? `<span class="tagline">OFFLINE LEXICON · ${getLexiconCount(state.lexicon).toLocaleString('en-US')} WORDS</span>`
      : `<nav class="stepper" aria-label="Warden progression">${BOSS_GAUNTLET.map((b, i) => {
          const cleared = state.bossRecords.some((r) => r.act === b.act && r.status === 'DEFEATED');
          const cur = state.actIndex === i && !cleared;
          const v = visited.find((x) => x.crossroadsIndex === i);
          const link = i < BOSS_GAUNTLET.length - 1 ? `<i class="trail ${cleared ? 'lit' : ''}">${v ? pxIcon(v.kind, 16) : ''}</i>` : '';
          return `<span class="step ${cleared ? 'done' : cur ? 'cur' : ''}" title="${esc(b.name)}">${pxIcon('fort', 20)}${b.roman}</span>${link}`;
        }).join('')}</nav>`;
  const asc = state.ascension ?? 0;
  return `<header class="topbar">
    <div class="brand">${pxIcon('flame', 20)}${pxText('SPELLSMITH', 2)}</div>
    ${steps}
    <div class="top-right">
      ${state.phase !== 'title' ? `${emberPill(state)}<span class="pill asc" title="${ASCENSIONS[asc]?.[0] ?? ''}">A${asc}</span>` : ''}
      <span class="pill seed">#${esc(state.seed)}</span>
      <button type="button" class="btn sm" data-action="toggle-rules">[?] CODEX</button>
      <button type="button" class="btn sm" data-action="toggle-sfx">${audio.isMuted() ? 'SFX OFF' : 'SFX ON'}</button>
      <button type="button" class="btn sm" data-action="restart-seed" title="New random run">NEW</button>
    </div>
  </header>`;
}

const HINTS = {
  title: [['ENTER', 'Start run'], ['← →', 'Ascension'], ['?', 'Codex & records']],
  draft: [['1 2 3', 'Pick relic'], ['?', 'Codex']],
  map: [['1 2 3', 'Select path'], ['ENTER', 'Travel'], ['?', 'Codex']],
  shop: [['1-4', 'Select ware'], ['ENTER', 'Buy'], ['R', 'Reroll'], ['ESC', 'Leave']],
  rest: [['1 2 3', 'Select boon'], ['ENTER', 'Confirm']],
  shrine: [['1 2 3', 'Select rite'], ['ENTER', 'Confirm'], ['ESC', 'Back']],
  summary: [['ENTER', 'New seed'], ['R', 'Replay seed'], ['T', 'Title']],
  battle: [['A-Z', 'Forge'], ['BKSP', 'Undo'], ['ENTER', 'Cast'], ['SPACE', 'Shuffle'], ['TAB/R-CLICK', 'Reforge'], ['1-9', 'Rack slot'], ['0', 'Scrap'], ['ESC', 'Clear']],
};
function renderFooter(phase) {
  return `<footer class="footbar">${(HINTS[phase] ?? HINTS.battle).map(([k, t]) => `<span>${kc(k)} ${t}</span>`).join('')}<span class="dim">100% offline</span></footer>`;
}

// ---------------- Title ----------------
function renderTitle(state) {
  const asc = state.ascension ?? 0;
  const pb = getSeedBest(state.seed);
  const rec = loadRecords();
  const crownTo = rec?.global?.highestAscension ?? rec?.global?.highestAscensionCleared ?? -1;
  const pbHtml = pb && (pb.runs ?? 0) > 0
    ? `<div class="pb-ribbon">${pxIcon('star', 20)}<b>SEED BEST</b> GRADE ${esc(pb.bestGrade ?? '-')} · ${pb.bestTurns ?? '-'} TURNS · "${esc(pb.bestWord ?? '-')}" ${pb.bestDamage ?? 0} DMG${pb.highestAscensionCleared >= 0 ? ` · A${pb.highestAscensionCleared} CLEARED` : ''}</div>`
    : `<div class="pb-ribbon dim">${pxIcon('star', 20)}NO RECORD ON THIS SEED YET — FORGE THE FIRST</div>`;
  return `<main class="screen title-screen">
    <div class="title-stage"><div class="title-slot"></div>
      <h1 class="wordmark" aria-label="SPELLSMITH">${pxText('SPELLSMITH', 9)}</h1>
      <p class="subtitle">A tactical word-forging roguelike · forge words · stack relics · pierce the Wardens</p>
    </div>
    <section class="pillars">
      <article class="panel"><b>${pxIcon('hammer', 20)} FORGE &amp; HOLD</b><p>Build 3–9 letter words from 9 runestones. Unused tiles <em>stay in hand</em> — tempered for later.</p></article>
      <article class="panel"><b>${pxIcon('gem', 20)} LIVE FORMULA</b><p>(Letters + <em>+ADD</em>) × <em>×MULT</em> − Shield. Words of 5+ letters <em>PIERCE</em>.</p></article>
      <article class="panel"><b>${pxIcon('eye', 20)} READ THREATS</b><p>Wardens telegraph <em class="c-rust">RUST</em>, <em class="c-lock">LOCK</em> and <em class="c-hex">HEX</em>. Reforge bad tiles free.</p></article>
    </section>
    <section class="panel asc-bar" aria-label="Ascension">
      <span class="lbl">ASCENSION</span>
      <div class="asc-btns">${ASCENSIONS.map((_, i) => `<button type="button" class="asc-btn ${i === asc ? 'on' : ''}" data-action="set-asc" data-asc="${i}" aria-pressed="${i === asc}">${i <= crownTo ? '<i class="crown"></i>' : ''}A${i}</button>`).join('')}</div>
      <span class="asc-desc"><b>${ASCENSIONS[asc][0]}</b> ${ASCENSIONS[asc][1]}${asc > 1 ? ' + all below' : asc === 1 ? '' : ''}</span>
    </section>
    <section class="seed-row">
      <label class="lbl" for="seed-input">SEED</label>
      <input id="seed-input" class="seed-input" type="text" maxlength="18" value="${esc(state.seed)}" spellcheck="false">
      <button type="button" class="btn" data-action="random-seed">RANDOM</button>
      <button type="button" class="btn" data-action="daily-seed">DAILY</button>
      ${pbHtml}
    </section>
    <button type="button" class="btn cta burn" data-action="enter-forge">[ENTER] ENTER THE FORGE</button>
  </main>`;
}

// ---------------- Draft ----------------
export function relicCard(relic, idx, { owned = [], action = 'pick-relic', extra = '', key = idx + 1, fk } = {}) {
  const synergy = owned.some((o) => o.tag === relic.tag);
  const rar = relic.rarity ?? 'common';
  return `<button type="button" class="card relic-card r-${rar}" data-action="${action}" data-relic-id="${esc(relic.id)}" ${fk ? `data-fk="${fk}"` : ''} ${extra}>
    <div class="node-ico">${pxIcon(relic.icon, 60)}<span class="badge k-${relic.kind}">${esc(relic.badge)}</span></div>
    <div class="card-name">${esc(relic.name)}</div>
    <div class="chips"><span class="chip rar">${rar.toUpperCase()}</span><span class="chip">${esc(relic.tag)}</span>${synergy ? '<span class="chip syn">★ SYNERGY</span>' : ''}</div>
    <p class="card-rule">${esc(relic.ruleShort)}</p>
    ${relic.exampleNote ? `<p class="card-ex">e.g. ${esc(relic.exampleNote)}</p>` : ''}
    <div class="card-cue"><span>${action === 'pick-relic' ? 'EQUIP' : action === 'noop' ? 'NEW RELIC' : 'OFFER'}</span>${kc(key)}</div>
  </button>`;
}

function renderDraft(state) {
  const max = state.maxRelicSlots ?? 3;
  return `<main class="screen draft-screen">
    <div class="screen-head">${pxText(state.draftTitle ?? 'CHOOSE A RELIC', 4)}<span class="pill">${state.relics.length} / ${max} RELIC SLOTS</span></div>
    <p class="banner">${esc(state.draftSubtitle ?? '')}</p>
    <section class="cards3">${(state.draftOffers ?? []).map((r, i) => relicCard(r, i, { owned: state.relics })).join('')}</section>
    <div class="owned-strip"><span class="lbl">OWNED</span>${state.relics.length ? state.relics.map((r) => `<span class="chip">${pxIcon(r.icon, 20)}${esc(r.name)}</span>`).join('') : '<span class="dim">NONE YET — CHOOSE A STARTER</span>'}</div>
  </main>`;
}

// ---------------- Battle ----------------
function renderArena(state, ev) {
  const { boss, turn } = state;
  const rules = ev.turnRules;
  const hpPct = (boss.hp / boss.maxHp) * 100;
  const prev = ev.valid ? Math.min(boss.hp, ev.finalDamage) : 0;
  const afterPct = Math.max(0, ((boss.hp - prev) / boss.maxHp) * 100);
  const hpKey = `${state.actIndex}|${boss.id}|${boss.isElite ? 1 : 0}`;
  let trail = '';
  if (mem.hpKey === hpKey && mem.hp > boss.hp) {
    trail = `<div class="hp-trail" style="width:${((mem.hp / boss.maxHp) * 100).toFixed(1)}%;--to:${hpPct.toFixed(1)}%"></div>`;
  }
  mem.hpKey = hpKey;
  mem.hp = boss.hp;
  const shCls = rules.shield === 0 ? 'none' : ev.pierced ? 'pierced' : '';
  const shTxt = rules.shield === 0 ? 'NO SHIELD' : ev.pierced ? `PIERCED · ${rules.shield} IGNORED` : `SHIELD ${rules.shield} · ${rules.pierceMinLen}+ PIERCES`;
  const track = Array.from({ length: boss.turns }, (_, i) => {
    const t = i + 1;
    const cls = t < turn ? 'past' : t === turn ? 'cur' : '';
    return `<div class="tstep ${cls}"><b>T${t}</b>${esc(boss.schedule?.[t]?.trackLabel ?? '')}</div>`;
  }).join('');
  return `<section class="panel arena ${boss.isElite ? 'elite' : ''}" aria-label="Warden">
    <div class="stage-frame"><div class="warden-slot"></div>${boss.isElite ? '<div class="elite-tag">ELITE</div>' : `<div class="act-tag">ACT ${boss.roman ?? ''}</div>`}</div>
    <div class="arena-info">
      <div class="boss-head">
        <div><h1 class="boss-name">${pxText(boss.name, 3)}</h1><div class="boss-sub">${esc(boss.subtitle ?? '')}</div></div>
        <div class="turn-pill ${turn >= boss.turns ? 'urgent' : ''}">TURN ${turn}/${boss.turns}${turn === boss.turns ? ' · FINAL' : ''}</div>
      </div>
      ${boss.isElite ? `<div class="elite-banner">${pxIcon('skull', 20)} ELITE — DOESN'T COUNT TOWARD GRADE · WIN FOR EMBERS + RARE RELIC</div>` : ''}
      <div class="track">${track}</div>
      <div class="hp-row">
        <div class="hp-bar"><div class="hp-fill" style="width:${afterPct.toFixed(1)}%"></div>${trail}<div class="hp-prev" style="left:${afterPct.toFixed(1)}%;width:${(hpPct - afterPct).toFixed(1)}%"></div>
          <div class="hp-text"><span>HP ${boss.hp}/${boss.maxHp}${prev > 0 ? ` → ${boss.hp - prev}` : ''}</span>${ev.valid && ev.isLethal ? `<span class="lethal">LETHAL −${ev.finalDamage}</span>` : prev > 0 ? `<span>−${ev.finalDamage}</span>` : ''}</div>
        </div>
        <div class="shield ${shCls}">${shTxt}</div>
      </div>
      <div class="intel-row">
        <div class="intel ${ev.pierced ? 'countered' : ''}"><b>ACTIVE · ${esc(rules.activeRuleBadge)}${ev.pierced ? ' <em class="c-pierce">✓ COUNTERED</em>' : ''}</b><p>${esc(rules.activeRuleDetail)}</p></div>
        <div class="intel ${rules.nextTurnSeverity ?? ''}"><b>⚠ ${esc(rules.nextTurnTitle)}</b><p>${esc(rules.nextTurnBody)}</p></div>
      </div>
    </div>
  </section>`;
}

function renderSide(state, ev) {
  const add = new Map(ev.additives.map((a) => [a.id, a]));
  const mult = new Map(ev.multipliers.map((m) => [m.id, m]));
  const sup = new Map(ev.suppressedMultipliers.map((m) => [m.id, m]));
  const max = state.maxRelicSlots ?? 3;
  const rows = Array.from({ length: max }, (_, i) => {
    const r = state.relics[i];
    if (!r) return `<div class="relic-row empty">+ EMPTY SLOT ${i + 1}</div>`;
    const a = add.get(r.id);
    const m = mult.get(r.id);
    const h = sup.get(r.id);
    const pill = a ? `+${a.amount}` : m ? `×${m.factor}` : h ? `×${h.factor} HEX` : r.badge;
    return `<div class="relic-row r-${r.rarity ?? 'common'} ${h ? 'hexed' : a || m ? 'lit' : ''}" data-relic-id="${esc(r.id)}" title="${esc(r.ruleShort)}">${pxIcon(r.icon, 20)}<div class="rr-txt"><b>${esc(r.name)}</b><span>${esc(r.ruleShort)}</span></div><span class="rr-pill">${esc(pill)}</span></div>`;
  }).join('');
  const log = state.forgeLog.length
    ? state.forgeLog.slice(0, 2).map((it) => {
        const tag = it.pierced ? '<em class="c-pierce">PIERCE</em>' : it.hexSuppressed ? '<em class="c-hex">HEXED</em>' : it.shieldBlocked > 0 ? `(${it.shieldBlocked} SHD)` : '';
        return `<div class="log-item"><span>T${it.turn} "${esc(it.word)}" ${tag}</span><b>${it.damage} DMG · ${it.hpBefore}→${it.hpAfter}</b></div>`;
      }).join('')
    : '<div class="log-item dim"><span>No spells cast in this fight yet</span></div>';
  return `<aside class="panel side" aria-label="Relics and forge log">
    <div class="sec"><span>RELICS ${state.relics.length}/${max}</span><span>+ADD THEN ×MULT</span></div>
    <div class="relic-list n${max}">${rows}</div>
    <div class="sec"><span>FORGE LOG</span></div>
    ${log}
  </aside>`;
}

function tileHtml(tile, { cls = '', attrs = '', idx = null, pred = null, affix = null, scale = 6, pop = false } = {}) {
  const st = tile.locked ? 'lock' : tile.rusted ? 'rust' : tile.hexed ? 'hex' : '';
  const held = (tile.turnsHeld ?? 0) >= 1 && !st;
  const gild = (tile.bonusPoints ?? 0) > 0;
  return `<button type="button" class="tile t${tile.tier} ${st} ${held ? 'held' : ''} ${pop ? 'pop' : ''} ${cls}" ${attrs}>
    ${idx !== null ? `<span class="t-idx">${idx}</span>` : ''}
    ${st ? `<span class="t-state">${st.toUpperCase()}</span>` : held ? '<i class="t-flame" title="Tempered"></i>' : ''}
    ${pxText(tile.letter, scale, 't-let')}
    <span class="t-pts ${gild ? 'gild' : ''}">${tilePts(tile)}</span>
    ${pred ? `<span class="t-pred p-${String(pred).toLowerCase()}">WILL ${pred.toUpperCase()}</span>` : ''}
    ${affix ? `<span class="t-affix">${esc(affix)}</span>` : ''}
  </button>`;
}

function renderAnvil(state, ev) {
  const { analysis, turnRules } = ev;
  const tiles = state.anvilRackIndices.map((i) => state.hand[i]).filter(Boolean);
  const grew = tiles.length > mem.anvilLen;
  mem.anvilLen = tiles.length;
  const tilesHtml = tiles.length
    ? tiles.map((t, pos) => {
        const inP = analysis.prefixMatch && pos >= analysis.prefixMatch.start && pos < analysis.prefixMatch.end;
        const inS = analysis.suffixMatch && pos >= analysis.suffixMatch.start && pos < analysis.suffixMatch.end;
        return tileHtml(t, { attrs: `data-action="unforge-pos" data-pos="${pos}" title="Return to rack"`, affix: inP ? analysis.prefixMatch.affix : inS ? analysis.suffixMatch.affix : null, scale: 4, pop: grew && pos === tiles.length - 1, cls: 'sm' });
      }).join('')
    : `<div class="anvil-empty">${state.reforgeMode ? `REFORGE: PICK 1–${state.reforgeSwapLimit} RACK TILES TO SWAP` : 'CLICK RACK TILES OR TYPE A–Z TO FORGE A WORD'}</div>`;

  let stCls = '';
  let stTxt = 'EMPTY ANVIL';
  if (state.feedback && !tiles.length) [stCls, stTxt] = [state.feedback.kind, state.feedback.text];
  else if (ev.valid) [stCls, stTxt] = ['valid', ev.isLethal ? '☠ LETHAL SPELL' : '✓ VALID SPELL'];
  else if (tiles.length) [stCls, stTxt] = [ev.reasonCode === 'LOCKED_TILE' ? 'frost' : 'error', ev.reasonCode === 'NOT_IN_LEXICON' ? '✕ NOT IN DICTIONARY' : ev.reasonCode === 'LOCKED_TILE' ? 'LOCKED TILE' : 'NEED 3+ LETTERS'];

  let strip;
  if (state.feedback && (!tiles.length || state.feedback.kind === 'frost' || state.confirmZeroCast)) {
    strip = `<div class="formula ${state.feedback.kind === 'frost' ? 'frost' : state.feedback.kind === 'error' ? 'invalid' : ''}">${esc(state.feedback.text)}</div>`;
  } else if (!ev.valid) {
    strip = `<div class="formula ${ev.reasonCode === 'NOT_IN_LEXICON' ? 'invalid' : ev.reasonCode === 'LOCKED_TILE' ? 'frost' : ''}">${esc(ev.reasonText)}</div>`;
  } else {
    const p = [`<span class="f base">LETTERS ${ev.base}</span>`];
    for (const a of ev.additives) p.push(`<span class="f add">+${a.amount} ${esc(a.name)}</span>`);
    for (const m of ev.multipliers) p.push(`<span class="f mult">×${m.factor} ${esc(m.name)}</span>`);
    for (const s of ev.suppressedMultipliers) p.push(`<span class="f hexed"><s>×${s.factor}</s> ${esc(s.name)} HEXED</span>`);
    for (const w of ev.warnings ?? []) p.push(`<span class="f warn">${esc(typeof w === 'string' ? w : w.text ?? w.label ?? '')}</span>`);
    if (ev.bossRuleNote) p.push(`<span class="f hexed">${esc(ev.bossRuleNote)}</span>`);
    if (ev.pierced) p.push(`<span class="f pierce">⚡ PIERCE −0 SHIELD</span>`);
    else if (ev.effectiveShield > 0) p.push(`<span class="f">−${ev.effectiveShield} SHIELD</span>`);
    p.push(`<span class="f total">= ${ev.finalDamage} DMG${ev.isLethal ? ' ☠' : ''}</span>`);
    strip = `<div class="formula">${p.join('<i class="op"></i>')}</div>`;
  }
  const left = tiles.length ? `${tiles.length} LETTERS${ev.pierced ? ' · ⚡ PIERCE' : ''}` : `MIN 3 · ${turnRules.pierceMinLen > 0 ? `${turnRules.pierceMinLen}+ PIERCE` : 'DIRECT STRIKE'}`;
  return `<section class="panel anvil-panel" aria-label="Spell anvil">
    <div class="anvil-row">
      <div class="anvil-meta"><img class="anvil-ico" src="${anvilURL(2)}" alt="" width="48" height="24"><span>SPELL ANVIL</span><b>${left}</b></div>
      <div class="anvil-tiles">${tilesHtml}</div>
      <div class="status ${stCls}">${esc(stTxt)}</div>
    </div>
    ${strip}
  </section>`;
}

function renderRack(state, ev, fresh) {
  const used = new Set(state.anvilRackIndices);
  const pred = predictKeptHazardTargets(state);
  const kept = state.hand.filter((t, i) => t && !used.has(i)).map((t) => `${t.letter}${tilePts(t)}`);
  const tiles = state.hand.map((t, i) => {
    if (!t) return '<div class="tile ghost"></div>';
    const k = pred?.get?.(i);
    if (used.has(i)) return tileHtml(t, { cls: 'ghost', attrs: `data-action="forge-rack" data-index="${i}" title="In anvil — click to return"`, idx: i + 1 });
    return tileHtml(t, { cls: `${state.reforgeSelected.includes(i) ? 'pick' : ''} ${fresh && t.justDrawn ? 'drawn' : ''}`, attrs: `data-action="forge-rack" data-index="${i}" style="--d:${i * 25}ms"`, idx: i + 1, pred: k });
  }).join('');
  const canCast = !state.reforgeMode && ev.valid;
  const cta = state.reforgeMode
    ? `[ENTER] CONFIRM REFORGE (${state.reforgeSelected.length}/${state.reforgeSwapLimit})`
    : ev.valid ? `[ENTER] ${ev.isLethal ? '☠ LETHAL STRIKE' : 'CAST'} · ${ev.finalDamage} DMG` : '[ENTER] CAST SPELL';
  const scrap = state.reforgesLeft === 0 || !hasAnyPlayableWord(state);
  return `<section class="panel rack-panel" aria-label="Forge hand">
    <div class="sec"><span>FORGE HAND · UNUSED TILES CARRY OVER</span><span class="held-sum">HELD NEXT TURN: ${kept.length ? kept.join(' · ') : 'NONE (FULL REDRAW)'}</span><span>BAG ${state.bag.length}</span></div>
    <div class="rack">${tiles}</div>
    <div class="rack-actions">
      <button type="button" class="btn" data-action="shuffle">[SPACE] SHUFFLE</button>
      <button type="button" class="btn" data-action="clear">[ESC] CLEAR</button>
      <button type="button" class="btn reforge ${state.reforgeMode ? 'on' : ''}" data-action="toggle-reforge" ${state.reforgesLeft <= 0 && !state.reforgeMode ? 'disabled' : ''}>[TAB] REFORGE ${state.reforgesLeft}/${state.reforgesMax}</button>
      ${scrap ? '<button type="button" class="btn warn" data-action="scrap-turn" title="Discard tiles, advance turn">[0] SCRAP TURN</button>' : ''}
      <button type="button" class="btn cta ${canCast && ev.isLethal ? 'lethal' : !canCast && !state.reforgeMode ? 'off' : ''}" data-action="${state.reforgeMode ? 'confirm-reforge' : 'cast-word'}" ${state.reforgeMode && !state.reforgeSelected.length ? 'disabled' : ''}>${esc(cta)}</button>
    </div>
  </section>`;
}

function renderBattle(state) {
  const ev = evaluateCurrentAnvil(state);
  const turnKey = `${state.actIndex}|${state.boss.id}|${state.boss.isElite ? 1 : 0}|${state.turn}`;
  const fresh = turnKey !== mem.turnKey;
  mem.turnKey = turnKey;
  if (fresh) mem.anvilLen = 0;
  return `<main class="screen battle ${state.reforgeMode ? 'reforging' : ''}">
    <div class="top-row">${renderArena(state, ev)}${renderSide(state, ev)}</div>
    ${renderAnvil(state, ev)}
    ${renderRack(state, ev, fresh)}
    ${renderTutorial(tutorialStep(state, ev))}
  </main>`;
}

// ---------------- Summary ----------------
function gradeInfo(state) {
  const total = BOSS_GAUNTLET.reduce((n, b) => n + b.turns, 0);
  const th = state.gradeThresholds ?? (BOSS_GAUNTLET.length >= 5 ? { S: 17, A: 21, B: 25 } : { S: 11, A: 13, B: 15 });
  return { total, text: `S ≤ ${th.S} · A ≤ ${th.A} · B ≤ ${th.B} · C ≤ ${total}` };
}

function renderSummary(state) {
  const win = state.outcome === 'victory';
  const grade = state.stats.grade ?? (win ? 'B' : 'F');
  const key = `${state.seed}|${state.ascension}|${state.stats.totalTurnsUsed}|${state.bossRecords.length}|${state.outcome}`;
  if (!state.summaryRecord && mem.summaryKey !== key) {
    mem.summaryKey = key;
    mem.summaryRec = recordCompletedRun(state);
  }
  const rawRec = state.summaryRecord ?? (mem.summaryKey === key ? mem.summaryRec : null) ?? {};
  const rec = grade === 'F' ? { ...rawRec, isNewBestGrade: false } : rawRec;
  const g = gradeInfo(state);
  const newRec = (on, label) => (on ? `<span class="new-rec">★ NEW ${label}</span>` : '');
  const ledger = state.bossRecords.map((r) => `<div class="ledger-row"><img class="mini-w" alt="" src="${spriteURL(r.spriteId ?? (r.isElite ? 'elite' : BOSS_GAUNTLET.find((b) => b.name === r.name)?.id), r.paletteVariant)}"><span>${r.status === 'DEFEATED' ? '<em class="c-pierce">✓</em>' : '<em class="c-hp">✕</em>'} ${r.roman ?? ''}. ${esc(r.name)}${r.isElite ? ' <em class="c-gold">ELITE</em>' : ''} <i class="dim">${r.turnsUsed}/${r.maxTurns}T</i></span><b>"${esc(r.killingWord)}" · ${r.killingDamage}</b></div>`).join('');
  const build = state.relics.map((r) => {
    const n = state.stats.relicTriggers?.[r.id] ?? 0;
    const b = state.stats.relicDamageBonus?.[r.id] ?? 0;
    return `<div class="ledger-row">${pxIcon(r.icon, 20)}<span>${esc(r.name)}</span><b>${r.kind === 'util' ? esc(r.badge) : `${n}× · +${b} DMG`}</b></div>`;
  }).join('');
  return `<main class="screen summary">
    <div class="sum-hero panel ${win ? 'win' : 'loss'}">
      <div><h1>${pxText(win ? 'VICTORY' : 'DEFEATED', 7)}</h1>
        <p class="boss-sub">${win ? 'THE FORGE IS MASTERED' : `FELLED BY ${esc(state.boss?.name ?? 'THE WARDEN')}`} · SEED #${esc(state.seed)} · A${state.ascension ?? 0} · ${state.embers ?? 0} EMBERS LEFT</p>
        <p class="dim">GRADE: ${g.text} (warden turns; elites excluded)</p>
        <div class="recs">${newRec(rec.isNewBestGrade, 'BEST GRADE')}${newRec(rec.isNewBestTurns, 'FASTEST RUN')}${newRec(rec.isNewBestWord, 'BEST SPELL')}</div>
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
      <div class="panel ledger"><div class="sec"><span>GAUNTLET LEDGER</span><span>FINISHING SPELL</span></div>${ledger || '<div class="dim">—</div>'}</div>
      <div class="panel ledger"><div class="sec"><span>FINAL RELIC BUILD</span><span>IMPACT</span></div>${build || '<div class="dim">—</div>'}</div>
    </section>
    <div class="sum-actions">
      <button type="button" class="btn" data-action="go-title">[T] TITLE</button>
      <button type="button" class="btn" data-action="replay-seed">[R] REPLAY #${esc(state.seed)}</button>
      <button type="button" class="btn cta burn" data-action="new-run">[ENTER] NEW RUN</button>
    </div>
  </main>`;
}

// ---------------- Codex ----------------
function renderRecordsTab() {
  const rec = loadRecords();
  if (!rec) return '<p class="dim">Records will appear here after your first completed run.</p>';
  const g = rec.global ?? {};
  const top = (g.topSpells ?? g.topDamage ?? []).slice(0, 5);
  const recent = (g.recentRuns ?? g.recent ?? []).slice(0, 6);
  return `<div class="modal-grid">
    <div class="mblock"><h4>GLOBAL LEDGER</h4><p>Highest Ascension cleared: <b>A${g.highestAscension ?? g.highestAscensionCleared ?? '-'}</b><br>Total victories: <b>${g.totalVictories ?? g.wins ?? 0}</b></p></div>
    <div class="mblock"><h4>TOP SPELLS</h4>${top.length ? top.map((s, i) => `<div class="ledger-row"><span>${i + 1}. "${esc(s.word)}"</span><b>${s.damage} DMG · A${s.ascension ?? 0}</b></div>`).join('') : '<p class="dim">None yet</p>'}</div>
    <div class="mblock wide"><h4>RECENT RUNS</h4>${recent.length ? recent.map((r) => `<div class="ledger-row"><span>#${esc(r.seed)} · A${r.ascension ?? 0}</span><b>${esc(r.grade ?? '-')} · ${r.turns ?? r.totalTurnsUsed ?? '-'}T</b></div>`).join('') : '<p class="dim">None yet</p>'}</div>
  </div>`;
}

function renderCodex(flags) {
  if (!flags.showRules) return '';
  const tab = flags.codexTab ?? 'rules';
  const relics = Object.values(RELIC_CATALOG);
  const body = tab === 'records'
    ? renderRecordsTab()
    : `<div class="modal-grid">
        <div class="mblock"><h4>CORE FORMULA &amp; PIERCE</h4><p>Final DMG = (Letter Sum + Σ +ADD) × Π ×MULT − Shield. Shields reset each turn. Forging <b>5+ letters</b> (more on some turns) <b class="c-pierce">PIERCES</b> all Shield.</p></div>
        <div class="mblock"><h4>TILE STATES</h4><p><b class="c-rust">RUST</b> sets a tile to 1 pt · <b class="c-hex">HEX</b> disables ×MULT when forged · <b class="c-lock">LOCK</b> is unusable this turn · <b class="c-ember">TEMPERED</b> tiles were held ≥1 turn. No word? <b>[0] SCRAP</b> redraws for 0 DMG.</p></div>
        <div class="mblock"><h4>ROUTE &amp; EMBERS</h4><p>Between Wardens pick 1 of 3 paths: <b>Elite</b> (risky, rare relic, not graded), <b>Peddler</b> (buy / sell / gild), <b>Hearth</b> (free boon) or <b>Shrine</b> (gamble). Fast kills &amp; overkill earn Embers.</p></div>
        <div class="mblock"><h4>RELIC POOL (${relics.length})</h4><p>${relics.slice(0, 12).map((r) => `<b>${esc(r.name)}</b> ${esc(r.badge)}`).join(' · ')}…</p></div>
      </div>`;
  return `<div class="modal-back" data-action="close-rules">
    <div class="modal panel" role="dialog" aria-modal="true" aria-label="Codex">
      <div class="modal-head">${pxText('CODEX', 3)}
        <div class="tabs"><button type="button" class="btn sm ${tab === 'rules' ? 'on' : ''}" data-action="codex-tab" data-tab="rules">RULES</button><button type="button" class="btn sm ${tab === 'records' ? 'on' : ''}" data-action="codex-tab" data-tab="records">RECORDS</button></div>
        <button type="button" class="btn sm" data-action="close-rules">[ESC] CLOSE</button></div>
      ${body}
    </div>
  </div>`;
}

const SCREENS = { title: renderTitle, draft: renderDraft, battle: renderBattle, map: renderMap, shop: renderShop, rest: renderRest, shrine: renderShrine, summary: renderSummary };

/** Render the active screen into #app and remount persistent pixel canvases. */
export function renderGame(rootEl, state, flags, audio) {
  const fk = document.activeElement?.dataset?.fk;
  const phaseKey = `${state.phase}|${state.actIndex}|${state.routeMap?.crossroadsIndex ?? ''}`;
  const fresh = phaseKey !== mem.phaseKey;
  mem.phaseKey = phaseKey;
  const body = (SCREENS[state.phase] ?? renderSummary)(state, flags);
  rootEl.innerHTML = `${renderHeader(state, audio)}<div class="main ${fresh ? 'enter' : ''}" data-phase="${state.phase}">${body}</div>${renderFooter(state.phase)}${state.pendingRelicReplace ? renderRelicReplace(state, flags) : ''}${renderCodex(flags)}`;
  if (state.phase === 'battle') {
    const b = state.boss;
    const v = getWardenView();
    v.set(b.spriteId ?? b.id, b.paletteVariant, `${state.actIndex}|${b.id}|${b.isElite ? 1 : 0}`);
    v.mount(rootEl.querySelector('.warden-slot'));
  } else if (state.phase === 'title') {
    getTitleStage().mount(rootEl.querySelector('.title-slot'));
  }
  if (fk) rootEl.querySelector(`[data-fk="${fk}"]`)?.focus();
}
