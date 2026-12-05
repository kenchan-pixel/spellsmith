/**
 * Renders all SPELLSMITH views into #app in a code-generated pixel-RPG style.
 */

import { BOSS_GAUNTLET } from '../data/bosses.js';
import { ELITES } from '../data/elites.js';
import { RELIC_CATALOG } from '../data/relics.js';
import { getLexiconCount } from '../lexicon/lexicon.js';
import { evaluateCurrentAnvil, getGradeTable, getScrapInfo, getSeedBest, hasAnyPlayableWord, loadRecords, predictKeptHazardTargets, recordCompletedRun } from './actions.js';
import { pxIcon, relicIcon } from './icons.js';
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

const mem = { phaseKey: '', turnKey: '', anvilLen: 0, hpKey: '', hp: 0, summaryRec: null, summaryKey: '', phase: '', enc: 0, live: '', modal: '', trigger: '' };
/** Accessible + tooltip text for a relic: full rule and worked example. */
const relicTip = (r) => `${r.name} — ${r.ruleShort}${r.exampleWord ? ` · e.g. ${r.exampleWord}${r.exampleNote ? `: ${r.exampleNote}` : ''}` : ''}`;
export const tipAttr = (r) => `tabindex="0" data-tip="${esc(relicTip(r))}" aria-label="${esc(relicTip(r))}"`;

function emberPill(state) {
  return `<span class="embers" title="Embers (currency)">${pxIcon('flame', 20)}<b>${state.embers ?? 0}</b></span>`;
}

function renderHeader(state, audio, flags) {
  const visited = state.routeMap?.visited ?? [];
  const steps =
    state.phase === 'title'
      ? `<span class="tagline">OFFLINE LEXICON · ${getLexiconCount(state.lexicon).toLocaleString('en-US')} WORDS</span>`
      : `<nav class="stepper" aria-label="Warden progression">${BOSS_GAUNTLET.map((b, i) => {
          const cleared = state.bossRecords.some((r) => r.act === b.act && r.status === 'DEFEATED');
          const cur = state.actIndex === i && !cleared;
          const v = visited.find((x) => x.crossroadsIndex === i);
          const link = i < BOSS_GAUNTLET.length - 1 ? `<i class="trail ${cleared ? 'lit' : ''}">${v ? pxIcon(v.kind, 16) : ''}</i>` : '';
          return `<span class="step ${cleared ? 'done' : cur ? 'cur' : ''}" title="${esc(b.name)}" ${cur ? 'aria-current="step"' : ''}>${pxIcon('fort', 20)}${cleared ? '✓' : cur ? '▸' : ''}${b.roman}<span class="sr">${cleared ? ' cleared' : cur ? ' current' : ''}</span></span>${link}`;
        }).join('')}</nav>`;
  const asc = state.ascension ?? 0;
  return `<header class="topbar">
    <div class="brand">${pxIcon('flame', 20)}${pxText('SPELLSMITH', 2)}</div>
    ${steps}
    <div class="top-right">
      ${state.phase !== 'title' ? `${emberPill(state)}<span class="pill asc" title="${ASCENSIONS[asc]?.[0] ?? ''}">A${asc}</span>` : ''}
      <span class="pill seed" title="Seed #${esc(state.seed)}">#${esc(state.seed)}</span>
      <button type="button" class="btn sm" data-action="toggle-rules">[?] CODEX</button>
      <button type="button" class="btn sm" data-action="toggle-sfx">${audio.isMuted() ? 'SFX OFF' : 'SFX ON'}</button>
      <button type="button" class="btn sm ${flags.confirmNew ? 'warn' : ''}" data-action="restart-seed" title="Abandon this run and pick a new seed">${flags.confirmNew ? 'SURE? NEW RUN' : 'NEW'}</button>
    </div>
  </header>`;
}

const range = (n) => (n > 1 ? `1-${n}` : '1');
function hints(state, flags) {
  switch (state.phase) {
    case 'title': return [['ENTER', 'Start run'], ['← →', 'Ascension'], ['?', 'Codex & records']];
    case 'draft': return [[range(state.draftOffers?.length ?? 3), 'Pick relic'], ['TAB', 'Move focus'], ['?', 'Codex']];
    case 'map': return [[range(state.routeMap?.choices?.length ?? 3), 'Select path'], ['ENTER', 'Travel'], ['?', 'Codex']];
    case 'shop': return [[range(state.shop?.items?.length ?? 4), 'Select ware'], ['ENTER', 'Buy'], ['R', 'Reroll'], ['ESC', 'Leave']];
    case 'rest': return [[range(state.rest?.options?.length ?? 3), 'Select boon'], ['ENTER', 'Confirm']];
    case 'shrine': return flags.shrinePick ? [[range(state.shrine?.options?.find((o) => o.id === 'transmute')?.eligibleRelicIds?.length ?? state.relics.length), 'Offer relic'], ['ENTER', 'Confirm'], ['ESC', 'Back']] : [[range(state.shrine?.options?.length ?? 3), 'Select rite'], ['ENTER', 'Confirm']];
    case 'summary': return [['ENTER', 'New seed'], ['R', 'Replay seed'], ['T', 'Title']];
    default: return [['A-Z', 'Forge'], ['BKSP', 'Undo'], ['ENTER', 'Cast'], ['SPACE', 'Shuffle'], ['TAB/R-CLICK', 'Reforge'], [range(state.hand?.length ?? 9), 'Rack slot'], ['0', 'Scrap'], ['ESC', state.reforgeMode ? 'Cancel' : 'Clear']];
  }
}
function renderFooter(state, flags) {
  return `<footer class="footbar">${hints(state, flags).map(([k, t]) => `<span>${kc(k)} ${t}</span>`).join('')}<span class="dim">100% offline</span></footer>`;
}

// ---------------- Title ----------------
function renderTitle(state, flags) {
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
      <article class="panel"><b>${pxIcon('gem', 20)} LIVE FORMULA</b><p>(Letters + <em>+ADD</em>) × <em>×MULT</em> − Shield. Long words <em>PIERCE</em> Shield (length shown each turn).</p></article>
      <article class="panel"><b>${pxIcon('eye', 20)} READ THREATS</b><p>Wardens telegraph <em class="c-rust">RUST</em>, <em class="c-lock">LOCK</em> and <em class="c-hex">HEX</em>. Reforge bad tiles free.</p></article>
    </section>
    <section class="panel asc-bar" aria-label="Ascension">
      <span class="lbl">ASCENSION</span>
      <div class="asc-btns">${ASCENSIONS.map((_, i) => `<button type="button" class="asc-btn ${i === asc ? 'on' : ''}" data-action="set-asc" data-asc="${i}" aria-pressed="${i === asc}">${i <= crownTo ? '<i class="crown"></i>' : ''}A${i}</button>`).join('')}</div>
      <span class="asc-desc"><b>${ASCENSIONS[asc][0]}</b> ${ASCENSIONS[asc][1]}${asc > 1 ? ' + all below' : asc === 1 ? '' : ''}</span>
    </section>
    <section class="seed-row">
      <label class="lbl" for="seed-input">SEED</label>
      <input id="seed-input" class="seed-input" type="text" maxlength="18" value="${esc(flags.seedDraft ?? state.seed)}" spellcheck="false" autocomplete="off">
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
    <div class="node-ico">${relicIcon(relic, 60)}<span class="badge k-${relic.kind}">${esc(relic.badge)}</span></div>
    <div class="card-name">${esc(relic.name)}</div>
    <div class="chips"><span class="chip rar">${rar.toUpperCase()}</span><span class="chip">${esc(relic.tag)}</span>${synergy ? '<span class="chip syn">★ SYNERGY</span>' : ''}</div>
    <p class="card-rule">${esc(relic.ruleShort)}</p>
    ${relic.exampleNote || relic.exampleWord ? `<p class="card-ex">e.g. ${esc([relic.exampleWord, relic.exampleNote].filter(Boolean).join(' · '))}</p>` : ''}
    <div class="card-cue"><span>${action === 'pick-relic' ? 'EQUIP' : action === 'noop' ? 'NEW RELIC' : 'OFFER'}</span>${kc(key)}</div>
  </button>`;
}

function renderDraft(state) {
  const max = state.maxRelicSlots ?? 3;
  return `<main class="screen draft-screen">
    <div class="screen-head">${pxText(state.draftTitle ?? 'CHOOSE A RELIC', 4)}<span class="pill">${state.relics.length} / ${max} RELIC SLOTS</span></div>
    <p class="banner">${esc(state.draftSubtitle ?? '')}</p>
    <section class="cards3">${(state.draftOffers ?? []).map((r, i) => relicCard(r, i, { owned: state.relics })).join('')}</section>
    <div class="owned-strip"><span class="lbl">OWNED</span>${state.relics.length ? state.relics.map((r) => `<span class="chip" ${tipAttr(r)}>${relicIcon(r)}${esc(r.name)}</span>`).join('') : '<span class="dim">NONE YET — CHOOSE A STARTER</span>'}</div>
  </main>`;
}

// ---------------- Battle ----------------
function renderArena(state, ev) {
  const { boss, turn } = state;
  const rules = ev.turnRules;
  const hpPct = (boss.hp / boss.maxHp) * 100;
  const prev = ev.valid ? Math.min(boss.hp, ev.finalDamage) : 0;
  const afterPct = Math.max(0, ((boss.hp - prev) / boss.maxHp) * 100);
  const hpKey = `${mem.enc}|${state.actIndex}|${boss.id}|${boss.isElite ? 1 : 0}`;
  let trail = '';
  if (mem.hpKey === hpKey && mem.hp > boss.hp) {
    trail = `<div class="hp-trail" style="width:${((mem.hp / boss.maxHp) * 100).toFixed(1)}%;--to:${hpPct.toFixed(1)}%"></div>`;
  }
  mem.hpKey = hpKey;
  mem.hp = boss.hp;
  const countered = ev.shieldCountered ?? ev.pierced;
  const shCls = rules.shield === 0 ? 'none' : countered ? 'pierced' : '';
  const shTxt = rules.shield === 0 ? 'NO SHIELD' : countered ? `✓ PIERCED · ${rules.shield} IGNORED` : `SHIELD ${rules.shield} · ${rules.pierceMinLen > 0 ? `${rules.pierceMinLen}+ PIERCES` : 'NO PIERCE'}`;
  const pas = passiveOf(boss);
  const open = boss.schedule?.[turn]?.label === 'OPEN';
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
      ${pas ? `<div class="passive" title="${esc(pas.text)}"><b>PASSIVE${pas.label ? ` · ${esc(pas.label)}` : ''}</b> ${esc(pas.text)}</div>` : ''}
      ${boss.isElite ? `<div class="elite-banner">${pxIcon('skull', 20)} ELITE · A LOSS ENDS THE RUN · WIN: EMBERS + RARE RELIC · NOT GRADED</div>` : ''}
      <div class="track">${track}</div>
      <div class="hp-row">
        <div class="hp-bar"><div class="hp-fill" style="width:${afterPct.toFixed(1)}%"></div>${trail}<div class="hp-prev" style="left:${afterPct.toFixed(1)}%;width:${(hpPct - afterPct).toFixed(1)}%"></div>
          <div class="hp-text"><span>HP ${boss.hp}/${boss.maxHp}${prev > 0 ? ` → ${boss.hp - prev}` : ''}</span>${ev.valid && ev.isLethal ? `<span class="lethal">LETHAL −${ev.finalDamage}</span>` : prev > 0 ? `<span>−${ev.finalDamage}</span>` : ''}</div>
        </div>
        <div class="shield ${shCls}">${shTxt}</div>
      </div>
      <div class="intel-row">
        <div class="intel"><b>THIS TURN · ${open ? 'OPEN' : esc(rules.activeRuleBadge)}</b><p>${open ? 'No extra hazard this turn.' : esc(rules.activeRuleDetail)}</p></div>
        <div class="intel ${rules.nextTurnSeverity ?? ''}"><b>⚠ ${esc(rules.nextTurnTitle)}</b><p>${esc(rules.nextTurnBody)}</p></div>
      </div>
    </div>
  </section>`;
}

/** Whole-fight boss rule (engine boss.passive, else derived from legacy fields). */
function passiveOf(b) {
  if (b.passive !== undefined) return b.passive;
  if (!b.passiveTitle && !b.passiveText) return null;
  const live = b.mirrorLengthHalf && b.lastWordLength ? `· LAST WORD: ${b.lastWordLength} LETTERS` : b.noRepeatWords ? `· ${b.usedWords?.length ?? 0} WORDS USED` : '';
  return { label: (b.passiveTitle ?? '').replace(/\s*PASSIVE$/i, ''), text: `${b.passiveText ?? ''} ${live}`.trim() };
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
    const capped = m && m.applied === false;
    const pill = a ? `+${a.amount}` : m ? `×${m.factor}${capped ? ' CAP' : ''}` : h ? `×${h.factor} HEX` : r.badge;
    return `<div class="relic-row r-${r.rarity ?? 'common'} ${h ? 'hexed' : capped ? 'capped' : a || m ? 'lit' : ''}" data-relic-id="${esc(r.id)}" ${tipAttr(r)}>${relicIcon(r)}<div class="rr-txt"><b>${esc(r.name)}</b><span>${esc(r.ruleShort)}</span></div><span class="rr-pill">${esc(pill)}</span></div>`;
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

function tileHtml(tile, { cls = '', attrs = '', idx = null, pred = null, affix = null, scale = 6, pop = false, label = '', pressed = null } = {}) {
  const sts = ['lock', 'rust', 'hex'].filter((k) => tile[k === 'lock' ? 'locked' : `${k}ed`]);
  const held = (tile.turnsHeld ?? 0) >= 1;
  const gild = (tile.bonusPoints ?? 0) > 0;
  const aria = [tile.letter, `${tilePts(tile)} points`, ...sts.map((s) => `${s === 'lock' ? 'locked' : `${s}ed`}`), held && 'tempered', pred && `will ${pred.toLowerCase()}`, label].filter(Boolean).join(', ');
  return `<button type="button" class="tile t${tile.tier} ${sts.join(' ')} ${held ? 'held' : ''} ${pop ? 'pop' : ''} ${cls}" aria-label="${esc(aria)}" ${pressed === null ? '' : `aria-pressed="${pressed}"`} ${attrs}>
    ${tile.tier === 3 ? '<i class="t-gl"></i>' : ''}
    ${idx !== null ? `<span class="t-idx">${idx}</span>` : ''}
    ${sts.length || held ? `<span class="t-sts">${sts.map((s) => `<span class="t-state s-${s}">${s.toUpperCase()}</span>`).join('')}${held ? '<i class="t-flame" title="Tempered"></i>' : ''}</span>` : ''}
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
        return tileHtml(t, { attrs: `data-action="unforge-pos" data-pos="${pos}" title="Return to rack"`, label: `anvil position ${pos + 1}, click to return`, affix: inP ? analysis.prefixMatch.affix : inS ? analysis.suffixMatch.affix : null, scale: 4, pop: grew && pos === tiles.length - 1, cls: 'sm' });
      }).join('')
    : `<div class="anvil-empty">${state.reforgeMode ? `REFORGE: PICK 1–${state.reforgeSwapLimit} RACK TILES TO SWAP` : 'CLICK RACK TILES OR TYPE A–Z TO FORGE A WORD'}</div>`;

  let stCls = '';
  let stTxt = 'EMPTY ANVIL';
  const SHORT = { NOT_IN_LEXICON: '✕ NOT IN DICTIONARY', LOCKED_TILE: 'LOCKED TILE', TOO_SHORT: 'NEED 3+ LETTERS' };
  if (state.feedback && (!tiles.length || state.feedback.kind === 'warn')) [stCls, stTxt] = [state.feedback.kind, state.feedback.text];
  else if (ev.valid) [stCls, stTxt] = ['valid', ev.isLethal ? '☠ LETHAL SPELL' : '✓ VALID SPELL'];
  else if (tiles.length) [stCls, stTxt] = [ev.reasonCode === 'LOCKED_TILE' ? 'frost' : 'error', SHORT[ev.reasonCode] ?? ev.reasonText ?? 'INVALID'];
  mem.say = ev.valid ? `${ev.analysis?.word}: ${ev.finalDamage} damage${ev.isLethal ? ', lethal' : ''}` : tiles.length || state.feedback ? stTxt : '';

  let strip;
  if (state.feedback && (!tiles.length || state.feedback.kind === 'frost' || state.confirmZeroCast)) {
    strip = `<div class="formula ${state.feedback.kind === 'frost' ? 'frost' : state.feedback.kind === 'error' ? 'invalid' : ''}">${esc(state.feedback.text)}</div>`;
  } else if (!ev.valid) {
    strip = `<div class="formula ${ev.reasonCode === 'NOT_IN_LEXICON' ? 'invalid' : ev.reasonCode === 'LOCKED_TILE' ? 'frost' : ''}">${esc(ev.reasonText)}</div>`;
  } else {
    const p = [`<span class="f base">LETTERS ${ev.base}</span>`];
    for (const a of ev.additives) p.push(`<span class="f add">+${a.amount} ${esc(a.name)}</span>`);
    for (const m of ev.multipliers) p.push(`<span class="f mult ${m.applied === false ? 'capped' : ''}" ${m.applied === false ? 'title="Capped this turn"' : ''}>×${m.factor} ${esc(m.name)}</span>`);
    for (const s of ev.suppressedMultipliers) p.push(`<span class="f hexed"><s>×${s.factor}</s> ${esc(s.name)} HEXED</span>`);
    const mods = ev.bossModifiers ?? [...new Map((ev.warnings ?? []).map((w) => (typeof w === 'string' ? { text: w } : w)).map((w) => [w.text ?? w.label, w])).values()];
    for (const w of mods) p.push(`<span class="f warn">${esc(w.text ?? w.label ?? '')}</span>`);
    if (ev.rawMult && ev.rawMult !== ev.effectiveMult && !mods.some((w) => String(w.text).includes('→'))) p.push(`<span class="f warn">×${ev.rawMult} → ×${ev.effectiveMult}</span>`);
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
  const lastTurn = state.turn >= state.boss.turns;
  const quiet = state.reforgeMode || (ev.valid && ev.isLethal) || lastTurn;
  const raw = quiet ? null : predictKeptHazardTargets(state);
  const pred = raw instanceof Map ? raw : new Map((Array.isArray(raw) ? raw : []).map((x) => (Array.isArray(x) ? x : [x.index ?? x.rackIndex, x.kind])));
  const kept = state.hand.filter((t, i) => t && !used.has(i)).map((t) => `${t.letter}${tilePts(t)}`);
  const picked = state.reforgeSelected;
  const tiles = state.hand.map((t, i) => {
    if (!t) return '<div class="tile ghost"></div>';
    if (used.has(i)) return tileHtml(t, { cls: 'ghost', attrs: `data-action="forge-rack" data-index="${i}" title="In anvil — click to return"`, idx: i + 1, label: `slot ${i + 1}, in anvil`, pressed: true });
    return tileHtml(t, { cls: `${picked.includes(i) ? 'pick' : ''} ${fresh && t.justDrawn ? 'drawn' : ''}`, attrs: `data-action="forge-rack" data-index="${i}" style="--d:${i * 25}ms"`, idx: i + 1, pred: pred.get(i), label: `slot ${i + 1}${state.reforgeMode ? ', reforge pick' : ''}`, pressed: state.reforgeMode ? picked.includes(i) : false });
  }).join('');
  const canCast = !state.reforgeMode && ev.valid;
  const cta = state.reforgeMode
    ? `[ENTER] CONFIRM REFORGE (${picked.length}/${state.reforgeSwapLimit})`
    : ev.valid ? `[ENTER] ${ev.isLethal ? '☠ LETHAL STRIKE' : 'CAST'} · ${ev.finalDamage} DMG` : '[ENTER] CAST SPELL';
  const sc = scrapInfo(state);
  const held = state.reforgeMode ? `REFORGE · SWAPPING ${picked.length}` : ev.valid && ev.isLethal ? 'LETHAL — NO NEXT TURN' : lastTurn ? 'FINAL TURN — NO CARRY-OVER' : `HELD NEXT TURN: ${kept.length ? kept.join(' · ') : 'NONE (FULL REDRAW)'}`;
  return `<section class="panel rack-panel" aria-label="Forge hand">
    <div class="sec"><span>FORGE HAND · UNUSED TILES CARRY OVER</span><span class="held-sum">${held}</span><span>BAG ${state.bag.length}</span></div>
    <div class="rack">${tiles}</div>
    <div class="rack-actions">
      <button type="button" class="btn" data-action="shuffle">[SPACE] SHUFFLE</button>
      ${state.reforgeMode ? '<button type="button" class="btn" data-action="cancel-reforge">[ESC] CANCEL REFORGE</button>' : '<button type="button" class="btn" data-action="clear">[ESC] CLEAR</button>'}
      <button type="button" class="btn reforge ${state.reforgeMode ? 'on' : ''}" data-action="toggle-reforge" ${state.reforgesLeft <= 0 && !state.reforgeMode ? 'disabled' : ''}>[TAB] REFORGE ${state.reforgesLeft}/${state.reforgesMax}</button>
      ${state.reforgeMode ? '' : `<button type="button" class="btn warn" data-action="scrap-turn" title="${esc(sc.allowed ? sc.desc : sc.reason)}" aria-label="Scrap turn, costs 1 turn. ${esc(sc.allowed ? sc.desc : sc.reason)}" ${sc.allowed ? '' : 'disabled'}>[0] SCRAP · −1 TURN</button>`}
      <button type="button" class="btn cta ${canCast && ev.isLethal ? 'lethal' : !canCast && !state.reforgeMode ? 'off' : ''}" data-action="${state.reforgeMode ? 'confirm-reforge' : 'cast-word'}" ${state.reforgeMode && !picked.length ? 'disabled' : ''}>${esc(cta)}</button>
    </div>
  </section>`;
}

/** Scrap eligibility + what it discards (engine getScrapInfo, else legacy rule). */
export function scrapInfo(s) {
  const i = getScrapInfo(s);
  const letters = (idx) => idx.map((k) => s.hand[k]?.letter).filter(Boolean).join('');
  if (i) return { ...i, desc: `${i.label ?? 'Scrap turn'}${i.discardIndices?.length ? ` — discards ${letters(i.discardIndices)}` : ''}` };
  const allowed = s.reforgesLeft === 0 || !hasAnyPlayableWord(s);
  return { allowed, reason: 'A playable word exists — reforge or cast first', desc: `Advance the turn for 0 DMG — discards ${s.anvilRackIndices.length ? letters(s.anvilRackIndices) : '4 unlocked tiles'}` };
}

/** Normalise evaluateCurrentAnvil across engine versions (stable pierce threshold, per-multiplier `applied`). */
function evalAnvil(state) {
  const ev = evaluateCurrentAnvil(state);
  const tr = { ...ev.turnRules };
  if (!('shieldCountered' in ev) && !ev.valid && tr.pierceMinLen > 0 && state.relics.some((r) => r.id === 'seer_eye')) tr.pierceMinLen = Math.max(4, tr.pierceMinLen - 1);
  let run = 1;
  const cap = (ev.effectiveMult ?? Infinity) + 1e-9;
  const multipliers = ev.multipliers.map((m) => {
    if ('applied' in m) return m;
    const applied = run * m.factor <= cap;
    if (applied) run *= m.factor;
    return { ...m, applied };
  });
  return { ...ev, turnRules: tr, multipliers };
}

function renderBattle(state) {
  const ev = evalAnvil(state);
  const turnKey = `${mem.enc}|${state.actIndex}|${state.boss.id}|${state.boss.isElite ? 1 : 0}|${state.turn}`;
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
/** Grade bands: engine getGradeTable when available, else the legacy S/A/B/C rule cut to the turn budget. */
function gradeInfo(state) {
  const t = getGradeTable(state);
  if (t?.thresholds?.length) return { total: t.total, text: t.thresholds.map((x) => `${x.grade} ≤ ${x.maxTurns}`).join(' · ') };
  const total = state.turnBudget ?? BOSS_GAUNTLET.reduce((n, b) => n + b.turns, 0);
  const rows = [['S', state.ascension === 5 ? 16 : 17], ['A', 21], ['B', 25], ['C', total]];
  const cut = rows.findIndex(([, m]) => m >= total);
  return { total, text: rows.slice(0, cut + 1).map(([g, m]) => `${g} ≤ ${Math.min(m, total)}`).join(' · ') };
}

function renderSummary(state) {
  const win = state.outcome === 'victory';
  const grade = state.stats.grade ?? (win ? 'B' : 'F');
  const sr = state.summaryRecord;
  const engineSaved = typeof sr?.saved === 'boolean';
  const key = `${state.seed}|${state.ascension}|${state.stats.totalTurnsUsed}|${state.bossRecords.length}|${state.outcome}`;
  if (!engineSaved && mem.summaryKey !== key) {
    mem.summaryKey = key;
    mem.summaryRec = recordCompletedRun(state);
  }
  const rawRec = (engineSaved ? sr : mem.summaryKey === key ? mem.summaryRec : null) ?? {};
  const rec = grade === 'F' ? { ...rawRec, isNewBestGrade: false } : rawRec;
  const g = gradeInfo(state);
  mem.say = `${win ? 'Victory' : 'Defeated'}. Grade ${grade}. ${state.stats.totalTurnsUsed} of ${g.total} warden turns.`;
  const newRec = (on, label) => (on ? `<span class="new-rec">★ NEW ${label}</span>` : '');
  const ledger = state.bossRecords.map((r) => `<div class="ledger-row"><img class="mini-w" alt="" src="${spriteURL(r.spriteId ?? (r.isElite ? 'elite' : BOSS_GAUNTLET.find((b) => b.name === r.name)?.id), r.paletteVariant ?? (r.isElite ? ELITES.find((e) => e.name === r.name)?.paletteVariant : undefined))}"><span>${r.status === 'DEFEATED' ? '<em class="c-pierce">✓</em>' : '<em class="c-hp">✕</em>'} ${r.roman ?? ''}. ${esc(r.name)}${r.isElite ? ' <em class="c-gold">ELITE</em>' : ''} <i class="dim">${r.turnsUsed}/${r.maxTurns}T</i></span><b>"${esc(r.killingWord)}" · ${r.killingDamage}</b></div>`).join('');
  const build = state.relics.map((r) => {
    const n = state.stats.relicTriggers?.[r.id] ?? 0;
    const b = state.stats.relicDamageBonus?.[r.id] ?? 0;
    return `<div class="ledger-row">${relicIcon(r)}<span>${esc(r.name)}</span><b>${r.kind === 'util' ? esc(r.badge) : `${n}× · ${b} DMG`}</b></div>`;
  }).join('');
  return `<main class="screen summary">
    <div class="sum-hero panel ${win ? 'win' : 'loss'}">
      <div><h1>${pxText(win ? 'VICTORY' : 'DEFEATED', 7)}</h1>
        <p class="boss-sub">${win ? 'THE FORGE IS MASTERED' : `FELLED BY ${esc(state.boss?.name ?? 'THE WARDEN')}`} · SEED #${esc(state.seed)} · A${state.ascension ?? 0} · ${state.embers ?? 0} EMBERS LEFT</p>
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
      <div class="panel ledger"><div class="sec"><span>GAUNTLET LEDGER</span><span>FINISHING SPELL</span></div>${ledger || '<div class="dim">—</div>'}</div>
      <div class="panel ledger"><div class="sec"><span>FINAL RELIC BUILD</span><span>TRIGGERS · DMG DEALT</span></div>${build || '<div class="dim">—</div>'}</div>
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

const CONTROLS = [
  ['A–Z / click tile', 'Forge letter onto the anvil'], ['1–9', 'Forge rack slot (menus: pick option)'], ['BACKSPACE', 'Return last letter'],
  ['ENTER', 'Cast spell / confirm'], ['SPACE', 'Shuffle rack'], ['TAB / right-click', 'Reforge mode / mark tile (Tab moves focus on buttons)'],
  ['ESC', 'Clear anvil · cancel reforge · close dialog'], ['0', 'Scrap turn (−1 turn, only when stuck)'], ['← → ↑ ↓', 'Move between cards'],
  ['R / L', 'Shop: reroll / leave'], ['?', 'Open / close Codex'],
];

function renderCodex(flags) {
  if (!flags.showRules) return '';
  const tab = flags.codexTab ?? 'rules';
  const relics = Object.values(RELIC_CATALOG);
  const TABS = { rules: 'RULES', relics: `RELICS (${relics.length})`, wardens: 'WARDENS', records: 'RECORDS' };
  const body = tab === 'records'
    ? renderRecordsTab()
    : tab === 'relics'
      ? `<div class="codex-list">${relics.map((r) => `<div class="cx-row r-${r.rarity}">${relicIcon(r)}<div><b>${esc(r.name)}</b> <span class="chip rar">${esc(r.badge)}</span> <span class="dim">${esc(r.rarity.toUpperCase())}</span><p>${esc(r.ruleShort)}${r.exampleWord ? ` <i>e.g. ${esc(r.exampleWord)}${r.exampleNote ? ` · ${esc(r.exampleNote)}` : ''}</i>` : ''}</p></div></div>`).join('')}</div>`
      : tab === 'wardens'
        ? `<div class="codex-list">${BOSS_GAUNTLET.map((b) => `<div class="cx-row"><img class="mini-w" alt="" src="${spriteURL(b.spriteId ?? b.id, b.paletteVariant)}"><div><b>${b.roman}. ${esc(b.name)}</b> <span class="dim">${b.maxHp} HP · ${b.turns} TURNS${b.baseShield ? ` · ${b.baseShield} SHIELD` : ''}</span><p><b class="c-gold">${esc(b.passiveTitle)}:</b> ${esc(b.passiveText)}</p><p class="cx-sched">${Array.from({ length: b.turns }, (_, i) => `<span>T${i + 1} ${esc(b.schedule?.[i + 1]?.label ?? 'OPEN')}</span>`).join('')}</p></div></div>`).join('')}<p class="dim">Ascension may add Shield, HP or remove turns. Elites: one fight, a loss ends the run.</p></div>`
        : `<div class="modal-grid">
        <div class="mblock"><h4>CORE FORMULA &amp; PIERCE</h4><p>Final DMG = (Letter Sum + Σ +ADD) × Π ×MULT − Shield. Shields reset each turn. A word at least as long as the turn's <b class="c-pierce">PIERCE</b> length (shown on the Shield badge: usually 5+, 6+ on some turns, 1 less with Seer's Eye, min 4) ignores all Shield.</p></div>
        <div class="mblock"><h4>TILE STATES</h4><p><b class="c-rust">RUST</b> sets a tile to 1 pt · <b class="c-hex">HEX</b> disables ×MULT when forged · <b class="c-lock">LOCK</b> is unusable this turn · <b class="c-ember">TEMPERED</b> tiles were held ≥1 turn. States can stack. No word? <b>[0] SCRAP</b> spends a turn for 0 DMG.</p></div>
        <div class="mblock"><h4>ROUTE &amp; EMBERS</h4><p>Between Wardens pick 1 of 3 paths: <b>Elite</b> (risky, rare relic, not graded; a loss ends the run), <b>Peddler</b> (buy / sell / gild), <b>Hearth</b> (free boon) or <b>Shrine</b> (gamble). Fast kills &amp; overkill earn Embers.</p></div>
        <div class="mblock"><h4>CONTROLS</h4><table class="keys">${CONTROLS.map(([k, t]) => `<tr><th>${esc(k)}</th><td>${esc(t)}</td></tr>`).join('')}</table><button type="button" class="btn sm" data-action="replay-tutorial">REPLAY TUTORIAL</button></div>
      </div>`;
  return `<div class="modal-back" data-action="close-rules">
    <div class="modal panel" role="dialog" aria-modal="true" aria-label="Codex">
      <div class="modal-head">${pxText('CODEX', 3)}
        <div class="tabs" role="tablist">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="btn sm ${tab === k ? 'on' : ''}" data-action="codex-tab" data-tab="${k}">${v}</button>`).join('')}</div>
        <button type="button" class="btn sm" data-action="close-rules">[ESC] CLOSE</button></div>
      <div class="modal-body" tabindex="0">${body}</div>
    </div>
  </div>`;
}

const SCREENS = { title: renderTitle, draft: renderDraft, battle: renderBattle, map: renderMap, shop: renderShop, rest: renderRest, shrine: renderShrine, summary: renderSummary };
const FOCUS_KEYS = ['fk', 'index', 'pos', 'relicId', 'slot', 'opt', 'letter', 'asc', 'tab', 'nodeId'];

/** Stable selector for the focused control so focus survives full innerHTML re-renders. */
function focusSel(el) {
  if (!el || el === document.body) return '';
  if (el.id) return `#${el.id}`;
  if (!el.dataset?.action) return '';
  return `[data-action="${el.dataset.action}"]${FOCUS_KEYS.filter((k) => el.dataset[k] !== undefined).map((k) => `[data-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${CSS.escape(el.dataset[k])}"]`).join('')}`;
}

/** Render the active screen into #app and remount persistent pixel canvases. */
export function renderGame(rootEl, state, flags, audio) {
  const act = document.activeElement;
  const sel = focusSel(act);
  const caret = act?.id === 'seed-input' ? [act.selectionStart, act.selectionEnd] : null;
  if (state.phase === 'battle' && mem.phase !== 'battle') mem.enc++;
  mem.phase = state.phase;
  mem.say = '';
  const phaseKey = `${state.phase}|${state.actIndex}|${state.routeMap?.crossroadsIndex ?? ''}`;
  const fresh = phaseKey !== mem.phaseKey;
  mem.phaseKey = phaseKey;
  const body = (SCREENS[state.phase] ?? renderSummary)(state, flags);
  rootEl.innerHTML = `${renderHeader(state, audio, flags)}<div class="main ${fresh ? 'enter' : ''}" data-phase="${state.phase}">${body}</div>${renderFooter(state, flags)}${state.pendingRelicReplace ? renderRelicReplace(state, flags) : ''}${renderCodex(flags)}`;
  if (state.phase === 'battle') {
    const b = state.boss;
    const v = getWardenView();
    v.set(b.spriteId ?? b.id, b.paletteVariant, `${mem.enc}|${state.actIndex}|${b.id}|${b.isElite ? 1 : 0}`);
    v.mount(rootEl.querySelector('.warden-slot'));
  } else if (state.phase === 'title') {
    getTitleStage().mount(rootEl.querySelector('.title-slot'));
  }
  // Modal dialogs: background inert, focus moved in on open and restored to the trigger on close.
  const modal = flags.showRules ? 'codex' : state.pendingRelicReplace ? 'replace' : '';
  const kids = [...rootEl.children];
  const top = modal ? kids.at(-1) : null;
  kids.forEach((k) => (k.inert = !!top && k !== top));
  let target = sel ? rootEl.querySelector(sel) : null;
  if (modal !== mem.modal) {
    if (modal && !mem.modal) mem.trigger = sel;
    target = modal ? null : mem.trigger ? rootEl.querySelector(mem.trigger) : null;
    mem.modal = modal;
  }
  if (top && !top.contains(target)) target = top.querySelector('.on[data-action="codex-tab"], button:not([disabled]):not([tabindex="-1"])');
  target?.focus({ preventScroll: true });
  if (caret && target?.id === 'seed-input') target.setSelectionRange(...caret);
  const say = state.phase === 'battle' ? `Turn ${state.turn} of ${state.boss.turns}. ${mem.say}` : mem.say;
  const live = document.getElementById('live');
  if (live && say !== mem.live) live.textContent = mem.live = say;
}
