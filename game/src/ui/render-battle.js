/**
 * Battle screen: Warden arena, relic sidebar, spell anvil with the live damage formula, and the forge rack.
 */

import { evaluateCurrentAnvil, getCommonOpeningHint, getRackInsight, getScrapInfo, getSparkState, getTurnTrack, predictKeptHazardTargets } from './actions.js';
import { esc, mem, tilePts, tipAttr } from './html.js';
import { pxIcon, relicIcon } from './icons.js';
import { anvilURL, pxText } from './pixel-sprites.js';
import { renderTutorial, tutorialStep } from './tutorial.js';

function renderArena(state, ev) {
  const { boss, turn } = state;
  const rules = ev.turnRules;
  const hpPct = (boss.hp / boss.maxHp) * 100;
  const prev = ev.valid ? Math.min(boss.hp, ev.finalDamage) : 0;
  const afterPct = Math.max(0, ((boss.hp - prev) / boss.maxHp) * 100);
  const hpKey = `${mem.enc}|${state.actIndex}|${boss.id}|${boss.isElite ? 1 : 0}`;
  let trail = '';
  if (mem.hpKey === hpKey && mem.hp > boss.hp) {
    trail = `<div class="hp-trail" style="width:${((mem.hp / boss.maxHp) * 100).toFixed(1)}%;--to:${hpPct.toFixed(1)}%"></div>`;
  }
  mem.hpKey = hpKey;
  mem.hp = boss.hp;
  const countered = ev.shieldCountered ?? ev.pierced;
  const shCls = rules.shield === 0 ? 'none' : countered ? 'pierced' : '';
  const shTxt = rules.shield === 0 ? 'NO SHIELD' : countered ? `✓ PIERCED · ${rules.shield} IGNORED` : `SHIELD ${rules.shield} · ${rules.pierceMinLen > 0 ? `${rules.pierceMinLen}+ PIERCES` : 'NO PIERCE'}`;
  const pas = boss.passive;
  const open = rules.label === 'OPEN';
  const track = getTurnTrack(state).map((t) => `<div class="tstep ${t.past ? 'past' : t.current ? 'cur' : ''}" title="${esc(t.detail)}"><b>T${t.turn}</b>${esc(t.label)}</div>`).join('');
  const used = pas?.label === 'EPILOGUE' && boss.usedWords?.length ? `<span class="used">USED: ${boss.usedWords.map(esc).join(' · ')}</span>` : '';
  const lethal = ev.valid && ev.isLethal;
  return `<section class="panel arena ${boss.isElite ? 'elite' : ''}" aria-label="Warden">
    <div class="stage-frame"><div class="warden-slot"></div>${boss.isElite ? '<div class="elite-tag">ELITE</div>' : `<div class="act-tag">ACT ${boss.roman ?? ''}</div>`}</div>
    <div class="arena-info">
      <div class="boss-head">
        <div><h1 class="boss-name">${pxText(boss.name, 3)}</h1><div class="boss-sub">${esc(boss.subtitle ?? '')}</div></div>
        <div class="turn-pill ${turn >= boss.turns ? 'urgent' : ''}">TURN ${turn}/${boss.turns}${turn === boss.turns ? ' · FINAL' : ''}</div>
      </div>
      ${pas ? `<div class="passive" title="${esc(pas.text)}"><b>PASSIVE${pas.label ? ` · ${esc(pas.label)}` : ''}</b> ${esc(pas.text)}${used}</div>` : ''}
      ${boss.isElite ? `<div class="elite-banner">${pxIcon('skull', 20)} ELITE · A LOSS ENDS THE RUN · WIN: EMBERS + 3-RELIC DRAFT (≥1 RARE+) · NOT GRADED</div>` : ''}
      <div class="track">${track}</div>
      <div class="hp-row">
        <div class="hp-bar"><div class="hp-fill" style="width:${afterPct.toFixed(1)}%"></div>${trail}<div class="hp-prev" style="left:${afterPct.toFixed(1)}%;width:${(hpPct - afterPct).toFixed(1)}%"></div>
          <div class="hp-text"><span>HP ${boss.hp}/${boss.maxHp}${prev > 0 ? ` → ${boss.hp - prev}` : ''}</span>${lethal ? `<span class="lethal">LETHAL −${ev.finalDamage}</span>` : prev > 0 ? `<span>−${ev.finalDamage}</span>` : ''}</div>
        </div>
        <div class="shield ${shCls}">${shTxt}</div>
      </div>
      <div class="intel-row">
        <div class="intel"><b>THIS TURN · ${open ? 'OPEN' : esc(rules.activeRuleBadge)}</b><p>${open ? 'No extra hazard this turn.' : esc(rules.activeRuleDetail)}</p></div>
        ${lethal ? '<div class="intel calm"><b>☠ LETHAL — NO NEXT TURN</b><p>This spell ends the fight; hazards and carry-over no longer matter.</p></div>' : `<div class="intel ${rules.nextTurnSeverity ?? ''}"><b>⚠ ${esc(rules.nextTurnTitle)}</b><p>${esc(rules.nextTurnBody)}</p></div>`}
      </div>
    </div>
  </section>`;
}

const fx2 = (n) => +Number(n).toFixed(2);
/** One entry per multiplier relic: applied factor + HEX/CAP tag. */
function multTag(m, ev) {
  if (ev.hexSuppressed) return { cls: 'hexed', pill: `×${m.factor} HEX`, text: `<s>×${m.factor}</s> ${esc(m.name)} HEXED` };
  const af = fx2(m.appliedFactor ?? m.factor);
  if (af < m.factor) return { cls: 'capped', pill: `×${af} CAP`, text: `×${af} (was ×${m.factor}) ${esc(m.name)} CAP` };
  return { cls: 'lit', pill: `×${m.factor}`, text: `×${m.factor} ${esc(m.name)}` };
}

/** Relic slots + forge log; a tutorial bubble takes the empty slots' place so it never covers owned relics. */
function renderSide(state, ev, tut = '') {
  const add = new Map(ev.additives.map((a) => [a.id, a]));
  const mult = new Map(ev.multipliers.map((m) => [m.id, multTag(m, ev)]));
  const max = state.maxRelicSlots ?? 3;
  const rows = Array.from({ length: tut ? state.relics.length : max }, (_, i) => {
    const r = state.relics[i];
    if (!r) return `<div class="relic-row empty">+ EMPTY SLOT ${i + 1}</div>`;
    const a = add.get(r.id);
    const m = mult.get(r.id);
    const pill = a ? `+${a.amount}` : m ? m.pill : r.badge;
    return `<div class="relic-row r-${r.rarity ?? 'common'} ${m ? m.cls : a ? 'lit' : ''}" data-relic-id="${esc(r.id)}" ${tipAttr(r)}>${relicIcon(r)}<div class="rr-txt"><b>${esc(r.name)}</b><span>${esc(r.ruleShort)}</span></div><span class="rr-pill">${esc(pill)}</span></div>`;
  }).join('');
  // A replayed tutorial bubble beside 4-5 relics would push the log out of the fixed-height panel.
  const crowded = Boolean(tut) && state.relics.length >= 4;
  const log = crowded ? '' : state.forgeLog.length
    ? state.forgeLog.slice(0, 2).map((it) => {
        const tag = it.pierced ? '<em class="c-pierce">PIERCE</em>' : it.hexSuppressed ? '<em class="c-hex">HEXED</em>' : it.shieldBlocked > 0 ? `(${it.shieldBlocked} SHD)` : '';
        return `<div class="log-item"><span>T${it.turn} "${esc(it.word)}" ${tag}</span><b>${it.damage} DMG · ${it.hpBefore}→${it.hpAfter}</b></div>`;
      }).join('')
    : '<div class="log-item dim"><span>No spells cast in this fight yet</span></div>';
  return `<aside class="panel side" aria-label="Relics and forge log">
    <div class="sec"><span>RELICS ${state.relics.length}/${max}</span><span>+ADD THEN ×MULT</span></div>
    <div class="relic-list n${max}${crowded ? ' tight' : ''}">${rows}</div>
    ${tut}
    ${crowded ? '' : `<div class="sec"><span>FORGE LOG</span></div>
    ${log}`}
  </aside>`;
}

function tileHtml(tile, { cls = '', attrs = '', idx = null, pred = null, affix = null, scale = 6, pop = false, label = '', pressed = null } = {}) {
  const sts = ['lock', 'rust', 'hex'].filter((k) => tile[k === 'lock' ? 'locked' : `${k}ed`]);
  const held = (tile.turnsHeld ?? 0) >= 1;
  const gild = (tile.bonusPoints ?? 0) > 0;
  const aria = [tile.letter, `${tilePts(tile)} points`, ...sts.map((s) => `${s === 'lock' ? 'locked' : `${s}ed`}`), held && 'tempered', pred && `will ${pred.toLowerCase()}`, label].filter(Boolean).join(', ');
  return `<button type="button" class="tile t${tile.tier} ${sts.join(' ')} ${held ? 'held' : ''} ${pop ? 'pop' : ''} ${cls}" aria-label="${esc(aria)}" ${pressed === null ? '' : `aria-pressed="${pressed}"`} ${attrs}>
    ${tile.tier === 3 ? '<i class="t-gl"></i>' : ''}
    ${idx !== null ? `<span class="t-idx">${idx}</span>` : ''}
    ${sts.length || held ? `<span class="t-sts">${sts.map((s) => `<span class="t-state s-${s}">${s.toUpperCase()}</span>`).join('')}${held ? '<i class="t-flame" title="Tempered"></i>' : ''}</span>` : ''}
    ${pxText(tile.letter, scale, 't-let')}
    <span class="t-pts ${gild ? 'gild' : ''}">${tilePts(tile)}</span>
    ${pred ? `<span class="t-pred p-${String(pred).toLowerCase()}">WILL ${pred.toUpperCase()}</span>` : ''}
    ${affix ? `<span class="t-affix">${esc(affix)}</span>` : ''}
  </button>`;
}

function renderAnvil(state, ev, pred, rc) {
  const { analysis, turnRules } = ev;
  const tiles = state.anvilRackIndices.map((i) => state.hand[i]).filter(Boolean);
  const grew = tiles.length > mem.anvilLen;
  mem.anvilLen = tiles.length;
  const tilesHtml = tiles.length
    ? tiles.map((t, pos) => {
        const inP = analysis.prefixMatch && pos >= analysis.prefixMatch.start && pos < analysis.prefixMatch.end;
        const inS = analysis.suffixMatch && pos >= analysis.suffixMatch.start && pos < analysis.suffixMatch.end;
        return tileHtml(t, { attrs: `data-action="unforge-pos" data-pos="${pos}" title="Return to rack"`, label: `anvil position ${pos + 1}, click to return`, affix: inP ? analysis.prefixMatch.affix : inS ? analysis.suffixMatch.affix : null, scale: 4, pop: grew && pos === tiles.length - 1, cls: 'sm' });
      }).join('')
    : rc && !state.reforgeMode ? `<div class="anvil-empty receipt" role="status">${pxIcon('mirror', 20)} TRANSMUTED: ${esc(rc.from?.name ?? '?')} → <b>${esc(rc.to?.name ?? '?')}</b> · ${esc(rc.to?.ruleShort ?? '')}</div>`
    : `<div class="anvil-empty">${state.reforgeMode ? `REFORGE: PICK 1–${state.reforgeSwapLimit} RACK TILES TO SWAP` : 'CLICK RACK TILES OR TYPE A–Z TO FORGE A WORD'}</div>`;

  let stCls = '';
  let stTxt = 'EMPTY ANVIL';
  const SHORT = { NOT_IN_LEXICON: '✕ NOT IN DICTIONARY', LOCKED_TILE: 'LOCKED TILE', TOO_SHORT: 'NEED 3+ LETTERS' };
  if (state.feedback && (!tiles.length || state.feedback.kind === 'warn')) [stCls, stTxt] = [state.feedback.kind, state.feedback.text];
  else if (ev.valid) [stCls, stTxt] = ['valid', ev.isLethal ? '☠ LETHAL SPELL' : '✓ VALID SPELL'];
  else if (tiles.length) [stCls, stTxt] = [ev.reasonCode === 'LOCKED_TILE' ? 'frost' : 'error', SHORT[ev.reasonCode] ?? ev.reasonText ?? 'INVALID'];
  mem.say = state.feedback?.text ?? (ev.valid ? `${ev.analysis?.word}: ${ev.finalDamage} damage${ev.isLethal ? ', lethal' : ''}` : tiles.length ? stTxt : '');

  let strip;
  if (state.feedback && (!tiles.length || state.feedback.kind === 'frost' || state.confirmZeroCast)) {
    strip = `<div class="formula ${state.feedback.kind === 'frost' ? 'frost' : state.feedback.kind === 'error' ? 'invalid' : ''}">${esc(state.feedback.text)}</div>`;
  } else if (!ev.valid) {
    strip = `<div class="formula ${ev.reasonCode === 'NOT_IN_LEXICON' ? 'invalid' : ev.reasonCode === 'LOCKED_TILE' ? 'frost' : ''}">${esc(ev.reasonText)}</div>`;
  } else {
    const p = [`<span class="f base">LETTERS ${ev.base}</span>`];
    for (const a of ev.additives) p.push(`<span class="f add" title="+${a.amount} ${esc(a.name)}">+${a.amount} ${esc(a.name)}</span>`);
    for (const m of ev.multipliers) {
      const t = multTag(m, ev);
      p.push(`<span class="f ${t.cls === 'lit' ? 'mult' : t.cls}" title="${t.text}">${t.text}</span>`);
    }
    const mods = ev.bossModifiers ?? [];
    for (const w of mods) p.push(`<span class="f warn" title="${esc(w.text ?? '')}">${esc(w.text ?? '')}</span>`);
    if (ev.pierced) p.push(`<span class="f pierce">⚡ PIERCE −0 SHIELD</span>`);
    else if (ev.effectiveShield > 0) p.push(`<span class="f">−${ev.effectiveShield} SHIELD</span>`);
    p.push(`<span class="f total">= ${ev.finalDamage} DMG${ev.isLethal ? ' ☠' : ''}</span>`);
    // One line always: chips shrink (names ellipsize, full text in title) and dense casts use a smaller font.
    strip = `<div class="formula calc${p.length > 6 ? ' dense' : ''}">${p.join('<i class="op"></i>')}</div>`;
  }
  const need = turnRules.shield > 0 ? turnRules.pierceMinLen || 0 : 0;
  const have = Math.min(tiles.length, need);
  const met = need > 0 && have === need;
  const left = tiles.length ? `${tiles.length} LETTERS${!need && ev.pierced ? ' · ⚡ PIERCE' : ''}`
    : need ? 'MIN 3 LETTERS' : `MIN 3 · ${turnRules.pierceMinLen > 0 ? `${turnRules.pierceMinLen}+ PIERCE` : 'DIRECT STRIKE'}`;
  // Pip meter for shielded turns: one pip per letter the shield demands, emerald once the spell is long enough.
  const pips = need
    ? `<span class="pips ${met ? 'met' : ''}" aria-label="Pierce: ${have} of ${need} letters"><i>${'●'.repeat(have)}${'○'.repeat(need - have)}</i> ${have}/${need} ${met ? '⚡ ' : ''}PIERCE</span>`
    : '';
  const hp = state.boss.hp;
  const haz = {};
  for (const k of pred.values()) haz[k] = (haz[k] ?? 0) + 1;
  const hzTxt = Object.entries(haz).map(([k, n]) => `${n} WILL ${String(k).toUpperCase()}`).join(' · ');
  const decide = ev.valid && !state.reforgeMode ? `<b class="decide">HP ${hp} → ${Math.max(0, hp - ev.finalDamage)}${hzTxt ? ` · <em class="c-rust">${hzTxt}</em>` : ''}</b>` : '';
  return `<section class="panel anvil-panel" aria-label="Spell anvil">
    <div class="anvil-row">
      <div class="anvil-meta"><img class="anvil-ico" src="${anvilURL(2)}" alt="" width="48" height="24"><span>SPELL ANVIL</span><b>${left}</b>${pips}</div>
      <div class="anvil-tiles">${tilesHtml}</div>
      <div class="status ${stCls}">${esc(stTxt)}${decide}</div>
    </div>
    ${strip}
  </section>`;
}

function renderRack(state, ev, fresh, pred) {
  const used = new Set(state.anvilRackIndices);
  const lastTurn = state.turn >= state.boss.turns;
  const kept = state.hand.filter((t, i) => t && !used.has(i)).map((t) => `${t.letter}${tilePts(t)}`);
  const picked = state.reforgeSelected;
  const tiles = state.hand.map((t, i) => {
    if (!t) return '<div class="tile ghost"></div>';
    if (used.has(i)) return tileHtml(t, { cls: 'ghost', attrs: `data-action="forge-rack" data-index="${i}" title="In anvil — click to return"`, idx: i + 1, label: `slot ${i + 1}, in anvil`, pressed: true });
    return tileHtml(t, { cls: `${picked.includes(i) ? 'pick' : ''} ${fresh && t.justDrawn ? 'drawn' : ''}`, attrs: `data-action="forge-rack" data-index="${i}" style="--d:${i * 25}ms"`, idx: i + 1, pred: pred.get(i), label: `slot ${i + 1}${state.reforgeMode ? ', reforge pick' : ''}`, pressed: state.reforgeMode ? picked.includes(i) : false });
  }).join('');
  const canCast = !state.reforgeMode && ev.valid;
  const cta = state.reforgeMode
    ? `[ENTER] CONFIRM REFORGE (${picked.length}/${state.reforgeSwapLimit})`
    : ev.valid ? `[ENTER] ${ev.isLethal ? '☠ LETHAL STRIKE' : 'CAST'} · ${ev.finalDamage} DMG` : '[ENTER] CAST SPELL';
  const sc = scrapInfo(state);
  const ins = getRackInsight(state);
  const needP = ev.turnRules.shield > 0 && ev.turnRules.pierceMinLen > 0;
  const sp = getSparkState(state);
  const pick = sp.pick;
  const sparkKey = sp.stage > 0 && pick ? `${mem.enc}|${state.turn}|${sp.stage}|${pick.word}` : '';
  if (sparkKey !== mem.sparkKey) {
    mem.sparkKey = sparkKey;
    if (sp.stage === 1 && pick) {
      mem.say = `Spark clue: starts with ${pick.prefix}, ${pick.length} letters, ${pick.damage} damage${pick.pierce ? ', pierces shield' : ''}. Press Enter or click to load.`;
    } else if (sp.stage >= 2 && pick && !mem.say) {
      mem.say = `Spark revealed: ${pick.word}, ${pick.damage} damage.`;
    }
  }
  const sparkBtn = sp.max > 0 && !state.reforgeMode
    ? sp.stage === 1 && pick
      ? `<button type="button" id="spark-btn" class="btn spark clue" data-action="spark-load" title="Click or press / to load onto the anvil">${pxIcon('spark', 16)} [/] ${esc(pick.prefix)}…${pick.length}L · ${pick.damage}${pick.pierce ? '⚡' : ''} ▸ LOAD</button>`
      : sp.stage >= 2 && pick
        ? `<button type="button" id="spark-btn" class="btn spark rev" data-action="spark-load" title="Reload ${esc(pick.word)} (${pick.damage} DMG) onto the anvil">${pxIcon('spark', 16)} [/] ${esc(pick.word)} · ${pick.damage}</button>`
        : `<button type="button" id="spark-btn" class="btn spark" data-action="spark" title="Reveal a high-scoring common word clue from this rack" ${sp.left <= 0 ? 'disabled' : ''}>${pxIcon('spark', 16)} [/] SPARK ${sp.left}/${sp.max}</button>`
    : '';
  const insTxt = `<b>${ins.count}</b> COMMON · MAX <b>${ins.longest}L</b>${needP ? ` · <b>${ins.pierceCount}</b> PIERCE` : ''}`;
  const held = state.reforgeMode ? `REFORGE · SWAPPING ${picked.length}` : ev.valid && ev.isLethal ? 'LETHAL — NO NEXT TURN' : lastTurn ? 'FINAL TURN — NO CARRY-OVER' : `HELD NEXT TURN: ${kept.length ? kept.join(' · ') : 'NONE (FULL REDRAW)'}`;
  return `<section class="panel rack-panel" aria-label="Forge hand">
    <div class="sec"><span>FORGE HAND · ${insTxt}</span><span class="held-sum">${held}</span><span>BAG ${state.bag.length}</span></div>
    <div class="rack">${tiles}</div>
    <div class="rack-actions">
      <button type="button" class="btn" data-action="shuffle">[SPACE] SHUFFLE</button>
      ${state.reforgeMode ? '<button type="button" class="btn" data-action="cancel-reforge">[ESC] CANCEL REFORGE</button>' : '<button type="button" class="btn" data-action="clear">[ESC] CLEAR</button>'}
      <button type="button" class="btn reforge ${state.reforgeMode ? 'on' : ''}" data-action="toggle-reforge" title="Free action: swap 1–${state.reforgeSwapLimit} rack tiles (no turn spent)" ${state.reforgesLeft <= 0 && !state.reforgeMode ? 'disabled' : ''}>[TAB] REFORGE · FREE ${state.reforgesLeft}/${state.reforgesMax}</button>
      ${sparkBtn}
      ${state.reforgeMode ? '' : `<button type="button" class="btn scrap" data-action="scrap-turn" title="${esc(sc.allowed ? sc.desc : sc.reason)}" aria-label="Scrap turn: costs ${sc.turnCost} turn, deals 0 damage. ${esc(sc.allowed ? sc.desc : sc.reason)}" ${sc.allowed ? '' : 'disabled'}>[0] SCRAP · −${sc.turnCost}T · 0 DMG</button>`}
      <button type="button" class="btn cta ${canCast && ev.isLethal ? 'lethal' : !canCast && !state.reforgeMode ? 'off' : ''}" data-action="${state.reforgeMode ? 'confirm-reforge' : 'cast-word'}" ${state.reforgeMode && !picked.length ? 'disabled' : ''}>${esc(cta)}</button>
    </div>
  </section>`;
}

/** First tutorial fight, before the first cast: one suggested everyday common word from the rack. */
function openingHint(state) {
  if (state.actIndex !== 0 || state.boss.isElite || state.stats.totalWordsCast > 0 || state.turn !== 1) return '';
  const rackSig = state.hand.map((t) => (t ? `${t.letter}${t.locked ? 'L' : t.rusted ? 'R' : t.hexed ? 'H' : ''}` : '_')).join('');
  const key = `${mem.enc}|${state.seed}|${state.relics.map((r) => r.id).join(',')}|${rackSig}`;
  if (mem.hint?.key !== key) mem.hint = { key, word: getCommonOpeningHint(state) };
  const w = mem.hint.word;
  const pure = w && w.length >= 5 && new Set(w).size === w.length && state.relics.some((r) => r.id === 'pure_forge');
  return w ? `<span class="tut-hint">TRY: <b>${w}</b>${pure ? ` — ${w.length} unique letters → Pure Forge ×2` : ''}</span>` : '';
}

/** Scrap eligibility + the tiles it discards, with a readable label (extra vowel-refill swaps called out). */
export function scrapInfo(s) {
  const i = getScrapInfo(s);
  const letters = (idx) => idx.map((k) => s.hand[k]?.letter).filter(Boolean).join('');
  const extra = i.extraIndices.length ? ` (+${letters(i.extraIndices)} for vowel refill)` : '';
  return { ...i, desc: `${i.label ?? 'Scrap turn'}${extra}` };
}

export function renderBattle(state, flags) {
  const ev = evaluateCurrentAnvil(state);
  const turnKey = `${mem.enc}|${state.actIndex}|${state.boss.id}|${state.boss.isElite ? 1 : 0}|${state.turn}`;
  const fresh = turnKey !== mem.turnKey;
  mem.turnKey = turnKey;
  if (fresh) mem.anvilLen = 0;
  const quiet = state.reforgeMode || (ev.valid && ev.isLethal) || state.turn >= state.boss.turns;
  const raw = quiet ? null : predictKeptHazardTargets(state);
  const pred = raw instanceof Map ? raw : new Map();
  const step = tutorialStep(state, ev);
  return `<main class="screen battle ${state.reforgeMode ? 'reforging' : ''}">
    <div class="top-row">${renderArena(state, ev)}${renderSide(state, ev, renderTutorial(step, state, step ? openingHint(state) : ''))}</div>
    ${renderAnvil(state, ev, pred, flags.receipt)}
    ${renderRack(state, ev, fresh, pred)}
  </main>`;
}
