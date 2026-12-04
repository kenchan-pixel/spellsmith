/**
 * Renders all SPELLSMITH views (Title, Draft, Battle, Summary, Rules overlay) into #app.
 */

import { BOSS_GAUNTLET, getBossTurnRules } from '../data/bosses.js';
import { RELIC_CATALOG } from '../data/relics.js';
import { evaluateCurrentAnvil, hasAnyPlayableWord, predictKeptHazardTargets } from '../core/game-engine.js';
import { BOSS_EMBLEMS, BRAND_CREST_SVG, RELIC_ICONS } from './icons.js';
import { getLexiconCount } from '../lexicon/lexicon.js';

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderHeader(state, audio) {
  const stepperHtml =
    state.phase === 'title'
      ? `<span class="brand-tag">OFFLINE LEXICON · ${getLexiconCount(state.lexicon).toLocaleString('en-US')} WORDS</span>`
      : `<div class="stepper" aria-label="Boss progression">
          ${BOSS_GAUNTLET.map((b, i) => {
            const cleared = state.bossRecords.some((r) => r.act === b.act && r.status === 'DEFEATED');
            const current = state.phase === 'battle' && state.actIndex === i;
            const cls = cleared ? 'done' : current ? 'active' : '';
            const mark = cleared ? '✓' : current ? '●' : '○';
            return `<span class="step-node ${cls}">${mark} ${b.roman}. ${b.name}</span>`;
          }).join('<span class="step-arrow">→</span>')}
        </div>`;

  const sfxLabel = audio.isMuted() ? '🔇 SFX OFF' : '🔊 SFX ON';
  return `
    <header class="top-bar">
      <div class="brand-lockup">
        ${BRAND_CREST_SVG}
        <span class="brand-name">SPELLSMITH</span>
        ${state.phase === 'battle' ? `<span class="brand-tag">ACT ${state.boss.roman}</span>` : ''}
      </div>
      ${stepperHtml}
      <div class="top-actions">
        <span class="seed-badge">SEED #${escapeHtml(state.seed)}</span>
        <button type="button" class="icon-btn" data-action="toggle-rules">[?] RULES</button>
        <button type="button" class="icon-btn" data-action="toggle-sfx">${sfxLabel}</button>
        <button type="button" class="icon-btn" data-action="restart-seed" title="Restart run">↻ NEW</button>
      </div>
    </header>
  `;
}

function renderFooter(phase) {
  if (phase === 'title') {
    return `<footer class="footer-bar">
      <span><span class="keycap">ENTER</span> Start Run</span>
      <span><span class="keycap">?</span> Full Relic &amp; Rule Codex</span>
      <span>100% Offline · Zero Network · Mouse &amp; Keyboard Play</span>
    </footer>`;
  }
  if (phase === 'draft') {
    return `<footer class="footer-bar">
      <span><span class="keycap">1</span> <span class="keycap">2</span> <span class="keycap">3</span> Pick Relic Card</span>
      <span><span class="keycap">CLICK</span> Equip Relic &amp; Enter Battle</span>
      <span><span class="keycap">?</span> Rules &amp; Mechanics</span>
    </footer>`;
  }
  if (phase === 'summary') {
    return `<footer class="footer-bar">
      <span><span class="keycap">ENTER</span> New Random Seed</span>
      <span><span class="keycap">R</span> Replay Same Seed</span>
      <span><span class="keycap">T</span> Title &amp; Rules Screen</span>
    </footer>`;
  }
  return `<footer class="footer-bar">
    <span><span class="keycap">A-Z</span> Forge Letter</span>
    <span><span class="keycap">BKSP</span> Undo</span>
    <span><span class="keycap">ENTER</span> Cast Spell</span>
    <span><span class="keycap">SPACE</span> Shuffle</span>
    <span><span class="keycap">TAB</span> / <span class="keycap">R-CLICK</span> Reforge</span>
    <span><span class="keycap">1-9</span> Rack Slot</span>
    <span><span class="keycap">ESC</span> Clear</span>
  </footer>`;
}

function renderTitleScreen(state) {
  return `
    <main class="title-screen">
      <section class="title-hero">
        <div class="title-crest">${BRAND_CREST_SVG}</div>
        <h1 class="title-wordmark">SPELLSMITH</h1>
        <p class="title-subtitle">
          A tactical word-forging roguelike. Forge English words from 9 letter tiles, stack relic formulas to pierce warden defenses, and carry key letters safely into future turns.
        </p>
      </section>

      <section class="pillar-grid" aria-label="Core Rules">
        <article class="pillar-card">
          <span class="pillar-num">RULE 01 · CARRY-OVER</span>
          <div class="pillar-title">Forge &amp; Hold Strategy</div>
          <div class="pillar-body">
            Click tiles or type <strong>A–Z</strong> to build 3–9 letter words. Only spent tiles redraw—unused tiles <strong>stay in your hand</strong> for the next turn.
          </div>
          <div class="pillar-example">Keep K(5), N(2) safe before vowel locks!</div>
        </article>

        <article class="pillar-card">
          <span class="pillar-num">RULE 02 · LIVE FORMULA</span>
          <div class="pillar-title">Stack Affixes &amp; Multipliers</div>
          <div class="pillar-body">
            Combine <strong>+ADD</strong> relics (prefixes, suffixes, rare metals) with <strong>×MULT</strong> runes (Echo, Pure). Words of 5+ letters <strong>PIERCE</strong> shields.
          </div>
          <div class="pillar-example">(14 + 6 PREFIX) × 2 ECHO = 40 DMG [PIERCE]</div>
        </article>

        <article class="pillar-card">
          <span class="pillar-num">RULE 03 · TELEGRAPHS</span>
          <div class="pillar-title">Read &amp; Cleanse Threats</div>
          <div class="pillar-body">
            Bosses announce <strong>RUST</strong>, <strong>LOCKED</strong> vowels, and multiplier-killing <strong>HEX</strong> curses in advance. Use free <strong>Reforge</strong> swaps to cleanse bad tiles.
          </div>
          <div class="pillar-example">Dodge E[HEX] with BOXING → 56 DMG LETHAL!</div>
        </article>
      </section>

      <section class="legend-strip">
        <div class="legend-items">
          <span class="mini-pill t1">TIER 1 · 2PT (A E I O U L N R S T)</span>
          <span class="mini-pill t2">TIER 2 · 3PT (B C D F G H M P V W Y)</span>
          <span class="mini-pill t3">✦ TIER 3 · 5PT (J K Q X Z)</span>
          <span class="mini-pill rust">RUST → 1PT</span>
          <span class="mini-pill lock">LOCK → UNUSABLE</span>
          <span class="mini-pill hex">HEX → NO ×MULT</span>
        </div>
      </section>

      <section class="seed-controls">
        <div class="seed-box">
          <label class="seed-label" for="seed-input">RUN SEED:</label>
          <input id="seed-input" class="seed-input" type="text" maxlength="18" value="${escapeHtml(state.seed)}" />
          <button type="button" class="cta-secondary" data-action="random-seed">RANDOM</button>
          <button type="button" class="cta-secondary" data-action="daily-seed">DAILY</button>
        </div>
        <button type="button" class="cta-primary" data-action="enter-forge">[ENTER] ENTER THE FORGE — PICK STARTER RELIC</button>
      </section>
    </main>
  `;
}

function renderDraftScreen(state) {
  const bestWord = state.stats.bestWord !== '-' ? state.stats.bestWord : null;

  return `
    <main class="draft-screen">
      <div class="draft-header">
        <div>
          <h1 class="draft-title">${escapeHtml(state.draftTitle)}</h1>
        </div>
        <span class="brand-tag">${state.relics.length} / 3 RELIC SLOTS FILLED</span>
      </div>

      <div class="draft-intel-banner">
        <span>${escapeHtml(state.draftSubtitle)}</span>
        <span>TIP: Click card or press [1], [2], [3]</span>
      </div>

      <section class="draft-cards" aria-label="Relic draft choices">
        ${state.draftOffers
          .map((relic, idx) => {
            const badgeCls = relic.kind === 'mult' ? 'mult' : relic.kind === 'util' ? 'util' : '';
            const sharesTag = state.relics.some((owned) => owned.tag === relic.tag);
            return `
              <button type="button" class="draft-card" data-action="pick-relic" data-relic-id="${relic.id}">
                <div class="draft-card-top">
                  <div class="draft-icon-wrap">${RELIC_ICONS[relic.icon] ?? ''}</div>
                  <span class="draft-badge ${badgeCls}">${escapeHtml(relic.badge)}</span>
                </div>
                <div class="draft-card-name">${escapeHtml(relic.name)}</div>
                <div class="draft-tag-row">
                  <span class="tag-chip">${escapeHtml(relic.tag)}</span>
                  ${sharesTag ? '<span class="tag-chip synergy">★ SYNERGY</span>' : ''}
                </div>
                <div class="draft-rule">${escapeHtml(relic.ruleShort)}</div>
                <div class="draft-example">
                  e.g. ${escapeHtml(relic.exampleNote)}
                  ${bestWord ? `<br><span style="color:var(--text-parchment)">Last best: ${escapeHtml(bestWord)} (${state.stats.bestDamage} DMG)</span>` : ''}
                </div>
                <div class="draft-pick-cue">
                  <span>EQUIP RELIC</span>
                  <span class="keycap">${idx + 1}</span>
                </div>
              </button>
            `;
          })
          .join('')}
      </section>

      <div class="draft-bottom-bar">
        <span>OWNED RELICS: ${
          state.relics.length === 0
            ? 'NONE YET (CHOOSE STARTER ABOVE)'
            : state.relics.map((r) => `${r.name} [${r.badge}]`).join(' · ')
        }</span>
        <span>BOSSES CLEARED: ${state.bossRecords.length} / 3</span>
      </div>
    </main>
  `;
}

function renderBossPanel(state, evalResult) {
  const { boss, turn } = state;
  const rules = evalResult.turnRules;
  const hpPct = (boss.hp / boss.maxHp) * 100;
  const previewDmg = evalResult.valid ? Math.min(boss.hp, evalResult.finalDamage) : 0;
  const remainAfterPct = Math.max(0, ((boss.hp - previewDmg) / boss.maxHp) * 100);
  const previewPct = Math.max(0, hpPct - remainAfterPct);

  const urgentClass = turn >= boss.turns ? 'urgent' : '';
  const shieldCls = rules.shield === 0 ? 'none' : evalResult.pierced ? 'pierced' : '';
  const shieldText =
    rules.shield === 0
      ? '0 SHIELD'
      : evalResult.pierced
        ? `⚡ PIERCED (${rules.shield} IGNORED)`
        : `🛡 ${rules.shield} SHIELD (${rules.pierceMinLen}+ PIERCE)`;

  const intentTrackHtml = Array.from({ length: boss.turns }, (_, i) => {
    const tNum = i + 1;
    const slot = boss.schedule[tNum];
    const cls = tNum < turn ? 'past' : tNum === turn ? 'current' : '';
    return `<div class="track-step ${cls}">T${tNum}: ${escapeHtml(slot.trackLabel)}</div>`;
  }).join('');

  return `
    <section class="boss-panel" aria-label="Boss arena">
      <div class="boss-header">
        <div class="boss-id">
          ${BOSS_EMBLEMS[boss.emblem] ?? ''}
          <div>
            <h1 class="boss-name">${escapeHtml(boss.name)}</h1>
            <div class="boss-sub">${escapeHtml(boss.subtitle)}</div>
          </div>
        </div>
        <div class="turn-pill ${urgentClass}">TURN ${turn} / ${boss.turns}${turn === boss.turns ? ' · FINAL' : ''}</div>
      </div>

      <div class="intent-track" title="Fixed turn-by-turn hazard schedule">
        ${intentTrackHtml}
      </div>

      <div class="hp-bar-wrap">
        <div class="hp-bar-track">
          <div class="hp-fill-remain" style="width:${remainAfterPct.toFixed(2)}%"></div>
          <div class="hp-fill-preview" style="width:${previewPct.toFixed(2)}%"></div>
          <div class="hp-overlay-text">
            <span>HP ${boss.hp} / ${boss.maxHp}${previewDmg > 0 ? ` → ${boss.hp - previewDmg}` : ''}</span>
            ${
              evalResult.valid && evalResult.isLethal
                ? `<span class="lethal-stamp">☠ LETHAL! (-${evalResult.finalDamage})</span>`
                : previewDmg > 0
                  ? `<span>-${evalResult.finalDamage} DMG</span>`
                  : ''
            }
          </div>
        </div>
        <div class="shield-badge ${shieldCls}">${shieldText}</div>
      </div>

      <div class="rule-cards-row">
        <div class="intel-card ${evalResult.pierced ? 'countered' : ''}">
          <div class="intel-title">
            <span>ACTIVE: ${escapeHtml(rules.activeRuleBadge)}</span>
            ${evalResult.pierced ? '<span style="color:var(--accent-emerald)">✓ COUNTERED</span>' : ''}
          </div>
          <div class="intel-body">${escapeHtml(rules.activeRuleDetail)}</div>
        </div>
        <div class="intel-card ${rules.nextTurnSeverity}">
          <div class="intel-title">
            <span>⚠ ${escapeHtml(rules.nextTurnTitle)}</span>
          </div>
          <div class="intel-body">${escapeHtml(rules.nextTurnBody)}</div>
        </div>
      </div>
    </section>
  `;
}

function renderRelicAndLogPanel(state, evalResult) {
  const activeAddMap = new Map(evalResult.additives.map((a) => [a.id, a]));
  const activeMultMap = new Map(evalResult.multipliers.map((m) => [m.id, m]));
  const suppressedMultMap = new Map(evalResult.suppressedMultipliers.map((m) => [m.id, m]));

  const slotsHtml = [0, 1, 2]
    .map((idx) => {
      const relic = state.relics[idx];
      if (!relic) {
        return `<div class="relic-row empty">+ RELIC SLOT ${idx + 1} · DEFEAT BOSS TO DRAFT</div>`;
      }
      const addHit = activeAddMap.get(relic.id);
      const multHit = activeMultMap.get(relic.id);
      const hexedHit = suppressedMultMap.get(relic.id);
      const isLit = Boolean(addHit || multHit);
      const cls = hexedHit ? 'hexed' : isLit ? 'lit' : '';
      const pillText = addHit
        ? `+${addHit.amount}`
        : multHit
          ? `×${multHit.factor}`
          : hexedHit
            ? `×${hexedHit.factor} HEX`
            : relic.badge;

      return `
        <div class="relic-row ${cls}">
          <div class="relic-row-icon">${RELIC_ICONS[relic.icon] ?? ''}</div>
          <div>
            <div class="relic-row-name">${escapeHtml(relic.name)}</div>
            <div class="relic-row-rule">${escapeHtml(relic.ruleShort)}</div>
          </div>
          <span class="relic-row-pill">${escapeHtml(pillText)}</span>
        </div>
      `;
    })
    .join('');

  const logHtml =
    state.forgeLog.length === 0
      ? `<div class="log-item" style="color:var(--text-ash)"><span>No spells cast in this act yet</span><span>-</span></div>`
      : state.forgeLog
          .slice(0, 2)
          .map((item) => {
            const tag = item.pierced
              ? '[PIERCE]'
              : item.hexSuppressed
                ? '[HEXED]'
                : item.shieldBlocked > 0
                  ? `(${item.shieldBlocked} SHD)`
                  : '';
            return `<div class="log-item">
              <span>T${item.turn} "${escapeHtml(item.word)}" (${item.length}) ${tag}</span>
              <strong style="color:var(--accent-amber)">${item.damage} DMG (${item.hpBefore}→${item.hpAfter})</strong>
            </div>`;
          })
          .join('');

  return `
    <aside class="side-panel" aria-label="Equipped relics and combat log">
      <div>
        <div class="section-label">
          <span>EQUIPPED RELICS (${state.relics.length}/3)</span>
          <span>STACK +ADD THEN ×MULT</span>
        </div>
        <div class="relic-list">${slotsHtml}</div>
      </div>
      <div class="forge-log">
        <div class="section-label"><span>FORGE LOG (RECENT CASTS)</span><span>CAUSAL HISTORY</span></div>
        ${logHtml}
      </div>
    </aside>
  `;
}

function renderAnvilPanel(state, evalResult) {
  const { analysis, turnRules } = evalResult;
  const tiles = state.anvilRackIndices.map((idx) => state.hand[idx]).filter(Boolean);

  const tilesHtml =
    tiles.length === 0
      ? `<div class="anvil-empty-prompt">${
          state.reforgeMode
            ? `REFORGE MODE: PICK 1-${state.reforgeSwapLimit} RACK TILES TO SWAP`
            : 'CLICK RACK TILES OR TYPE A-Z TO FORGE A WORD'
        }</div>`
      : tiles
          .map((tile, pos) => {
            const pts = tile.rusted ? 1 : tile.basePoints;
            const tierCls = tile.rusted ? 'rusted' : tile.hexed ? 'hexed' : `tier-${tile.tier}`;
            const inPrefix =
              analysis.prefixMatch && pos >= analysis.prefixMatch.start && pos < analysis.prefixMatch.end;
            const inSuffix =
              analysis.suffixMatch && pos >= analysis.suffixMatch.start && pos < analysis.suffixMatch.end;
            const affixLabel = inPrefix
              ? analysis.prefixMatch.affix
              : inSuffix
                ? analysis.suffixMatch.affix
                : null;
            return `
              <button type="button" class="tile-btn anvil-tile ${tierCls}" data-action="unforge-pos" data-pos="${pos}" title="Click to return to rack">
                ${tile.tier === 3 && !tile.rusted && !tile.hexed ? '<span class="tile-top-left">✦</span>' : ''}
                ${tile.hexed ? '<span class="tile-state-pill hex">HEX</span>' : ''}
                ${tile.rusted ? '<span class="tile-state-pill rust">RUST</span>' : ''}
                <span class="tile-letter">${tile.letter}</span>
                <span class="tile-pts">${pts}</span>
                ${affixLabel ? `<span class="tile-affix-mark">${affixLabel}</span>` : ''}
              </button>
            `;
          })
          .join('');

  let statusCls = '';
  let statusText = 'EMPTY ANVIL';
  if (state.feedback && !tiles.length) {
    statusCls = state.feedback.kind;
    statusText = state.feedback.text;
  } else if (evalResult.valid) {
    statusCls = 'valid';
    statusText = evalResult.isLethal ? '☠ LETHAL SPELL' : '✓ VALID SPELL';
  } else if (tiles.length > 0) {
    statusCls = evalResult.reasonCode === 'LOCKED_TILE' ? 'frost' : 'error';
    statusText = evalResult.reasonCode === 'NOT_IN_LEXICON' ? '✕ NOT IN DICTIONARY' : 'NEED 3+ LETTERS';
  }

  let formulaHtml = '';
  if (state.feedback && (!tiles.length || state.feedback.kind === 'frost' || state.confirmZeroCast)) {
    const stripCls = state.feedback.kind === 'frost' ? 'frost' : state.feedback.kind === 'error' ? 'invalid' : '';
    formulaHtml = `<div class="formula-strip ${stripCls}">${escapeHtml(state.feedback.text)}</div>`;
  } else if (!evalResult.valid) {
    const stripCls =
      evalResult.reasonCode === 'NOT_IN_LEXICON'
        ? 'invalid'
        : evalResult.reasonCode === 'LOCKED_TILE'
          ? 'frost'
          : '';
    formulaHtml = `<div class="formula-strip ${stripCls}">${escapeHtml(evalResult.reasonText)}</div>`;
  } else {
    const parts = [`<span class="f-chip">LETTERS ${evalResult.base}</span>`];
    for (const add of evalResult.additives) {
      parts.push(`<span class="f-chip add">+ ${escapeHtml(add.name.toUpperCase())} +${add.amount}</span>`);
    }
    for (const mult of evalResult.multipliers) {
      parts.push(`<span class="f-chip mult">→ ${escapeHtml(mult.name.toUpperCase())} ×${mult.factor}</span>`);
    }
    for (const sup of evalResult.suppressedMultipliers) {
      parts.push(`<span class="f-chip hexed">→ ${escapeHtml(sup.name.toUpperCase())} <s>×${sup.factor}</s> HEXED</span>`);
    }
    if (evalResult.bossRuleNote) {
      parts.push(`<span class="f-chip hexed">${escapeHtml(evalResult.bossRuleNote)}</span>`);
    }
    if (evalResult.pierced) {
      parts.push(`<span class="f-chip pierce">⚡ PIERCE (${evalResult.shield} SHIELD IGNORED)</span>`);
    } else if (evalResult.effectiveShield > 0) {
      parts.push(`<span class="f-chip">− ${evalResult.effectiveShield} SHIELD</span>`);
    }
    parts.push(`<span class="f-chip total">= ${evalResult.finalDamage} DMG${evalResult.isLethal ? ' [☠ LETHAL]' : ''}</span>`);
    formulaHtml = `<div class="formula-strip">${parts.join('')}</div>`;
  }

  const leftTag =
    tiles.length === 0
      ? `MIN 3 LETTERS · ${turnRules.pierceMinLen > 0 ? `${turnRules.pierceMinLen}+ PIERCE` : 'DIRECT STRIKE'}`
      : `${tiles.length} LETTERS${evalResult.pierced ? ' · ⚡ PIERCE READY' : ''}`;

  return `
    <section class="anvil-panel" aria-label="Spell Anvil and Live Formula">
      <div class="anvil-stage">
        <div class="anvil-meta-left">
          <span>SPELL ANVIL</span>
          <span style="color:var(--accent-amber)">${leftTag}</span>
        </div>
        <div class="anvil-tiles">${tilesHtml}</div>
        <div class="status-pill ${statusCls}">${escapeHtml(statusText)}</div>
      </div>
      ${formulaHtml}
    </section>
  `;
}

function renderRackPanel(state, evalResult) {
  const usedSet = new Set(state.anvilRackIndices);
  const hazardPreview = predictKeptHazardTargets(state);

  const keptLetters = [];
  for (let i = 0; i < state.hand.length; i++) {
    const t = state.hand[i];
    if (t && !usedSet.has(i)) {
      keptLetters.push(`${t.letter}(${t.rusted ? 1 : t.basePoints})`);
    }
  }

  const tilesHtml = state.hand
    .map((tile, idx) => {
      if (!tile) return '<div class="tile-btn ghost">-</div>';
      const inAnvil = usedSet.has(idx);
      if (inAnvil) {
        return `
          <button type="button" class="tile-btn ghost" data-action="forge-rack" data-index="${idx}" title="Click to remove from Anvil">
            <span class="tile-top-left">USE</span>
            <span class="tile-letter">${tile.letter}</span>
            <span class="tile-pts">${tile.rusted ? 1 : tile.basePoints}</span>
          </button>
        `;
      }

      const pts = tile.rusted ? 1 : tile.basePoints;
      const tierCls = tile.locked
        ? 'locked'
        : tile.rusted
          ? 'rusted'
          : tile.hexed
            ? 'hexed'
            : `tier-${tile.tier}`;
      const pickCls = state.reforgeSelected.includes(idx) ? 'reforge-pick' : '';
      const predKind = hazardPreview.get(idx);

      return `
        <button type="button" class="tile-btn ${tierCls} ${pickCls}" data-action="forge-rack" data-index="${idx}">
          <span class="tile-top-left">${idx + 1}${tile.tier === 3 && !tile.locked && !tile.rusted && !tile.hexed ? ' ✦' : tile.tier === 2 && !tile.locked ? ' ◆' : ''}</span>
          ${tile.locked ? '<span class="tile-state-pill lock">LOCK</span>' : tile.hexed ? '<span class="tile-state-pill hex">HEX</span>' : tile.rusted ? '<span class="tile-state-pill rust">RUST</span>' : ''}
          <span class="tile-letter">${tile.letter}</span>
          <span class="tile-pts">${pts}</span>
          ${predKind ? `<span class="tile-hazard-predict ${predKind}">WILL ${predKind}</span>` : ''}
        </button>
      `;
    })
    .join('');

  const canCast = !state.reforgeMode && evalResult.valid;
  const ctaLabel = state.reforgeMode
    ? `[ENTER] CONFIRM REFORGE (${state.reforgeSelected.length}/${state.reforgeSwapLimit})`
    : evalResult.valid
      ? evalResult.isLethal
        ? `[ENTER] ☠ LETHAL STRIKE · ${evalResult.finalDamage} DMG`
        : `[ENTER] CAST SPELL · ${evalResult.finalDamage} DMG`
      : '[ENTER] CAST SPELL';

  return `
    <section class="rack-panel" aria-label="9-Tile Forge Hand">
      <div class="rack-header">
        <span>FORGE HAND (9 TILES · UNUSED TILES CARRY OVER TO NEXT TURN)</span>
        <span class="held-summary">HELD NEXT TURN: ${keptLetters.length ? keptLetters.join(' · ') : 'NONE (FULL REDRAW)'}</span>
        <span>BAG: ${state.bag.length}</span>
      </div>

      <div class="rack-grid">${tilesHtml}</div>

      <div class="rack-actions">
        <div class="rack-actions-left">
          <button type="button" class="cta-secondary" data-action="shuffle">[SPACE] SHUFFLE</button>
          <button type="button" class="cta-secondary" data-action="clear">[ESC] CLEAR</button>
          <button type="button" class="cta-secondary ${state.reforgeMode ? 'active-mode' : ''}" data-action="toggle-reforge" ${state.reforgesLeft <= 0 && !state.reforgeMode ? 'disabled' : ''}>
            [TAB] REFORGE (${state.reforgesLeft}/${state.reforgesMax})
          </button>
          ${
            state.reforgesLeft === 0 || !hasAnyPlayableWord(state)
              ? '<button type="button" class="cta-secondary" data-action="scrap-turn" title="Discard tiles and advance turn">[0] SCRAP TURN (0 DMG)</button>'
              : ''
          }
        </div>
        <button
          type="button"
          class="cta-primary ${canCast && evalResult.isLethal ? 'lethal' : !canCast && !state.reforgeMode ? 'disabled' : ''}"
          data-action="${state.reforgeMode ? 'confirm-reforge' : 'cast-word'}"
          ${state.reforgeMode && state.reforgeSelected.length === 0 ? 'disabled' : ''}
        >${escapeHtml(ctaLabel)}</button>
      </div>
    </section>
  `;
}

function renderBattleScreen(state) {
  const evalResult = evaluateCurrentAnvil(state);
  return `
    <main class="battle-screen">
      <div class="top-arena-row">
        ${renderBossPanel(state, evalResult)}
        ${renderRelicAndLogPanel(state, evalResult)}
      </div>
      ${renderAnvilPanel(state, evalResult)}
      ${renderRackPanel(state, evalResult)}
    </main>
  `;
}

function renderSummaryScreen(state) {
  const isVictory = state.outcome === 'victory';
  const heading = isVictory ? 'VICTORY — FORGE MASTERED' : `DEFEATED BY ${state.boss.name}`;
  const grade = state.stats.grade ?? (isVictory ? 'B' : 'F');

  return `
    <main class="summary-screen">
      <div class="summary-hero">
        <div>
          <h1 class="summary-heading ${isVictory ? 'victory' : 'defeat'}">${escapeHtml(heading)}</h1>
          <div class="boss-sub">SEED #${escapeHtml(state.seed)} · GRADE THRESHOLDS: S ≤ 11 TURNS · A ≤ 13 · B ≤ 15 · C 16</div>
        </div>
        <div class="grade-seal" title="Run Grade">${grade}</div>
      </div>

      <section class="metric-grid">
        <div class="metric-card">
          <div class="metric-label">BEST SPELL</div>
          <div class="metric-value">"${escapeHtml(state.stats.bestWord)}" (${state.stats.bestDamage})</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">TURNS USED</div>
          <div class="metric-value">${state.stats.totalTurnsUsed} / 16</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">WORDS FORGED</div>
          <div class="metric-value">${state.stats.totalWordsCast}</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">PEAK MULTIPLIER</div>
          <div class="metric-value">×${state.stats.bestMultiplier}</div>
        </div>
      </section>

      <section class="summary-columns">
        <div class="ledger-box">
          <div class="section-label"><span>BOSS GAUNTLET LEDGER</span><span>FINISHING SPELL</span></div>
          ${state.bossRecords
            .map(
              (rec) => `
              <div class="ledger-row">
                <span>${rec.status === 'DEFEATED' ? '✓' : '✕'} ${rec.roman}. ${escapeHtml(rec.name)} (${rec.turnsUsed}/${rec.maxTurns}T)</span>
                <strong style="color:${rec.status === 'DEFEATED' ? 'var(--accent-emerald)' : 'var(--accent-crimson)'}">"${escapeHtml(rec.killingWord)}" · ${rec.killingDamage} DMG</strong>
              </div>
            `,
            )
            .join('')}
        </div>

        <div class="ledger-box">
          <div class="section-label"><span>FINAL RELIC BUILD</span><span>TOTAL IMPACT</span></div>
          ${state.relics
            .map((relic) => {
              const triggers = state.stats.relicTriggers[relic.id] ?? 0;
              const bonus = state.stats.relicDamageBonus[relic.id] ?? 0;
              return `
                <div class="ledger-row">
                  <span>${escapeHtml(relic.name)} [${escapeHtml(relic.badge)}]</span>
                  <strong style="color:var(--accent-amber)">${
                    relic.kind === 'util' ? `${relic.ruleShort}` : `${triggers}× · +${bonus} DMG`
                  }</strong>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>

      <div class="summary-actions">
        <button type="button" class="cta-secondary" data-action="go-title">[T] TITLE &amp; RULES</button>
        <div style="display:flex;gap:10px;">
          <button type="button" class="cta-secondary" data-action="replay-seed">[R] REPLAY SEED #${escapeHtml(state.seed)}</button>
          <button type="button" class="cta-primary" data-action="new-run">[ENTER] NEW RUN</button>
        </div>
      </div>
    </main>
  `;
}

function renderRulesModal(showRules) {
  if (!showRules) return '';
  return `
    <div class="modal-backdrop" data-action="close-rules">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="SPELLSMITH Codex">
        <div class="modal-head">
          <strong style="font-family:var(--font-display);font-size:18px;letter-spacing:0.08em;color:var(--accent-amber)">SPELLSMITH CODEX &amp; RELIC GUIDE</strong>
          <button type="button" class="icon-btn" data-action="close-rules">[ESC] CLOSE</button>
        </div>
        <div class="modal-grid">
          <div class="modal-block">
            <h4>CORE FORMULA &amp; PIERCE</h4>
            <div>Final DMG = (Letter Sum + Σ +ADD Relics) × Π ×MULT Relics − Shield.<br>
            Boss shields reset every turn. Forging <strong>5+ letters</strong> (6+ on Censor T5) triggers <strong>PIERCE</strong> and ignores all Shield.</div>
          </div>
          <div class="modal-block">
            <h4>TILE STATES &amp; ANTI-BRICK</h4>
            <div>Every refill aims for <strong>3–5 vowels (A E I O U)</strong> and always keeps 2+ unlocked against next turn's lock (extra vowels only when a LOCK forces it). No word possible? <strong>[0] SCRAP</strong> redraws for 0 DMG. <strong>RUST</strong> sets tile value to 1; <strong>HEX</strong> disables all ×MULT when forged.</div>
          </div>
          <div class="modal-block">
            <h4>AFFIX MATCHING (TRANSPARENT)</h4>
            <div>Prefixes (<strong>RE-, UN-, EX-</strong>) &amp; Suffixes (<strong>-ED, -ER, -ING</strong>) match spelling when 2+ stem letters remain. <strong>Grammarian's Glass</strong> checks real root forms.</div>
          </div>
          <div class="modal-block">
            <h4>KEY RELICS IN POOL (14 TOTAL)</h4>
            <div>${Object.values(RELIC_CATALOG)
              .slice(0, 8)
              .map((r) => `<strong>${escapeHtml(r.name)}</strong> (${escapeHtml(r.badge)})`)
              .join(' · ')}…</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/** Render the active screen into #app. */
export function renderGame(rootEl, state, uiFlags, audio) {
  let bodyHtml = '';
  if (state.phase === 'title') bodyHtml = renderTitleScreen(state);
  else if (state.phase === 'draft') bodyHtml = renderDraftScreen(state);
  else if (state.phase === 'battle') bodyHtml = renderBattleScreen(state);
  else bodyHtml = renderSummaryScreen(state);

  rootEl.innerHTML = `
    ${renderHeader(state, audio)}
    ${bodyHtml}
    ${renderFooter(state.phase)}
    ${renderRulesModal(uiFlags.showRules)}
  `;
}
