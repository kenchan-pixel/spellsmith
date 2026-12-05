/**
 * Shared HTML helpers, cross-render view memory and the relic card component used by several screens.
 */

import { relicSellValue } from './actions.js';
import { relicIcon } from './icons.js';
import { spriteIdOf, spriteURL } from './pixel-sprites.js';

export const esc = (t) => String(t ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
export const ascLabel = (level) => (level < 0 ? 'STORY' : `A${level}`);
export const kc = (k) => `<span class="keycap">${k}</span>`;
export const tilePts = (t) => (t.rusted ? 1 : t.basePoints + (t.bonusPoints ?? 0));
export const sellValue = (r) => r.sellValue ?? relicSellValue(r);
export const wardenImg = (b, cls = 'mini-w') => `<img class="${cls}" alt="" src="${spriteURL(spriteIdOf(b), b?.paletteVariant)}">`;

/** View memory that survives full re-renders (encounter counter, HP trail, focus/modal tracking, live-region text). */
export const mem = { phaseKey: '', turnKey: '', anvilLen: 0, hpKey: '', hp: 0, phase: '', enc: 0, live: '', modal: '', trigger: '', hint: null, sparkKey: '' };
/** Accessible + tooltip text for a relic: full rule and worked example. */
const relicTip = (r) => `${r.name} — ${r.ruleShort}${r.exampleWord ? ` · e.g. ${r.exampleWord}${r.exampleNote ? `: ${r.exampleNote}` : ''}` : ''}`;
export const tipAttr = (r) => `tabindex="0" data-tip="${esc(relicTip(r))}" aria-label="${esc(relicTip(r))}"`;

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
