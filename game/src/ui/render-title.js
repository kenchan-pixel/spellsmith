/**
 * Title screen: wordmark stage, rule cards, ascension picker and seed records ribbon.
 */

import { normalizeSeed } from '../core/seeded-rng.js';
import { ASCENSIONS as ASC_DATA, getSeedBest, getSeedBestAll, loadRecords } from './actions.js';
import { ascLabel, esc, kc } from './html.js';
import { pxIcon } from './icons.js';
import { pxText } from './pixel-sprites.js';

export const ASCENSIONS = ASC_DATA.map((a) => [a.title.toUpperCase(), a.detail, a.level]);
export const ascInfo = (level) => ASC_DATA.find((a) => a.level === level) ?? ASC_DATA[1];

/** Battle keys shown on the title (bindings live in controls.js): [key, action, alternative input]. */
const TITLE_KEYS = [['A–Z', 'Forge', 'CLICK'], ['BACKSPACE', 'Unforge'], ['SPACE', 'Shuffle'], ['TAB', 'Reforge'], ['/', 'Spark'], ['ENTER', 'Cast'], ['?', 'Rules']];
const controlsRow = () => `<section class="ctl-row" aria-label="Controls"><b>CONTROLS</b>${TITLE_KEYS.map(([k, act, alt]) => `<span>${kc(k)}${alt ? `<i>/ ${alt}</i>` : ''} ${act}</span>`).join('')}</section>`;

/** Seed record ribbon for one seed at one ascension (+ which other ascensions have records). */
export function seedRibbon(seed, asc, draft = false) {
  const pb = getSeedBest(seed, asc);
  const all = getSeedBestAll(seed);
  const other = Object.keys(all).sort((a, b) => Number(a) - Number(b)).filter((a) => Number(a) !== asc && all[a]?.runs > 0).map((a) => `${ascLabel(Number(a))}${all[a].wins ? '✓' : ''}`).join(' ');
  const who = `<b>${draft ? 'RECORDS FOR' : 'SEED BEST'} #${esc(seed || '?')} · ${ascLabel(asc)}</b>`;
  const tail = other ? ` <i class="dim">· ALSO ${other}</i>` : '';
  if (!(pb?.runs > 0)) return `<div class="pb-ribbon dim">${pxIcon('star', 20)}${who} NO RECORD YET${tail}</div>`;
  const res = pb.wins > 0 ? `GRADE ${esc(pb.bestGrade ?? '-')} · ${pb.bestTurns ?? '-'} TURNS` : `${pb.runs} RUN${pb.runs > 1 ? 'S' : ''} · NO CLEAR YET`;
  return `<div class="pb-ribbon">${pxIcon('star', 20)}${who} ${res} · BEST SPELL "${esc(pb.bestWord ?? '-')}" ${pb.bestDamage ?? 0}${Number.isInteger(pb.highestAscensionCleared) ? ` · ${ascLabel(pb.highestAscensionCleared)} CLEARED` : ''}${tail}</div>`;
}

export function renderTitle(state, flags) {
  const asc = state.ascension ?? 0;
  const crownTo = loadRecords()?.global?.highestAscensionCleared ?? null;
  const curAsc = ascInfo(asc);
  const d = flags.seedDraft == null ? state.seed : normalizeSeed(flags.seedDraft).slice(0, 18);
  const pbHtml = seedRibbon(d, asc, d !== state.seed);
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
    ${controlsRow()}
    <section class="panel asc-bar" aria-label="Ascension">
      <span class="lbl">DIFFICULTY</span>
      <div class="asc-btns">${ASC_DATA.map((a) => `<button type="button" class="asc-btn ${a.level < 0 ? 'story' : ''} ${a.level === asc ? 'on' : ''}" data-action="set-asc" data-asc="${a.level}" aria-pressed="${a.level === asc}">${crownTo !== null && a.level <= crownTo ? '<i class="crown"></i>' : ''}${ascLabel(a.level)}</button>`).join('')}</div>
      <span class="asc-desc"><b>${esc(curAsc.title.toUpperCase())}</b> ${esc(curAsc.detail)}${asc > 1 ? ' + all below' : ''}</span>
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
