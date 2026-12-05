/**
 * Renders the active SPELLSMITH screen into #app: shared top bar and key-hint footer, per-phase screen dispatch, focus and live-region upkeep.
 */

import { BOSS_GAUNTLET } from '../data/bosses.js';
import { getLexiconCount } from '../lexicon/lexicon.js';
import { ascLabel, esc, kc, mem } from './html.js';
import { pxIcon } from './icons.js';
import { getTitleStage, getWardenView, pxText, spriteIdOf } from './pixel-sprites.js';
import { renderBattle } from './render-battle.js';
import { renderCodex } from './render-codex.js';
import { renderSummary } from './render-summary.js';
import { ascInfo, renderTitle } from './render-title.js';
import { renderDraft, renderMap, renderRelicReplace, renderRest, renderShop, renderShrine } from './screens.js';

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
      ${state.phase !== 'title' ? `${emberPill(state)}<span class="pill asc ${asc < 0 ? 'story' : ''}" title="${esc(ascInfo(asc).title)}">${ascLabel(asc)}</span>` : ''}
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
    case 'title': return [['ENTER', 'Start run'], ['← →', 'Difficulty'], ['?', 'Codex & records']];
    case 'draft': return [[range(state.draftOffers?.length ?? 3), 'Pick relic'], ['TAB', 'Move focus'], ['?', 'Codex']];
    case 'map': return [[range(state.routeMap?.choices?.length ?? 3), 'Select path'], ['ENTER', 'Travel'], ['?', 'Codex']];
    case 'shop': return [[range(state.shop?.items?.length ?? 4), 'Select ware'], ['ENTER', 'Buy'], ['R', 'Reroll'], ['ESC', 'Leave']];
    case 'rest': return [[range(state.rest?.options?.length ?? 3), 'Select boon'], ['ENTER', 'Confirm']];
    case 'shrine': return flags.shrinePick ? [[range(state.shrine?.options?.find((o) => o.id === 'transmute')?.eligibleRelicIds?.length ?? state.relics.length), 'Offer relic'], ['ENTER', 'Confirm'], ['ESC', 'Back']] : [[range(state.shrine?.options?.length ?? 3), 'Select rite'], ['ENTER', 'Confirm']];
    case 'summary': return [['ENTER', 'New seed'], ['R', 'Replay seed'], ['T', 'Title']];
    default: return [['A-Z', 'Forge'], ['BKSP', 'Undo'], ['ENTER', 'Cast'], ['SPACE', 'Shuffle'], ['TAB/R-CLICK', 'Reforge'], ...(state.spark?.max > 0 ? [['/', 'Spark']] : []), [range(state.hand?.length ?? 9), 'Slot'], ['0', 'Scrap'], ['ESC', state.reforgeMode ? 'Cancel' : 'Clear']];
  }
}
function renderFooter(state, flags) {
  return `<footer class="footbar">${hints(state, flags).map(([k, t]) => `<span>${kc(k)} ${t}</span>`).join('')}<span class="dim">100% offline</span></footer>`;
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
  rootEl.innerHTML = `${renderHeader(state, audio, flags)}<div class="main ${fresh ? 'enter' : ''}" data-phase="${state.phase}">${body}</div>${renderFooter(state, flags)}${state.pendingRelicReplace ? renderRelicReplace(state, flags) : ''}${renderCodex(flags, state)}`;
  if (state.phase === 'battle') {
    const b = state.boss;
    const v = getWardenView();
    v.set(spriteIdOf(b), b.paletteVariant, `${mem.enc}|${state.actIndex}|${b.id}|${b.isElite ? 1 : 0}`);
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
  // Screen change: battle keeps focus on <body> (Tab = Reforge); other screens focus their heading.
  if (fresh && !modal) {
    target = null;
    if (state.phase === 'battle') act?.blur?.();
    else {
      target = rootEl.querySelector('.main h1, .main h2, .main .screen-head');
      target?.setAttribute('tabindex', '-1');
    }
  }
  target?.focus({ preventScroll: true });
  if (caret && target?.id === 'seed-input') target.setSelectionRange(...caret);
  const say = state.phase === 'battle' ? `Turn ${state.turn} of ${state.boss.turns}. ${mem.say}` : mem.say;
  const live = document.getElementById('live');
  if (live && say !== mem.live) live.textContent = mem.live = say;
}
