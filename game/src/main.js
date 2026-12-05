/**
 * Application bootstrap wiring offline lexicon, pure state machine, UI renderer, and controls.
 */

import { createForgeAudio } from './audio/forge-sfx.js';
import { createRunState, enterStarterDraft } from './core/game-engine.js';
import { getDailySeedCode } from './core/seeded-rng.js';
import { bindGameControls } from './ui/controls.js';
import { renderGame } from './ui/render.js';
import { buildLexicon, loadBundledRoots, loadBundledWords } from './lexicon/lexicon.js';

async function bootSpellsmith() {
  const rootEl = document.getElementById('app');
  if (!rootEl) return;

  const params = new URLSearchParams(window.location.search);
  const initialSeed = params.get('seed') ?? getDailySeedCode();

  rootEl.textContent = 'HEATING THE FORGE…';
  const lexicon = buildLexicon(...await Promise.all([loadBundledWords(), loadBundledRoots()]));
  const audio = createForgeAudio();

  let state = createRunState(initialSeed, lexicon);
  let flags = { showRules: false };

  const render = () => renderGame(rootEl, state, flags, audio);

  const setState = (nextState) => {
    state = nextState;
    render();
  };

  const setFlags = (nextFlags) => {
    flags = nextFlags;
    render();
  };

  const restartRun = (seedCode, targetPhase = 'title', returnOnly = false) => {
    let next = createRunState(seedCode, lexicon);
    if (targetPhase === 'draft') next = enterStarterDraft(next);
    if (!returnOnly) setState(next);
    return next;
  };

  bindGameControls({
    rootEl,
    getState: () => state,
    setState,
    getFlags: () => flags,
    setFlags,
    restartRun,
    audio,
  });

  render();
}

bootSpellsmith();
