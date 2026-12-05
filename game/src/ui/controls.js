/**
 * Keyboard & mouse controller: maps input to engine actions (via actions.js) and fires presentational FX hooks.
 */

import * as A from './actions.js';
import { getDailySeedCode, normalizeSeed, randomSeedCode } from '../core/seeded-rng.js';
import { scrapInfo } from './render-battle.js';
import { seedRibbon } from './render-title.js';
import { REDUCED } from './pixel-sprites.js';
import { finishTutorial, replayTutorial } from './tutorial.js';

const rectOf = (root, sel) => root.querySelector(sel)?.getBoundingClientRect() ?? null;

/** New RUST/HEX/LOCK states that appeared on tiles between two battle states (Scrap has no cast meta to report them). */
function diffHazards(prev, next) {
  if (prev.phase !== 'battle' || next.phase !== 'battle' || next.turn === prev.turn || next.actIndex !== prev.actIndex) return [];
  const before = new Map(prev.hand.filter(Boolean).map((t) => [t.id, t]));
  const out = { rust: [], hex: [], lock: [] };
  for (const t of next.hand) {
    if (!t) continue;
    const b = before.get(t.id);
    if (t.rusted && b && !b.rusted) out.rust.push(t.letter);
    if (t.hexed && b && !b.hexed) out.hex.push(t.letter);
    if (t.locked && !b?.locked) out.lock.push(t.letter);
  }
  return Object.entries(out).filter(([, l]) => l.length).map(([kind, letters]) => ({ kind, letters }));
}

export function bindGameControls({ rootEl, getState, setState, getFlags, setFlags, restartRun, audio, fx, setAscension }) {
  const startRun = () => {
    const input = rootEl.querySelector('#seed-input');
    audio.playDraft();
    setState(restartRun(normalizeSeed(input ? input.value : getState().seed), 'draft', true));
  };

  function afterTurn(prev, next, castHazards) {
    const hz = castHazards?.length ? castHazards : diffHazards(prev, next);
    if (hz.length && next.phase === 'battle') fx.later(() => fx.onHazard(hz, rectOf(rootEl, '.stage-frame')), 260);
    else if (prev.phase === 'battle' && next.phase === 'summary' && next.outcome !== 'victory') fx.onDefeat(rectOf(rootEl, '.anvil-panel'));
  }

  function forgeResult(prev, next) {
    setState(next);
    if (next.anvilRackIndices.length > prev.anvilRackIndices.length) {
      const idx = next.anvilRackIndices.at(-1);
      audio.playSelect(next.anvilRackIndices.length - 1);
      fx.onTileForge(idx, next.hand[idx], next.anvilRackIndices.length, rectOf(rootEl, '.anvil-tiles .tile:last-child'));
    } else if (next.anvilRackIndices.length < prev.anvilRackIndices.length) audio.playReturn();
    else if (next.feedback && next.feedback !== prev.feedback) fx.onInvalid(rootEl.querySelector('.anvil-panel'));
  }

  // Leaving battle: keep the battle screen up while hit/kill FX play, then switch (main.js clears leftover FX).
  let hold = false;
  const commit = (prev, next) => {
    if (prev.phase !== 'battle' || next.phase === 'battle') return setState(next);
    hold = true;
    setTimeout(() => ((hold = false), setState(next)), REDUCED ? 250 : 650);
  };

  function handleCast() {
    const prev = getState();
    const ev = A.evaluateCurrentAnvil(prev);
    const bossRect = rectOf(rootEl, '.stage-frame');
    const stageRect = rectOf(rootEl, '.warden-cv');
    const anvilRect = rectOf(rootEl, '.anvil-panel');
    const relicRects = new Map([...rootEl.querySelectorAll('.side [data-relic-id]')].map((el) => [el.dataset.relicId, el.getBoundingClientRect()]));
    const next = A.castForgedWord(prev);
    if (next === prev) return;
    commit(prev, next);
    const engineMeta = next.lastCastMeta && next.lastCastMeta !== prev.lastCastMeta ? next.lastCastMeta : null;
    const casted = engineMeta || next.turn !== prev.turn || next.phase !== prev.phase || next.forgeLog !== prev.forgeLog || next.boss?.hp !== prev.boss?.hp;
    if (!casted) {
      fx.onInvalid(rootEl.querySelector('.anvil-panel'));
      return;
    }
    const meta = engineMeta ?? { word: ev.analysis?.word ?? '', damage: 0, triggers: [], hazardsHit: [] };
    const zeroLabel = ev.afterBoss === 0 && ev.valid ? ev.bossModifiers?.find((m) => /SILENCE|VOID/.test(m.kind))?.kind ?? ev.bossRuleNote?.split(':')[0] ?? 'NO DAMAGE' : 'BLOCKED';
    fx.onCast(meta, bossRect, { anvilRect, relicRects, zeroLabel });
    if (meta.isLethal) fx.later(() => fx.onBossDefeat(prev.boss, stageRect), 60);
    else afterTurn(prev, next, meta.hazardsHit);
  }

  function pickChoice(n) {
    const btn = rootEl.querySelector(`[data-fk="${n}"]`);
    if (!btn || btn.disabled) return false;
    if (document.activeElement === btn) btn.click();
    else btn.focus();
    return true;
  }

  function moveFocus(dir, prefix) {
    const list = [...rootEl.querySelectorAll(`[data-fk^="${prefix}"]:not([disabled])`)];
    if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    list[i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length].focus();
  }

  const CLICK = {
    'toggle-rules': (s, f) => setFlags({ ...f, showRules: !f.showRules }),
    'close-rules': (s, f, t, e) => (e.target === t || t.tagName === 'BUTTON') && setFlags({ ...f, showRules: false }),
    'codex-tab': (s, f, t) => setFlags({ ...f, codexTab: t.dataset.tab }),
    'toggle-sfx': (s) => (audio.toggleMute(), setState({ ...s })),
    'random-seed': () => restartRun(randomSeedCode(), 'title'),
    'daily-seed': () => restartRun(getDailySeedCode(), 'title'),
    'enter-forge': startRun,
    'restart-seed': (s, f) => {
      // Mid-run NEW needs a second click within 3 s; it then goes to the title so seed/ascension can be chosen.
      if (RUN_PHASES.includes(s.phase) && !f.confirmNew) {
        clearTimeout(confirmTimer);
        confirmTimer = setTimeout(() => getFlags().confirmNew && setFlags({ ...getFlags(), confirmNew: false }), 3000);
        return setFlags({ ...f, confirmNew: true });
      }
      clearTimeout(confirmTimer);
      restartRun(randomSeedCode(), 'title');
    },
    'replay-tutorial': (s, f) => (replayTutorial(), setFlags({ ...f, showRules: false })),
    'new-run': () => (restartRun(randomSeedCode(), 'draft'), audio.playDraft()),
    'replay-seed': (s) => (restartRun(s.seed, 'draft'), audio.playDraft()),
    'go-title': (s) => restartRun(s.seed, 'title'),
    'set-asc': (s, f, t) => (audio.playSelect(Number(t.dataset.asc)), setAscension(Number(t.dataset.asc))),
    'pick-relic': (s, f, t) => (audio.playDraft(), setState(A.chooseDraftRelic(s, t.dataset.relicId))),
    'forge-rack': (s, f, t) => forgeResult(s, A.forgeTileByRackIndex(s, Number(t.dataset.index))),
    'unforge-pos': (s, f, t) => (audio.playReturn(), setState(A.unforgeTileAt(s, Number(t.dataset.pos)))),
    shuffle: (s) => (audio.playShuffle(), setState(A.shuffleRackOrder(s))),
    clear: (s) => (audio.playReturn(), setState(A.clearAnvilTiles(s))),
    'cancel-reforge': (s) => (audio.playReturn(), setState(A.toggleReforgeMode(s, false))),
    'toggle-reforge': (s) => setState(A.toggleReforgeMode(s)),
    'confirm-reforge': (s) => (audio.playReforge(), setState(A.commitReforgeSwap(s))),
    'cast-word': handleCast,
    'scrap-turn': (s) => {
      if (s.reforgeMode || !scrapInfo(s).allowed) return;
      const next = A.scrapTurnFallback(s);
      audio.playReturn();
      commit(s, next);
      afterTurn(s, next);
    },
    spark: (s) => {
      const next = A.useSpark(s);
      if (next.spark?.stage > (s.spark?.stage ?? 0)) audio.playDraft();
      else if (next.feedback) fx.onInvalid(rootEl.querySelector('.anvil-panel'));
      setState(next);
    },
    'spark-load': (s) => {
      const next = A.loadSparkWord(s);
      if (next === s) return;
      audio.playSelect(0);
      setState(next);
    },
    'tut-skip': (s, f) => (finishTutorial(), setFlags({ ...f })),
    route: (s, f, t) => (audio.playDraft(), setState(A.chooseRouteNode(s, t.dataset.nodeId))),
    buy: (s, f, t) => {
      const rect = t.getBoundingClientRect();
      const next = A.buyShopItem(s, t.dataset.slot);
      setState(next);
      if (next !== s && ((next.embers ?? 0) < (s.embers ?? 0) || next.pendingRelicReplace)) fx.onShopBuy(rect);
      else fx.onInvalid(rootEl.querySelector('.wares'));
    },
    sell: (s, f, t) => {
      const next = A.sellOwnedRelic(s, t.dataset.relicId);
      if (next !== s) audio.playShopBuy();
      setState(next);
    },
    reroll: (s) => (audio.playShuffle(), setState(A.rerollShop(s))),
    'leave-shop': (s) => (audio.playDraft(), setState(A.leaveShop(s))),
    rest: (s, f, t) => (audio.playReforge(), setState(A.chooseRestOption(s, t.dataset.opt, t.dataset.letter))),
    shrine: (s, f, t) => {
      if (t.dataset.opt === 'transmute' && s.shrine?.options?.find((o) => o.id === 'transmute')?.eligibleRelicIds?.length) return setFlags({ ...f, shrinePick: true });
      audio.playReforge();
      setState(A.chooseShrineOption(s, t.dataset.opt));
    },
    'shrine-back': (s, f) => setFlags({ ...f, shrinePick: false }),
    'shrine-relic': (s, f, t) => {
      flags_(f, { shrinePick: false });
      audio.playReforge();
      const next = A.chooseShrineOption(s, 'transmute', t.dataset.relicId);
      const lt = next.lastTransmute !== s.lastTransmute ? next.lastTransmute : null;
      flags_(f, { receipt: lt });
      setState(next);
    },
    'replace-drop': (s, f, t) => (audio.playShopBuy(), setState(A.resolveRelicReplace(s, t.dataset.relicId))),
    'replace-decline': (s) => (audio.playReturn(), setState(A.resolveRelicReplace(s, null))),
    'replace-cancel': (s) => (audio.playReturn(), setState(A.resolveRelicReplace(s, '__cancel__'))),
  };
  // Update flags without an extra render (the following setState renders).
  const flags_ = (f, patch) => Object.assign(f, patch);
  const RUN_PHASES = ['draft', 'map', 'shop', 'rest', 'shrine', 'battle'];
  let confirmTimer = 0;

  // The seed draft lives in flags (no re-render) so ascension/SFX/codex re-renders keep what was typed.
  rootEl.addEventListener('input', (e) => {
    if (e.target.id !== 'seed-input') return;
    getFlags().seedDraft = e.target.value;
    const s = getState();
    const d = normalizeSeed(e.target.value).slice(0, 18);
    const rb = rootEl.querySelector('.pb-ribbon');
    if (rb) rb.outerHTML = seedRibbon(d, s.ascension ?? 0, d !== s.seed);
  });

  // Scrap preview: mark the tiles that would leave the hand (extra vowel-refill swaps marked distinctly).
  const scrapMark = (e, on) => {
    if (!e.target.closest?.('[data-action="scrap-turn"]')) return;
    const i = on ? A.getScrapInfo(getState()) : null;
    rootEl.querySelectorAll('.rack [data-index]').forEach((el) => {
      const k = Number(el.dataset.index);
      el.classList.toggle('sx', !!i?.discardIndices?.includes(k) && !i.extraIndices.includes(k));
      el.classList.toggle('sx2', !!i?.extraIndices.includes(k));
    });
  };
  rootEl.addEventListener('mouseover', (e) => scrapMark(e, true));
  rootEl.addEventListener('focusin', (e) => scrapMark(e, true));
  rootEl.addEventListener('mouseout', (e) => scrapMark(e, false));
  rootEl.addEventListener('focusout', (e) => scrapMark(e, false));

  // Focusable relic tooltip: full rule + example for [data-tip] on hover or keyboard focus.
  const tip = document.createElement('div');
  tip.id = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  const showTip = (e) => {
    const t = e.target.closest?.('[data-tip]');
    tip.hidden = !t;
    if (!t) return;
    tip.textContent = t.dataset.tip;
    const r = t.getBoundingClientRect();
    tip.style.left = `${Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, r.left))}px`;
    tip.style.top = `${r.top - tip.offsetHeight - 6 < 4 ? r.bottom + 6 : r.top - tip.offsetHeight - 6}px`;
  };
  rootEl.addEventListener('mouseover', showTip);
  rootEl.addEventListener('focusin', showTip);
  for (const ev of ['mouseleave', 'focusout', 'click']) rootEl.addEventListener(ev, () => (tip.hidden = true));

  rootEl.addEventListener('click', (event) => {
    if (hold) return event.preventDefault();
    const t = event.target.closest('[data-action]');
    if (!t || t.disabled) return;
    if (getState().phase === 'battle') getFlags().receipt = null;
    CLICK[t.dataset.action]?.(getState(), getFlags(), t, event);
    // Mouse clicks in battle leave focus on <body> so TAB = Reforge and ENTER = cast keep working.
    if (event.detail > 0 && getState().phase === 'battle' && !getFlags().showRules) document.activeElement?.blur?.();
  });

  rootEl.addEventListener('contextmenu', (event) => {
    const t = event.target.closest('[data-action="forge-rack"]');
    if (!t) return;
    event.preventDefault();
    audio.playSelect(0);
    setState(A.toggleReforgeCandidate(getState(), Number(t.dataset.index)));
  });

  window.addEventListener('keydown', (event) => {
    if (hold) return event.preventDefault();
    const state = getState();
    const flags = getFlags();
    const active = document.activeElement;
    const tag = active?.tagName;
    const key = event.key;
    if (tag === 'INPUT' && key !== 'Enter') return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const stop = () => event.preventDefault();
    // Auto-repeat only for typing/undo in battle and arrow navigation; never for spending or screen-changing keys.
    if (event.repeat && !key.startsWith('Arrow') && !(state.phase === 'battle' && (key === 'Backspace' || /^[a-zA-Z]$/.test(key)))) {
      if (key !== 'Tab') stop();
      return;
    }
    const modal = flags.showRules || state.pendingRelicReplace;
    if (key === 'Tab' && modal) {
      stop();
      const items = [...[...rootEl.querySelectorAll('.modal-back')].at(-1).querySelectorAll('button:not([disabled]):not([tabindex="-1"]), [tabindex="0"]')];
      const i = items.indexOf(active);
      return items.at(event.shiftKey ? (i <= 0 ? -1 : i - 1) : (i + 1) % items.length)?.focus();
    }
    // A focused button activates natively on Enter/Space (battle: any focused button incl. rack tiles; menus: keyboard focus).
    if ((key === 'Enter' || key === ' ') && tag === 'BUTTON' && (state.phase === 'battle' || active.matches(':focus-visible'))) {
      if (state.phase === 'battle') flags.receipt = null;
      return;
    }

    if (key === '?' || (key === '/' && event.shiftKey)) {
      stop();
      return setFlags({ ...flags, showRules: !flags.showRules });
    }
    if (flags.showRules) {
      if (key === 'Escape') stop(), setFlags({ ...flags, showRules: false });
      else if ((key === 'ArrowLeft' || key === 'ArrowRight') && active?.getAttribute('role') === 'tab') {
        stop();
        const tabs = [...rootEl.querySelectorAll('[role="tab"]')].map((b) => b.dataset.tab);
        const tab = tabs[(tabs.indexOf(active.dataset.tab) + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        setFlags({ ...flags, codexTab: tab });
        rootEl.querySelector(`#cx-tab-${tab}`)?.focus();
      }
      return;
    }
    if (state.pendingRelicReplace) {
      if (/^[1-9]$/.test(key)) stop(), pickChoice(`d${key}`);
      else if (key === 'Escape') stop(), CLICK[state.pendingRelicSource?.source === 'shop' ? 'replace-cancel' : 'replace-decline'](state);
      else if (key === 'ArrowDown' || key === 'ArrowRight') stop(), moveFocus(1, 'd');
      else if (key === 'ArrowUp' || key === 'ArrowLeft') stop(), moveFocus(-1, 'd');
      return;
    }

    const phase = state.phase;
    if (phase === 'title') {
      // Let a focused menu button (e.g. DAILY) handle its own Enter activation.
      if (key === 'Enter') stop(), startRun();
      else if (tag !== 'INPUT' && (key === 'ArrowLeft' || key === 'ArrowRight')) stop(), setAscension(Math.max(-1, Math.min(5, (state.ascension ?? 0) + (key === 'ArrowRight' ? 1 : -1))));
      else if (tag !== 'INPUT' && key === '-') stop(), setAscension(-1);
      else if (tag !== 'INPUT' && /^[0-5]$/.test(key)) stop(), setAscension(Number(key));
      return;
    }
    if (phase === 'draft') {
      const offer = /^[1-3]$/.test(key) && state.draftOffers?.[Number(key) - 1];
      if (offer) stop(), CLICK['pick-relic'](state, flags, { dataset: { relicId: offer.id } });
      return;
    }
    if (phase === 'map' || phase === 'shop' || phase === 'rest' || phase === 'shrine') {
      if (/^[1-9]$/.test(key)) stop(), pickChoice(`c${key}`);
      else if (key === 'ArrowRight' || key === 'ArrowDown') stop(), moveFocus(1, 'c');
      else if (key === 'ArrowLeft' || key === 'ArrowUp') stop(), moveFocus(-1, 'c');
      else if (phase === 'shop' && key.toLowerCase() === 'r') stop(), rootEl.querySelector('[data-action="reroll"]:not([disabled])')?.click();
      else if (phase === 'shop' && (key === 'Escape' || key.toLowerCase() === 'l')) stop(), CLICK['leave-shop'](state);
      else if (phase === 'shrine' && key === 'Escape' && flags.shrinePick) stop(), CLICK['shrine-back'](state, flags);
      return;
    }
    if (phase === 'summary') {
      if (key === 'Enter') stop(), CLICK['new-run']();
      else if (key.toLowerCase() === 'r') stop(), CLICK['replay-seed'](state);
      else if (key.toLowerCase() === 't') stop(), CLICK['go-title'](state);
      return;
    }
    if (phase !== 'battle') return;
    flags.receipt = null;

    if (key === 'Tab') {
      // Tab = Reforge only when nothing is focused; any focused element (incl. rack tiles) keeps native Tab navigation.
      if (event.shiftKey || (active && active !== document.body)) return;
      return stop(), setState(A.toggleReforgeMode(state));
    }
    if (key === ' ') return stop(), CLICK.shuffle(state);
    if (key === 'Escape') {
      stop();
      active?.blur?.();
      return CLICK[state.reforgeMode ? 'cancel-reforge' : 'clear'](state);
    }
    if (key === 'Backspace') return stop(), audio.playReturn(), setState(A.popLastForgedTile(state));
    if (key === 'Enter') {
      stop();
      return state.reforgeMode ? CLICK['confirm-reforge'](state) : handleCast();
    }
    if (key === '0') {
      if (!state.reforgeMode && scrapInfo(state).allowed) stop(), CLICK['scrap-turn'](state);
      return;
    }
    if (key === '/' && !event.shiftKey) {
      stop();
      return (state.spark?.stage ?? 0) >= 1 ? CLICK['spark-load'](state) : CLICK.spark(state);
    }
    if (/^[1-9]$/.test(key)) return stop(), forgeResult(state, A.forgeTileByRackIndex(state, Number(key) - 1));
    if (/^[a-zA-Z]$/.test(key)) {
      stop();
      const next = A.forgeTileByLetter(state, key);
      if (next.anvilRackIndices.length <= state.anvilRackIndices.length && next.feedback) {
        setState(next);
        return fx.onInvalid(rootEl.querySelector('.anvil-panel'));
      }
      forgeResult(state, next);
    }
  });
}
