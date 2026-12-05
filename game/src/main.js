/**
 * Application bootstrap wiring offline lexicon, pure state machine, UI renderer, FX layer, and controls.
 */

import { createForgeAudio } from './audio/forge-sfx.js';
import { getDailySeedCode } from './core/seeded-rng.js';
import { createRunState, enterStarterDraft, recordsReady, setRunAscension } from './ui/actions.js';
import { bindGameControls } from './ui/controls.js';
import { createFx } from './ui/fx-canvas.js';
import { getWardenView } from './ui/pixel-sprites.js';
import { renderGame } from './ui/render.js';
import { buildLexicon, loadBundledRoots, loadBundledWords } from './lexicon/lexicon.js';

const ASC_KEY = 'spellsmith_asc';
const store = {
  get: () => {
    try {
      return Math.max(0, Math.min(5, Number(localStorage.getItem(ASC_KEY)) || 0));
    } catch {
      return 0;
    }
  },
  set: (v) => {
    try {
      localStorage.setItem(ASC_KEY, String(v));
    } catch {
      /* storage unavailable */
    }
  },
};

function fitShell(rootEl) {
  const z = Math.min(innerWidth / 1280, innerHeight / 760);
  rootEl.style.setProperty('--z', String(Math.max(0.5, z)));
}

async function bootSpellsmith() {
  const rootEl = document.getElementById('app');
  if (!rootEl) return;
  fitShell(rootEl);
  addEventListener('resize', () => fitShell(rootEl));

  const params = new URLSearchParams(window.location.search);
  const initialSeed = params.get('seed') ?? getDailySeedCode();

  rootEl.innerHTML = '<div class="booting">HEATING THE FORGE…</div>';
  const lexicon = buildLexicon(...await Promise.all([loadBundledWords(), loadBundledRoots()]));
  const audio = createForgeAudio();
  const fx = createFx({ audio, warden: getWardenView(), appEl: rootEl });

  let ascension = store.get();
  let state = createRunState(initialSeed, lexicon, ascension);
  let flags = { showRules: false, codexTab: 'rules', shrinePick: false };

  const render = () => renderGame(rootEl, state, flags, audio);
  const setState = (nextState) => {
    if (nextState.phase !== state.phase) flags.shrinePick = false;
    state = nextState;
    render();
  };
  const setFlags = (nextFlags) => {
    flags = nextFlags;
    render();
  };
  const restartRun = (seedCode, targetPhase = 'title', returnOnly = false) => {
    let next = createRunState(seedCode, lexicon, ascension);
    if (targetPhase === 'draft') next = enterStarterDraft(next);
    if (!returnOnly) setState(next);
    return next;
  };
  const setAscension = (level) => {
    ascension = level;
    store.set(level);
    setState(setRunAscension(state, level));
  };

  bindGameControls({ rootEl, getState: () => state, setState, getFlags: () => flags, setFlags, restartRun, audio, fx, setAscension });

  const mock = params.get('mock');
  if (mock) {
    const { buildMockState } = await import('./ui/dev-mock.js');
    state = buildMockState(mock, state, params);
  }
  render();
  recordsReady.then(render);
}

bootSpellsmith();
