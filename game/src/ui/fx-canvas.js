/**
 * Presentational juice layer: one pointer-events-none canvas for particles, damage popups, callouts and relic cascades.
 */

import { REDUCED, drawText, spritePixels, spriteIdOf, spriteOrigin, STAGE, textWidth } from './pixel-sprites.js';

const GOLD = '#ffb833';
const CRIT = '#fff099';
const EMBER = '#ff6b2b';
const PIERCE = '#38e59a';
const HAZ = { rust: '#c95d32', hex: '#c466ff', lock: '#5cc8ff', frost: '#5cc8ff' };
// Engine hazard kinds are UPPERCASE and may be compound (LOCK_CONS).
const hzName = (k) => String(k ?? '').toLowerCase().split('_')[0];
const hzCol = (k) => HAZ[hzName(k)] ?? '#e63946';

export function createFx({ audio, warden, appEl }) {
  const cv = document.createElement('canvas');
  cv.id = 'fx-layer';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const c = cv.getContext('2d');
  const parts = [];
  const texts = [];
  const frames = [];
  let raf = 0;
  let last = 0;
  const timers = new Set();
  /** setTimeout that is cancelled by reset() (e.g. when a new encounter starts). */
  const later = (fn, ms) => {
    const id = setTimeout(() => (timers.delete(id), fn()), ms);
    timers.add(id);
  };

  const zoom = () => appEl.getBoundingClientRect().width / 1280 || 1;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = false;
  }
  resize();
  addEventListener('resize', resize);

  function kick() {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function burst(x, y, n, colors, speed = 220, life = 0.42, size = 3, grav = 500) {
    if (REDUCED) return;
    const z = zoom();
    for (let i = 0; i < n && parts.length < 220; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65) * z;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4 * z, life: life * (0.6 + Math.random() * 0.4), max: life, c: colors[i % colors.length], s: Math.max(2, Math.round(size * z)), g: grav * z });
    }
    kick();
  }

  /** Floating pixel-font text; `big` pops in from 1.6x. */
  function popup(text, x, y, { color = GOLD, s = 4, dur = 420, rise = 34, big = false } = {}) {
    texts.push({ text, x, y, color, s, dur, rise: REDUCED ? 0 : rise, big, born: performance.now() });
    kick();
  }

  function callout(text, color = GOLD, rect, delay = 0) {
    const r = rect ?? appEl.getBoundingClientRect();
    later(() => popup(text, r.left + r.width / 2, r.top + r.height * 0.32, { color, s: 6, dur: 440, rise: 18, big: true }), delay);
  }

  function frame(rect, color, dur = 240) {
    if (!rect) return;
    frames.push({ r: rect, color, born: performance.now(), dur });
    kick();
  }

  function shake(el, cls = 'fx-shake', ms = 200) {
    if (REDUCED || !el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }

  function tick(now) {
    const dt = Math.min(48, now - last) / 1000;
    last = now;
    c.clearRect(0, 0, innerWidth, innerHeight);
    const z = zoom();
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        parts.splice(i, 1);
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      c.fillStyle = p.c;
      c.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      const t = (now - f.born) / f.dur;
      if (t >= 1) {
        frames.splice(i, 1);
        continue;
      }
      if (t < 0) continue;
      c.globalAlpha = 1 - t;
      c.strokeStyle = f.color;
      const w = Math.max(2, Math.round(3 * z));
      c.lineWidth = w;
      const g = REDUCED ? 0 : Math.round(t * 6 * z);
      c.strokeRect(f.r.left - g, f.r.top - g, f.r.width + g * 2, f.r.height + g * 2);
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      const k = (now - t.born) / t.dur;
      if (k >= 1) {
        texts.splice(i, 1);
        continue;
      }
      if (k < 0) continue;
      const pop = t.big && !REDUCED ? Math.max(1, 1.6 - k * 5) : 1;
      const s = Math.max(1, Math.round(t.s * z * pop));
      const w = textWidth(t.text, s);
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const x = Math.round(t.x - w / 2);
      const y = Math.round(t.y - t.rise * z * Math.sqrt(k) - 3.5 * s);
      drawText(c, t.text, x, y, s, t.color, '#120e14');
    }
    c.globalAlpha = 1;
    raf = parts.length || texts.length || frames.length ? requestAnimationFrame(tick) : 0;
    if (!raf) c.clearRect(0, 0, innerWidth, innerHeight);
  }

  function center(r) {
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 3 };
  }

  return {
    burst,
    popup,
    callout,
    shake,
    later,
    reset() {
      timers.forEach(clearTimeout);
      timers.clear();
      parts.length = texts.length = frames.length = 0;
    },
    onTileForge(rackIndex, tile, wordLen = 1, tileRect) {
      audio.playAnvilClang?.(tile?.tier ?? 1, wordLen);
      if (tileRect) {
        const col = tile?.tier === 3 ? [CRIT, GOLD] : [EMBER, GOLD];
        burst(tileRect.left + tileRect.width / 2, tileRect.bottom - 4, 6, col, 160, 0.3, 3, 700);
      }
    },
    onCast(meta, bossRect, ctx = {}) {
      if (!meta) return;
      const { x, y } = center(bossRect);
      const dmg = meta.damage ?? 0;
      const broke = meta.shieldBroken ?? ('shieldCountered' in meta ? meta.shieldCountered && dmg > 0 : meta.pierced && dmg > 0);
      audio.playCast(broke, meta.isLethal);
      if (broke) audio.playPierceShatter?.();
      if (dmg > 0) {
        warden?.hit(Math.min(4, 1 + dmg / 15));
        shake(appEl);
        burst(x, y, broke ? 22 : 14, broke ? [PIERCE, '#b8ffd8', CRIT] : [EMBER, GOLD, CRIT], 260);
      }
      const big = dmg >= 25 || meta.isLethal;
      popup(dmg > 0 ? `-${dmg}` : ctx.zeroLabel ?? 'BLOCKED', x, bossRect ? bossRect.top + bossRect.height * 0.45 : y, { color: dmg <= 0 ? '#948592' : big ? CRIT : GOLD, s: big ? 7 : 5, big, rise: 40 });
      const calls = [];
      if (meta.isLethal) calls.push(['LETHAL!', '#e63946']);
      else if (broke) calls.push(['PIERCE!', PIERCE]);
      const mirror = (meta.triggers ?? []).find((tr) => tr.relicId === 'mirror_die');
      if (meta.isPalindrome) calls.push([mirror?.label ? `PALINDROME ${mirror.label}!` : 'PALINDROME!', '#c466ff']);
      if ((meta.word?.length ?? 0) >= 7) calls.push(['OVERFORGE!', EMBER]);
      if (meta.embersEarned > 0) calls.push([`+${meta.embersEarned} EMBERS`, GOLD]);
      calls.forEach(([t, col], i) => callout(t, col, ctx.anvilRect, 80 + i * 150));
      (meta.triggers ?? []).forEach((tr, i) => {
        const r = ctx.relicRects?.get(tr.relicId);
        later(() => {
          audio.playRelicPing?.(i);
          if (!r) return;
          frame(r, GOLD, 260);
          popup(tr.label ?? '', r.right - 30, r.top + r.height / 2 + 6, { color: CRIT, s: 2, dur: 360, rise: 14 });
        }, 60 * i);
      });
    },
    onHazard(hazardsHit, bossRect) {
      if (!hazardsHit?.length) return;
      audio.playHazardWarning?.();
      warden?.pulse(hzCol(hazardsHit[0].kind));
      const { x } = center(bossRect);
      hazardsHit.forEach((h, i) => {
        const label = `${hzName(h.kind).toUpperCase()} ${(h.letters ?? []).join('')}`.trim();
        later(() => popup(label, x, (bossRect?.bottom ?? 200) - 8, { color: hzCol(h.kind), s: 3, dur: 420, rise: 20 }), i * 120);
      });
    },
    onBossDefeat(boss, stageRect) {
      audio.playBossDefeat?.();
      if (stageRect && !REDUCED) {
        const id = spriteIdOf(boss);
        const variant = boss?.paletteVariant;
        const u = stageRect.width / STAGE.W;
        const o = spriteOrigin(id, variant);
        const px = spritePixels(id, variant);
        for (let i = 0; i < px.length; i += 2) {
          const p = px[i];
          const sx = stageRect.left + (o.x + p.x) * u;
          const sy = stageRect.top + (o.y + p.y) * u;
          const a = Math.atan2(p.y - 12, p.x - 11.5) + (Math.random() - 0.5);
          const v = (90 + Math.random() * 200) * zoom();
          parts.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.45, max: 0.45, c: p.c, s: Math.ceil(u), g: 600 });
        }
        kick();
      }
      warden?.hide();
      const { x, y } = center(stageRect);
      burst(x, y, 30, [GOLD, CRIT, '#ffffff'], 320, 0.45);
      callout(boss?.isElite ? 'ELITE FELLED!' : 'WARDEN FELLED!', GOLD, stageRect ? { left: stageRect.left, top: stageRect.top + 40, width: stageRect.width + 360, height: stageRect.height } : null, 120);
    },
    onDefeat(rect) {
      audio.playDefeat?.();
      shake(appEl);
      callout('OUT OF TURNS', '#ff5c6a', rect, 120);
    },
    onShopBuy(rect) {
      audio.playShopBuy?.();
      const { x, y } = center(rect);
      burst(x, y, 14, [GOLD, CRIT, '#e8b85a'], 200, 0.36);
    },
    onInvalid(el) {
      audio.playInvalid();
      shake(el, 'fx-nudge', 180);
    },
  };
}
