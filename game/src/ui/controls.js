/**
 * Keyboard & mouse input controller binding player actions to pure engine transitions.
 */

import {
  castForgedWord,
  chooseDraftRelic,
  clearAnvilTiles,
  commitReforgeSwap,
  enterStarterDraft,
  evaluateCurrentAnvil,
  forgeTileByLetter,
  forgeTileByRackIndex,
  hasAnyPlayableWord,
  popLastForgedTile,
  scrapTurnFallback,
  shuffleRackOrder,
  toggleReforgeCandidate,
  toggleReforgeMode,
  unforgeTileAt,
} from '../core/game-engine.js';
import { getDailySeedCode, normalizeSeed, randomSeedCode } from '../core/seeded-rng.js';

/** Attach unified click, contextmenu, and keyboard handlers for #app. */
export function bindGameControls({ rootEl, getState, setState, getFlags, setFlags, restartRun, audio }) {
  function handleCast() {
    const prev = getState();
    const evalBefore = evaluateCurrentAnvil(prev);
    const next = castForgedWord(prev);
    if (next === prev) return;
    setState(next);
    if (next.boss && prev.boss && next.boss.hp < prev.boss.hp) {
      audio.playCast(evalBefore?.pierced, next.boss.hp <= 0);
    } else if (next.feedback?.kind === 'error' || next.feedback?.kind === 'frost') {
      audio.playInvalid();
    }
  }

  rootEl.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const state = getState();
    const flags = getFlags();

    if (action === 'toggle-rules') {
      setFlags({ ...flags, showRules: !flags.showRules });
      return;
    }
    if (action === 'close-rules') {
      if (event.target === target || target.tagName === 'BUTTON') {
        setFlags({ ...flags, showRules: false });
      }
      return;
    }
    if (action === 'toggle-sfx') {
      audio.toggleMute();
      setState({ ...state });
      return;
    }
    if (action === 'random-seed') {
      const code = randomSeedCode();
      restartRun(code, 'title');
      return;
    }
    if (action === 'daily-seed') {
      const code = getDailySeedCode();
      restartRun(code, 'title');
      return;
    }
    if (action === 'enter-forge') {
      const input = rootEl.querySelector('#seed-input');
      const seedVal = normalizeSeed(input ? input.value : state.seed);
      const fresh = restartRun(seedVal, 'draft', true);
      audio.playDraft();
      setState(fresh);
      return;
    }
    if (action === 'restart-seed') {
      restartRun(randomSeedCode(), 'draft');
      audio.playDraft();
      return;
    }
    if (action === 'new-run') {
      restartRun(randomSeedCode(), 'draft');
      audio.playDraft();
      return;
    }
    if (action === 'replay-seed') {
      restartRun(state.seed, 'draft');
      audio.playDraft();
      return;
    }
    if (action === 'go-title') {
      restartRun(state.seed, 'title');
      return;
    }
    if (action === 'pick-relic') {
      const next = chooseDraftRelic(state, target.dataset.relicId);
      audio.playDraft();
      setState(next);
      return;
    }
    if (action === 'forge-rack') {
      const idx = Number(target.dataset.index);
      const next = forgeTileByRackIndex(state, idx);
      if (next.anvilRackIndices.length > state.anvilRackIndices.length) {
        audio.playSelect(next.anvilRackIndices.length - 1);
      } else if (next.feedback?.kind === 'frost') {
        audio.playInvalid();
      } else {
        audio.playReturn();
      }
      setState(next);
      return;
    }
    if (action === 'unforge-pos') {
      const pos = Number(target.dataset.pos);
      audio.playReturn();
      setState(unforgeTileAt(state, pos));
      return;
    }
    if (action === 'shuffle') {
      audio.playShuffle();
      setState(shuffleRackOrder(state));
      return;
    }
    if (action === 'clear') {
      audio.playReturn();
      setState(clearAnvilTiles(state));
      return;
    }
    if (action === 'toggle-reforge') {
      setState(toggleReforgeMode(state));
      return;
    }
    if (action === 'confirm-reforge') {
      const next = commitReforgeSwap(state);
      audio.playReforge();
      setState(next);
      return;
    }
    if (action === 'cast-word') {
      handleCast();
      return;
    }
    if (action === 'scrap-turn') {
      audio.playReturn();
      setState(scrapTurnFallback(state));
    }
  });

  rootEl.addEventListener('contextmenu', (event) => {
    const target = event.target.closest('[data-action="forge-rack"]');
    if (!target) return;
    event.preventDefault();
    const idx = Number(target.dataset.index);
    audio.playSelect(0);
    setState(toggleReforgeCandidate(getState(), idx));
  });

  window.addEventListener('keydown', (event) => {
    const state = getState();
    const flags = getFlags();
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' && event.key !== 'Enter') return;
    // A held Enter must not auto-confirm the 0-DMG warning or chain casts.
    if (event.repeat && event.key === 'Enter') {
      event.preventDefault();
      return;
    }

    if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
      event.preventDefault();
      setFlags({ ...flags, showRules: !flags.showRules });
      return;
    }

    if (flags.showRules) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setFlags({ ...flags, showRules: false });
      }
      return;
    }

    if (state.phase === 'title') {
      // Let a focused menu button (e.g. DAILY) handle its own Enter activation.
      if (event.key === 'Enter' && activeTag !== 'BUTTON') {
        event.preventDefault();
        const input = rootEl.querySelector('#seed-input');
        const seedVal = normalizeSeed(input ? input.value : state.seed);
        const next = restartRun(seedVal, 'draft', true);
        audio.playDraft();
        setState(next);
      }
      return;
    }

    if (state.phase === 'draft') {
      if (event.key === '1' || event.key === '2' || event.key === '3') {
        const offer = state.draftOffers[Number(event.key) - 1];
        if (offer) {
          event.preventDefault();
          audio.playDraft();
          setState(chooseDraftRelic(state, offer.id));
        }
      }
      return;
    }

    if (state.phase === 'summary') {
      if (event.key === 'Enter' && activeTag !== 'BUTTON') {
        event.preventDefault();
        audio.playDraft();
        restartRun(randomSeedCode(), 'draft');
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        audio.playDraft();
        restartRun(state.seed, 'draft');
      } else if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        restartRun(state.seed, 'title');
      }
      return;
    }

    // Battle keyboard shortcuts.
    if (event.key === 'Tab') {
      event.preventDefault();
      setState(toggleReforgeMode(state));
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      audio.playShuffle();
      setState(shuffleRackOrder(state));
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (state.reforgeMode) setState(toggleReforgeMode(state, false));
      else {
        audio.playReturn();
        setState(clearAnvilTiles(state));
      }
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      audio.playReturn();
      setState(popLastForgedTile(state));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (state.reforgeMode) {
        const next = commitReforgeSwap(state);
        audio.playReforge();
        setState(next);
      } else {
        handleCast();
      }
      return;
    }
    if (event.key === '0') {
      if (!state.reforgeMode && (state.reforgesLeft === 0 || !hasAnyPlayableWord(state))) {
        event.preventDefault();
        audio.playReturn();
        setState(scrapTurnFallback(state));
      }
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      const idx = Number(event.key) - 1;
      const next = forgeTileByRackIndex(state, idx);
      if (next.anvilRackIndices.length > state.anvilRackIndices.length) {
        audio.playSelect(next.anvilRackIndices.length - 1);
      } else if (next.feedback?.kind === 'frost') {
        audio.playInvalid();
      }
      setState(next);
      return;
    }
    if (/^[a-zA-Z]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const next = forgeTileByLetter(state, event.key);
      if (next.anvilRackIndices.length > state.anvilRackIndices.length) {
        audio.playSelect(next.anvilRackIndices.length - 1);
      } else if (next.feedback) {
        audio.playInvalid();
      }
      setState(next);
    }
  });
}
