/**
 * Between-Warden screens: relic draft, route map, peddler shop, hearth, shrine and relic-replace prompt.
 */

import { BOSS_GAUNTLET } from '../data/bosses.js';
import * as A from './actions.js';
import { pxIcon, relicIcon } from './icons.js';
import { pxText } from './pixel-sprites.js';
import { esc, kc, relicCard, sellValue, tipAttr, wardenImg } from './html.js';

const KIND = { elite: ['ELITE', 'k-elite'], shop: ['PEDDLER', 'k-shop'], rest: ['HEARTH', 'k-rest'], shrine: ['SHRINE', 'k-shrine'] };

const feedback = (s) => (s.feedback?.text ? `<p class="banner ${s.feedback.kind ?? ''}">${esc(s.feedback.text)}</p>` : '');
const ownedStrip = (s, sell = false) =>
  `<div class="owned-strip"><span class="lbl">RELICS ${s.relics.length}/${s.maxRelicSlots ?? 5}</span>${s.relics
    .map((r) => (sell
      ? `<button type="button" class="chip sell" data-action="sell" data-relic-id="${esc(r.id)}" title="Sell ${esc(r.name)}">${relicIcon(r)}${esc(r.name)} <b>SELL +${sellValue(r)}</b></button>`
      : `<span class="chip" ${tipAttr(r)}>${relicIcon(r)}${esc(r.name)}</span>`))
    .join('')}</div>`;

const emberBig = (s) => `<span class="embers big">${pxIcon('flame', 30)}<b>${s.embers ?? 0}</b> EMBERS</span>`;

function trail(s, ci) {
  const visited = s.routeMap?.visited ?? [];
  return `<div class="trailmap" aria-hidden="true">${BOSS_GAUNTLET.map((b, i) => {
    const done = i <= ci;
    const v = visited.find((x) => x.crossroadsIndex === i);
    const cross = i < BOSS_GAUNTLET.length - 1
      ? `<i class="path ${i < ci ? 'lit' : ''}"></i><span class="xnode ${i === ci ? 'here' : v ? 'seen' : ''}">${i === ci ? pxIcon('flame', 30) : v ? pxIcon(v.kind, 20) : '◆'}</span><i class="path ${i < ci ? 'lit' : ''}"></i>`
      : '';
    return `<span class="fort ${done ? 'done' : ''}">${pxIcon('fort', 40)}<b>${b.roman}</b><small>${esc(b.name.replace(/^THE /, ''))}</small></span>${cross}`;
  }).join('')}</div>`;
}

export function renderDraft(state) {
  const max = state.maxRelicSlots ?? 3;
  return `<main class="screen draft-screen">
    <div class="screen-head">${pxText(state.draftTitle ?? 'CHOOSE A RELIC', 4)}<span class="pill">${state.relics.length} / ${max} RELIC SLOTS</span></div>
    <p class="banner">${esc(state.draftSubtitle ?? '')}</p>
    <section class="cards3">${(state.draftOffers ?? []).map((r, i) => relicCard(r, i, { owned: state.relics })).join('')}</section>
    <div class="owned-strip"><span class="lbl">OWNED</span>${state.relics.length ? state.relics.map((r) => `<span class="chip" ${tipAttr(r)}>${relicIcon(r)}${esc(r.name)}</span>`).join('') : '<span class="dim">NONE YET — CHOOSE A STARTER</span>'}</div>
  </main>`;
}

export function renderMap(s) {
  const rm = s.routeMap ?? {};
  const ci = rm.crossroadsIndex ?? 0;
  const next = BOSS_GAUNTLET[ci + 1];
  const cards = (rm.choices ?? []).map((c, i) => {
    const [label, cls] = KIND[c.kind] ?? [String(c.kind).toUpperCase(), ''];
    const ep = c.elitePreview && typeof c.elitePreview === 'object' ? c.elitePreview : null;
    const pas = ep ? [ep.passive, ep.passiveText].filter(Boolean).join(': ') : '';
    const info = ep
      ? `<p class="card-rule"><b>${ep.maxHp} HP · ${ep.turns} TURNS${ep.baseShield ? ` · ${ep.baseShield} SHIELD` : ''}</b>${pas ? `<br>${esc(pas)}` : ''}</p>
      <p class="card-ex">WIN: ${esc(String(c.subtitle ?? '').split(' · ')[0])} · DRAFT: 3 RELICS, ≥1 RARE+ · <b class="c-hp">A LOSS ENDS THE RUN</b></p>`
      : `<p class="card-rule">${esc(c.subtitle)}</p><p class="card-ex">&nbsp;</p>`;
    return `<button type="button" class="card node-card ${cls}" data-action="route" data-node-id="${esc(c.id)}" data-fk="c${i + 1}">
      <div class="node-ico">${ep ? wardenImg(ep, 'node-w') : pxIcon(c.kind, 60)}</div>
      <span class="kind">${label}</span>
      <div class="card-name">${esc(c.title)}</div>
      ${info}
      ${c.dangerTag ? `<span class="chip danger">${esc(c.dangerTag)}</span>` : ''}
      <div class="card-cue"><span>TRAVEL</span>${kc(i + 1)}</div>
    </button>`;
  }).join('');
  const fin = next?.id === 'last_word' ? A.getWardenPreview(s.ascension ?? 0).find((w) => w.id === 'last_word') : null;
  return `<main class="screen map-screen">
    <div class="screen-head">${pxText(`CROSSROADS ${ci + 1}`, 4)}<span class="sub">${next ? `NEXT WARDEN · ACT ${next.roman} · ${esc(next.name)}` : 'THE FINAL ROAD'}</span>${emberBig(s)}</div>
    <section class="panel">${trail(s, ci)}</section>
    ${fin ? `<p class="banner foreshadow">${pxIcon('skull', 20)} AHEAD: <b>${esc(fin.name)}</b> · ${fin.maxHp} HP · ${fin.turns} TURNS${fin.baseShield ? ` · ${fin.baseShield} SHIELD` : ''} · ${fin.track.map((t) => `T${t.turn} ${esc(t.label)}`).join(' · ')}${fin.passive ? ` · ${esc(fin.passive.label)}` : ''}</p>` : ''}
    ${feedback(s)}
    <section class="cards3">${cards || '<p class="dim">No paths…</p>'}</section>
    ${ownedStrip(s)}
  </main>`;
}

export function renderShop(s) {
  const shop = s.shop ?? { items: [], rerollCost: 15 };
  const em = s.embers ?? 0;
  const full = s.relics.length >= (s.maxRelicSlots ?? 5);
  const items = shop.items.map((it, i) => {
    const q = it.sold ? null : A.getShopQuote(s, it.slotId);
    const poor = !!q && !q.affordable;
    const body = it.kind === 'gild'
      ? `<div class="node-ico"><span class="tile t1 demo">${pxText(it.letter ?? '?', 6, 't-let')}<span class="t-pts gild">+${it.bonus ?? 2}</span></span><span class="badge">GILD</span></div>
         <div class="card-name">GILD LETTER ${esc(it.letter ?? '')}</div><p class="card-rule">Permanently +${it.bonus ?? 2} pt to 2 copies of ${esc(it.letter ?? '')} in your bag.</p>`
      : `<div class="node-ico">${relicIcon(it.relic, 60)}<span class="badge k-${it.relic?.kind}">${esc(it.relic?.badge ?? '')}</span></div>
         <div class="card-name">${esc(it.relic?.name ?? 'RELIC')}</div><div class="chips"><span class="chip rar">${(it.relic?.rarity ?? 'common').toUpperCase()}</span><span class="chip">${esc(it.relic?.tag ?? '')}</span></div><p class="card-rule">${esc(it.relic?.ruleShort ?? '')}</p>${q?.needsReplace ?? (full && !it.sold) ? '<p class="card-ex c-gold">SLOTS FULL · BUYING ASKS YOU TO REPLACE A RELIC</p>' : ''}`;
    return `<button type="button" class="card ware r-${it.relic?.rarity ?? 'gild'} ${it.sold ? 'sold' : ''} ${poor ? 'poor' : ''}" data-action="buy" data-slot="${esc(it.slotId)}" data-fk="c${i + 1}" ${it.sold ? 'disabled' : ''} ${poor ? 'aria-disabled="true"' : ''}>
      ${body}
      <div class="card-cue"><span class="price">${pxIcon('coin', 20)}${it.sold ? 'SOLD' : q.cost ?? it.cost}${poor ? ` <em class="need">NEED ${q.shortBy} MORE</em>` : ''}</span>${kc(i + 1)}</div>
    </button>`;
  }).join('');
  return `<main class="screen shop-screen">
    <div class="screen-head">${pxIcon('coin', 40)}${pxText('THE PEDDLER', 4)}<span class="sub">BUY · GILD · SELL — MIND YOUR EMBERS</span>${emberBig(s)}</div>
    ${feedback(s)}
    <section class="wares n${shop.items.length}">${items}</section>
    ${ownedStrip(s, true)}
    <div class="sum-actions">
      <button type="button" class="btn" data-action="reroll" ${em < shop.rerollCost ? 'disabled' : ''}>[R] REROLL · ${shop.rerollCost}</button>
      <button type="button" class="btn cta" data-action="leave-shop">[ESC] LEAVE SHOP →</button>
    </div>
  </main>`;
}

const OPT_ICON = { bellows: 'flame', temper: 'hammer', embers: 'coin', transmute: 'mirror', gold_vein: 'gem', pass: 'feather' };
function optionCards(opts, action, off = () => '') {
  return opts.map((o, i) => `<button type="button" class="card opt-card" data-action="${action}" data-opt="${esc(o.id)}" ${o.letter ? `data-letter="${esc(o.letter)}"` : ''} data-fk="c${i + 1}" ${off(o) ? 'disabled' : ''}>
      <div class="node-ico">${o.letter ? `<span class="tile t1 demo">${pxText(o.letter, 6, 't-let')}<span class="t-pts gild">+1</span></span>` : pxIcon(OPT_ICON[o.id] ?? o.id, 60)}</div>
      <div class="card-name">${esc(o.title)}</div>
      <p class="card-rule">${esc(o.detail)}</p>
      <div class="card-cue"><span>${off(o) ? esc(off(o)) : 'CHOOSE'}</span>${kc(i + 1)}</div>
    </button>`).join('');
}

export function renderRest(s) {
  return `<main class="screen rest-screen">
    <div class="screen-head">${pxIcon('flame', 40)}${pxText('THE HEARTH', 4)}<span class="sub">REST BY THE FIRE · PICK ONE FREE BOON</span>${emberBig(s)}</div>
    ${feedback(s)}
    <section class="cards3 n${s.rest?.options?.length ?? 3}">${optionCards(s.rest?.options ?? [], 'rest')}</section>
    ${ownedStrip(s)}
  </main>`;
}

export function renderShrine(s, flags = {}) {
  const picking = flags.shrinePick;
  const opts = s.shrine?.options ?? [];
  const ok = opts.find((o) => o.id === 'transmute')?.eligibleRelicIds;
  const pickable = ok ? s.relics.filter((r) => ok.includes(r.id)) : s.relics;
  const body = picking
    ? `<p class="banner">TRANSMUTE · CHOOSE A RELIC TO OFFER (it becomes a random higher-rarity relic) <button type="button" class="btn sm" data-action="shrine-back">[ESC] BACK</button></p>
       <section class="cards3 wrap">${pickable.map((r, i) => relicCard(r, i, { action: 'shrine-relic', fk: `c${i + 1}` })).join('')}</section>`
    : `<section class="cards3 n${opts.length}">${optionCards(opts, 'shrine', (o) => (o.id === 'transmute' && ok && !ok.length ? 'NO ELIGIBLE RELIC' : ''))}</section>`;
  return `<main class="screen shrine-screen">
    <div class="screen-head">${pxIcon('eye', 40)}${pxText('RUNIC SHRINE', 4)}<span class="sub">THE RUNES OFFER A GAMBLE</span>${emberBig(s)}</div>
    ${feedback(s)}
    ${body}
    ${picking ? '' : ownedStrip(s)}
  </main>`;
}

export function renderRelicReplace(s) {
  const inc = s.pendingRelicReplace;
  const src = s.pendingRelicSource;
  const shopBuy = src?.source === 'shop';
  // Nothing is charged until a relic is traded in (engine lists each trade-in value).
  const em = s.embers ?? 0;
  const pill = (r) => {
    const t = src?.tradeIn?.[r.id] ?? sellValue(r);
    if (!shopBuy || src.cost == null) return `DROP +${t}`;
    const net = src.cost - t;
    return `PAY ${src.cost} − ${t} = ${net} · LEFT ${em - net}`;
  };
  return `<div class="modal-back replace">
    <div class="modal panel" role="dialog" aria-modal="true" aria-label="Relic slots full">
      <div class="modal-head">${pxText('SLOTS FULL', 3)}<span class="sub">${shopBuy ? 'TRADE IN A RELIC FOR ITS SELL VALUE, OR CANCEL THE PURCHASE' : 'CHOOSE A RELIC TO DROP (50% REFUND) OR DECLINE THE NEW ONE'}</span></div>
      <div class="replace-grid">
        <div class="incoming"><span class="lbl">INCOMING</span>${relicCard(inc, 0, { action: 'noop', extra: 'tabindex="-1"', key: '★' })}</div>
        <div class="drop-list">${s.relics.map((r, i) => `<button type="button" class="relic-row drop r-${r.rarity ?? 'common'}" data-action="replace-drop" data-relic-id="${esc(r.id)}" data-fk="d${i + 1}">${kc(i + 1)}${relicIcon(r)}<div class="rr-txt"><b>${esc(r.name)}</b><span>${esc(r.ruleShort)}</span></div><span class="rr-pill">${pill(r)}</span></button>`).join('')}
          ${shopBuy ? `<button type="button" class="btn" data-action="replace-cancel" data-fk="d0">[ESC] CANCEL · NOTHING CHARGED</button>` : '<button type="button" class="btn" data-action="replace-decline" data-fk="d0">[ESC] DECLINE · +25 EMBERS</button>'}
        </div>
      </div>
    </div>
  </div>`;
}
