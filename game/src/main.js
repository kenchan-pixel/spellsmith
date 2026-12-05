/**
 * Application bootstrap wiring offline lexicon + pixel art, pure state machine, UI renderer, FX layer, and controls.
 */

import { createForgeAudio } from './audio/forge-sfx.js';
import { getDailySeedCode, normalizeSeed } from './core/seeded-rng.js';
import { createRunState, enterStarterDraft, setRunAscension } from './ui/actions.js';
import { bindGameControls } from './ui/controls.js';
import { createFx } from './ui/fx-canvas.js';
import { parsePixelArt } from './ui/pixel-art.js';
import { getWardenView } from './ui/pixel-sprites.js';
import { esc } from './ui/html.js';
import { renderGame } from './ui/render.js';
import { resetTutorialRun } from './ui/tutorial.js';
import { buildLexicon } from './lexicon/lexicon.js';

const ASC_KEY = 'spellsmith_asc';
const store = {
  get: () => {
    try {
      const raw = localStorage.getItem(ASC_KEY);
      if (raw === null) return 0;
      const n = Number(raw);
      return Number.isInteger(n) ? Math.max(-1, Math.min(5, n)) : 0;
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

/** Fetch a bundled data file, failing loudly with its name (no silent empty lexicon). */
async function fetchData(name) {
  let res;
  try {
    res = await fetch(`./data/${name}`);
  } catch {
    res = null;
  }
  if (!res?.ok) throw new Error(name);
  return res.text();
}

async function loadAssets(rootEl) {
  for (;;) {
    rootEl.innerHTML = '<div class="booting">HEATING THE FORGE…</div>';
    try {
      const [words, roots, pixels] = await Promise.all(['words.txt', 'roots.txt', 'pixels.txt'].map(fetchData));
      try {
        parsePixelArt(pixels);
      } catch {
        throw new Error('pixels.txt');
      }
      // words.txt packs the public word list one line per initial letter, words separated by spaces.
      return buildLexicon(words.split(/\s+/), roots);
    } catch (err) {
      rootEl.innerHTML = `<div class="booting boot-err" role="alert"><b>THE FORGE WON'T LIGHT</b><p>Could not load <code>data/${esc(err.message)}</code>. Serve the game folder over HTTP (e.g. <code>npx serve game</code>) and try again.</p><button type="button" class="btn cta" id="boot-retry">RETRY</button></div>`;
      const btn = rootEl.querySelector('#boot-retry');
      btn.focus();
      await new Promise((ok) => btn.addEventListener('click', ok, { once: true }));
    }
  }
}

async function bootSpellsmith() {
  const rootEl = document.getElementById('app');
  if (!rootEl) return;
  fitShell(rootEl);
  addEventListener('resize', () => fitShell(rootEl));

  const params = new URLSearchParams(window.location.search);
  const initialSeed = params.get('seed') ? normalizeSeed(params.get('seed')).slice(0, 18) || getDailySeedCode() : getDailySeedCode();

  const lexicon = await loadAssets(rootEl);
  const audio = createForgeAudio();
  const fx = createFx({ audio, warden: getWardenView(), appEl: rootEl });

  let ascension = store.get();
  let state = createRunState(initialSeed, lexicon, ascension);
  let flags = { showRules: false, codexTab: 'rules', shrinePick: false };

  const render = () => renderGame(rootEl, state, flags, audio);
  const setState = (nextState) => {
    if (nextState.phase !== state.phase) flags.shrinePick = false;
    const b = state.boss;
    const nb = nextState.boss;
    if ((nextState.phase === 'battle') !== (state.phase === 'battle') || (nextState.phase === 'battle' && (nb?.id !== b?.id || nextState.actIndex !== state.actIndex))) fx.reset();
    state = nextState;
    render();
  };
  const setFlags = (nextFlags) => {
    flags = nextFlags;
    render();
  };
  const restartRun = (seedCode, targetPhase = 'title', returnOnly = false) => {
    let next = createRunState(seedCode, lexicon, ascension);
    resetTutorialRun();
    fx.reset();
    flags.seedDraft = null;
    flags.confirmNew = false;
    flags.receipt = null;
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

  render();
}

bootSpellsmith();
