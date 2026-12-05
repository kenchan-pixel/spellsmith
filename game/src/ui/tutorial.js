/**
 * 3-step first-run onboarding bubbles (non-blocking, skippable, shown once).
 */

const KEY = 'spellsmith_tutorial_done';
let done = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();
let latched = 0;
let anchor = null; // first tutorial fight: { key, t }

/** Per-run reset (called whenever a new run state is created). */
export function resetTutorialRun() {
  latched = 0;
  anchor = null;
}

/** Codex "Replay tutorial": shows the bubbles again from the next battle turn. */
export function replayTutorial() {
  done = false;
  resetTutorialRun();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}

export function finishTutorial() {
  done = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

/** 0 = hidden, otherwise the step to show for this battle state. */
export function tutorialStep(state, evalResult) {
  if (done || state.phase !== 'battle' || state.boss?.isElite) return 0;
  const key = `${state.actIndex}|${state.boss?.id}`;
  anchor ??= { key, t: state.turn };
  const turn = state.turn - anchor.t + 1;
  if (key !== anchor.key || turn > 2) {
    if (latched) finishTutorial();
    return 0;
  }
  const step = turn === 2 ? 3 : evalResult?.valid ? 2 : 1;
  latched = Math.max(latched, step);
  return turn === 1 ? Math.max(step, Math.min(latched, 2)) : 3;
}

const STEPS = [
  null,
  ['1/3 · FORGE', () => 'Type A–Z or click rack tiles to forge a 3+ letter word. The live damage formula sits under the anvil.'],
  ['2/3 · CARRY-OVER', () => "Unused tiles stay in hand next turn. Spend high tiles before the warning card's hazard hits them."],
  ['3/3 · REFORGE', (s) => `Bad letters or a curse coming? <b class="c-frost">REFORGE is FREE</b> (${s?.reforgesLeft ?? 2} left this fight): [TAB] with nothing focused, or right-click tiles. <b class="c-rust">[0] SCRAP</b> is different: it costs a turn for 0 DMG.`],
];

export function renderTutorial(step, state, hint = '') {
  if (!step) return '';
  const [title, body] = STEPS[step];
  return `<div class="tut tut-${step}" role="note"><b>${title}</b><p>${body(state)}${step < 3 && hint ? ` ${hint}` : ''}</p><button type="button" class="tut-skip" data-action="tut-skip">SKIP ✕</button></div>`;
}
