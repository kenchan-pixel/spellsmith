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
  if (state.actIndex > 0 || state.turn > 2) {
    if (latched) finishTutorial();
    return 0;
  }
  const step = state.turn === 2 ? 3 : evalResult?.valid ? 2 : 1;
  latched = Math.max(latched, step);
  return state.turn === 1 ? Math.max(step, Math.min(latched, 2)) : 3;
}

const STEPS = [
  null,
  ['1/3 · FORGE', 'Type A–Z or click rack tiles to forge a 3+ letter word. The live damage formula sits under the anvil.'],
  ['2/3 · CARRY-OVER', "Unused tiles stay in hand next turn. Spend high tiles before the warning card's hazard hits them."],
  ['3/3 · REFORGE', 'Bad letters or a curse coming? [TAB] or right-click tiles to REFORGE them for free.'],
];

export function renderTutorial(step) {
  if (!step) return '';
  const [title, body] = STEPS[step];
  return `<div class="tut tut-${step}" role="note"><b>${title}</b><p>${body}</p><button type="button" class="tut-skip" data-action="tut-skip">SKIP ✕</button></div>`;
}
