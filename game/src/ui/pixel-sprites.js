/**
 * Code-generated pixel art: 5x7 bitmap font, palette-indexed Warden sprites, and persistent stage canvases.
 */

const CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ!-+×.:/?'%*@^";
const FD = 'ehjlphe4c4444eeh1248vu11e11u26aiv22vgu11heegguhhev124888ehhehheehhf11eehhvhhhuhhuhhuehgggheuhhhhhuvgguggvvggugggehgnhhfhhhvhhhe44444e72222ichikokihggggggvhrllhhhhhpljhhehhhhheuhhugggehhhliduhhukihfgge11uv444444hhhhhhehhhhha4hhhlllahha4ahhhha4444v1248gv4444404000e000044v4400ha4ah00000004040004011248ggeh124044400000pp248jj36cv6coevlvea0013ms80';
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** Live binding: follows OS reduced-motion changes without a reload. */
export let REDUCED = !!mq?.matches;
mq?.addEventListener?.('change', (e) => (REDUCED = e.matches));

export const textWidth = (t, s = 1) => Math.max(0, String(t).length * 6 - 1) * s;

/** Draw uppercase pixel text; `shadow` adds a hard 1-cell drop shadow. */
export function drawText(ctx, text, x, y, s, color, shadow) {
  const t = String(text).toUpperCase();
  if (shadow) drawText(ctx, t, x + s, y + s, s, shadow);
  ctx.fillStyle = color;
  for (let i = 0; i < t.length; i++) {
    const gi = CH.indexOf(t[i]);
    if (gi < 0) continue;
    for (let r = 0; r < 7; r++) {
      const bits = parseInt(FD[gi * 7 + r], 32);
      for (let c = 0; c < 5; c++) if (bits & (16 >> c)) ctx.fillRect(x + (i * 6 + c) * s, y + r * s, s, s);
    }
  }
}

const urlCache = new Map();
export function cachedURL(key, w, h, paint) {
  let url = urlCache.get(key);
  if (!url) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, w);
    cv.height = h;
    paint(cv.getContext('2d'));
    urlCache.set(key, (url = cv.toDataURL()));
  }
  return url;
}

/** Inline pixel-font label (masked, tinted by CSS `color`). */
export function pxText(text, s = 3, cls = '') {
  const t = String(text).toUpperCase();
  const w = textWidth(t, s);
  const url = cachedURL(`t${s}${t}`, w, 7 * s, (c) => drawText(c, t, 0, 0, s, '#fff'));
  return `<i class="ptxt ${cls}" role="img" aria-label="${t.replace(/"/g, '')}" style="width:${w}px;height:${7 * s}px;--m:url(${url})"></i>`;
}

// ---------- Warden sprites (24x24; 12-col rows are mirrored) ----------
const K = '#120e14';
const SPR = {
  iron_gate: {
    g: '|......kkkkkk|.....kbbbbbb|.....kbccccc|.....kbkkkkk|.....kbkyxkk|.....kbkkkkk|.....kbbgbbb|..kkkkkkkkkk|.kbbbgbbbbbb|kbccbbbbbbbb|kbcbbkkkkkkk|kbcbkyayxaxx|kbcbkyayxaxx|kbcbkaaaaaaa|kbcbkyayxaxx|kbcbkyayxaxx|kbcbkyayxaxx|kbcbkkkkkkkk|kbbbbbbgbbbb|.kkbbbbbbbbb|...kbbbkkkkk|...kbbbk....|..kkkkkk....',
    p: { a: '#2a2f3a', b: '#4a5262', c: '#8a94a6', g: '#e8b85a' },
    glow: { x: ['#fff099', '#ffe0a0', '#fffbe0'], y: ['#ff6b2b', '#ffb833', '#c95d32'] },
    aura: '#ff6b2b',
  },
  censor: {
    g: '...........k|..........kd|.........kde|........kdde|.......kddee|......kddekk|......kdekkk|.....kddkyxx|.....kdekhhh|.....kddkkyy|....kdddekkk|....kddeeeee|...kdddeeeee|...kddeekkkk|..kdddekwwww|..kddeekwnff|..kdddekwwff|.kdddeekwnww|.kddddekkkkk|kdddddeeeeee|kddddeeeeeee|kdkddkdddkde|k.k..k...k.k|',
    p: { d: '#3a1d2a', e: '#6b2d40', h: '#e8b85a', w: '#f2e6cf', n: '#8c6239', f: '#c0202a' },
    glow: { x: ['#ff5a5a', '#ff9090', '#ff3030'], y: ['#e63946', '#b02030', '#e63946'] },
    aura: '#e63946',
  },
  lexicon_wraith: {
    g: '......g..g.g|......gg.ggg|......ghgghg|......kkkkkk|.....kvvvvvv|.....kvkkvvv|.....kvkxvvv|.....kvvvvvk|......kvkwkw|.......kvvvv|....kkkuuuuu|...kuuuuvuuu|..kuuuvvuuuu|..kuuvvuuuuu|.kuuvuuuuuuu|.kuvuuukkkkk|kuuuuukwwwwk|kuuuukwnwnwk|.kuukwwwwwwk|.ku.kkkkkkkk|..u.u..u....|.u.....u....||',
    p: { g: '#e8b85a', h: '#ff6b2b', v: '#c9b8e8', u: '#3a2358', w: '#e8dcc0', n: '#7d6d7a' },
    glow: { x: ['#c466ff', '#f0d0ff', '#9a40e0'] },
    aura: '#c466ff',
  },
  mirror_scribe: {
    g: '........kkkk|......kkgggg|.....kgghhhh|....kghkkkkk|....kghkcccc|...kghkcbbbb|...kghkcbbbb|...kghkcbxxb|...kghkcbbbb|...kghkcbbbb|...kghkcbbkk|...kghkcbbbb|....kghkcbbb|....kghkkccc|.....kghkkkk|......kgghhh|..q.....kkkk|.qq...kbbbbb|.qw..kbccbbb|..qw.kbcbbgb|...qkbbcbbbb|....kbbbbbbb|....kkkkkkkk|',
    p: { g: '#8c6239', h: '#e8b85a', c: '#d8e4f0', b: '#8fa3bb', q: '#f7ecd8', w: '#5cc8ff' },
    right: { c: '#9aa9bd', b: '#56637a' },
    glow: { x: ['#5cc8ff', '#c0ecff', '#3a90d0'] },
    aura: '#5cc8ff',
  },
  last_word: {
    g: '|...........e|..........ef|.........efw|..........fw|...........e|.kkkk.......|kppppkkkk...|kpqqppppkkkk|kpppqqppppgk|kpqqpppkkkkk|kpppqqkxxxxx|kpqqpkxxxrrr|kppppkxxxrrr|kpqqppkxxxxx|kppppppkkkkk|kpqqppqqppgk|kppppppppppk|kgkkkpppppgk|kggggkkkkppk|.kkkgggggkkk|....kkkkkkgk|.........kkk|',
    p: { p: '#f7ecd8', q: '#c4b299', g: '#ffb833', r: '#e63946' },
    glow: { x: ['#fff099', '#ffffff', '#ffd27a'], f: ['#ff6b2b', '#ff8a3a', '#e05a20'], e: ['#ffb833', '#ffd27a', '#ff9a2a'], w: ['#fff099', '#ffe0a0', '#ffffff'] },
    aura: '#ffb833',
  },
  elite: {
    g: '|........kkkk|.......kbbbb|......kbcccc|......kbckkk|......kbckyx|......kbbbkx|.......kbbkk|..kkkk.kkkkk|.kbccbkbbbbb|kbcccbkbcbbb|kbbbbbkkkkkk|.kkbbkkaaaaa|..kbkaayyyyy|..kbkayxxyyx|..kbkaaaaaaa|..kbk.kaaaaa|..kgk..kaaaa|...k...kbbbb|.......kbbkk|......kbbbk.|......kkkkk.||',
    p: { a: '#2a2f3a', b: '#5a5f6e', c: '#a8b0c0', g: '#e8b85a' },
    glow: { x: ['#fff099', '#ffffff', '#ffe0a0'], y: ['#ff6b2b', '#ffb833', '#ff8a3a'] },
    aura: '#ffb833',
  },
  rust_hound: {
    g: '..kk........|.kbk........|.kbbk.......|.kbcbk......|.kbcbbkkkkkk|.kbbbbbbbbbb|..kbbbbbbbbb|..kbkkkbbbbb|..kbkyxkbbbb|..kbbkkbbbbb|...kbbbbcccc|...kbbbcccck|....kbbcccck|....kkwkkkkk|.....kawkaaa|......kkbbbb|.kkbbbkkbbbb|kbbbbbbbbcbb|kbbbbbbbccbb|kbbkbbbbbcbb|kbbk.kbbkbbb|kbbk.kbbk.kk|kcck.kcck...|kkkk.kkkk...',
    p: { a: '#2a2f3a', b: '#5a5f6e', c: '#a8b0c0', g: '#e8b85a', w: '#f2e6cf' },
    glow: { x: ['#fff099', '#ffffff', '#ffe0a0'], y: ['#ff6b2b', '#ffb833', '#ff8a3a'] },
    aura: '#ffb833',
  },
  seal_warden: {
    g: '...........k|..........kb|.........kbb|..x.....kbbb|..y....kbbkk|..w...kbbkaa|..w...kbkaya|..w...kbkaaa|..w..kbbbkaa|.kgk.kbbbbkk|..kk.kbbbbbb|...kkbbcbbbb|....kbbcbbbb|....kbcbbbkk|...kbbcbbkrr|...kbcbbbkrg|...kbcbbbkrr|..kbbcbbbbkk|..kbcbbbbbbb|.kbbcbbbbbbb|.kbcbbbbbbbb|kbbcbbbbbbbb|kkkkkkkkkkkk',
    p: { a: '#2a2f3a', b: '#5a5f6e', c: '#a8b0c0', g: '#e8b85a', w: '#f2e6cf', r: '#c0202a' },
    glow: { x: ['#fff099', '#ffffff', '#ffe0a0'], y: ['#ff6b2b', '#ffb833', '#ff8a3a'] },
    aura: '#ffb833',
  },
  hex_weaver: {
    g: '.k..........|.kk.........|..kck.......|..kcck..kkkk|...kcckkbbbb|....kckbbbbb|.....kbbbbbb|.....kbkkkkk|.....kbkyyyy|.....kbkkkkk|.....kbbbbkg|..kkkkkbbbkg|.kccccckkggg|kcbbbbckbbkc|kbbbbbbkbbkx|.kbbkbbkbbkc|.kbbkbbbbbkx|.kaakbbbbbkc|..kk.kbbbbkx|.....kbbbbkc|.....kbbk.kk|.....kbbk...|....kkbbk...|....kkkkk...',
    p: { a: '#2a2f3a', b: '#5a5f6e', c: '#a8b0c0', g: '#e8b85a' },
    glow: { x: ['#fff099', '#ffffff', '#ffe0a0'], y: ['#ff6b2b', '#ffb833', '#ff8a3a'] },
    aura: '#ffb833',
  },
};
const ELITE_NAMES = { 'OXIDE HOUND': 'rust_hound', 'WAX INQUISITOR': 'seal_warden', 'RUNE REAVER': 'hex_weaver' };
/** Sprite id for a warden/elite/record (elites share spriteId 'elite'; pick their own silhouette by id or name). */
export const spriteIdOf = (b) => (SPR[b?.id] ? b.id : ELITE_NAMES[b?.name] ?? (SPR[b?.spriteId] ? b.spriteId : 'elite'));
const VARIANTS = {
  rust: { a: '#3a2418', b: '#8a4a2a', c: '#c97a4a', glow: { y: ['#ff6b2b', '#ff9a4a', '#c95d32'] }, aura: '#c95d32' },
  frost: { a: '#1d3a4e', b: '#4a7a9a', c: '#a8e0ff', glow: { y: ['#5cc8ff', '#c0ecff', '#3a90d0'], x: ['#ffffff', '#e0f6ff', '#ffffff'] }, aura: '#5cc8ff' },
  void: { a: '#241536', b: '#4b2a6e', c: '#9a66d8', glow: { y: ['#c466ff', '#e0a0ff', '#8a30d0'], x: ['#ffffff', '#f0d0ff', '#ffffff'] }, aura: '#c466ff' },
};

function spriteDef(id, variant) {
  const base = SPR[id] ?? SPR.elite;
  const v = VARIANTS[variant];
  if (!v) return base;
  const { glow, aura, ...pal } = v;
  return { ...base, p: { ...base.p, ...pal }, glow: { ...base.glow, ...glow }, aura };
}

function spriteRows(def) {
  return def.g.split('|').map((r) => (r.length === 24 ? r : r.padEnd(12, '.') + [...r.padEnd(12, '.')].reverse().join('')));
}

function colorAt(def, ch, x, frame) {
  if (ch === '.') return null;
  if (ch === 'k') return K;
  if (def.glow?.[ch]) return def.glow[ch][frame % 3];
  if (x >= 12 && def.right?.[ch]) return def.right[ch];
  return def.p[ch] ?? '#ff00ff';
}

/** Non-transparent sprite pixels in sprite units (used by the death shatter). */
export function spritePixels(id, variant) {
  const def = spriteDef(id, variant);
  const out = [];
  spriteRows(def).forEach((row, y) => [...row].forEach((ch, x) => {
    const c = colorAt(def, ch, x, 0);
    if (c) out.push({ x, y, c });
  }));
  return out;
}

const frameCache = new Map();
function spriteFrame(id, variant, frame, tint) {
  const key = `${id}|${variant}|${frame}|${tint}`;
  let cv = frameCache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = 24;
  const ctx = cv.getContext('2d');
  const def = spriteDef(id, variant);
  spriteRows(def).forEach((row, y) => [...row].forEach((ch, x) => {
    const c = colorAt(def, ch, x, frame);
    if (!c) return;
    ctx.fillStyle = tint || c;
    ctx.fillRect(x, y, 1, 1);
  }));
  frameCache.set(key, cv);
  return cv;
}

/** Static portrait data URL (24×24 sprite units, CSS scales it). */
export const spriteURL = (id, variant) => cachedURL(`spr|${id}|${variant}`, 24, 24, (c) => c.drawImage(spriteFrame(id, variant, 0), 0, 0));

// ---------- Warden stage (persistent canvas; survives innerHTML re-renders) ----------
export const STAGE = { W: 44, H: 32, OX: 10, OY: 5 };
let bgCanvas = null;
function stageBackdrop() {
  if (bgCanvas) return bgCanvas;
  bgCanvas = document.createElement('canvas');
  bgCanvas.width = STAGE.W;
  bgCanvas.height = STAGE.H;
  const c = bgCanvas.getContext('2d');
  c.fillStyle = '#120e14';
  c.fillRect(0, 0, STAGE.W, STAGE.H);
  for (let row = 0; row < 7; row++) {
    for (let col = -1; col < 7; col++) {
      const x = col * 8 + (row % 2 ? 4 : 0);
      c.fillStyle = (row * 7 + col * 3) % 5 === 0 ? '#2a2130' : '#1f1825';
      c.fillRect(x + 1, row * 4 + 1, 7, 3);
      c.fillStyle = '#2f2537';
      c.fillRect(x + 1, row * 4 + 1, 7, 1);
    }
  }
  const g = c.createRadialGradient(22, 18, 1, 22, 18, 20);
  g.addColorStop(0, 'rgba(255,140,60,0.30)');
  g.addColorStop(1, 'rgba(18,14,20,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, STAGE.W, STAGE.H);
  c.fillStyle = '#2a2130';
  c.fillRect(0, 28, STAGE.W, 4);
  c.fillStyle = '#4a3b52';
  c.fillRect(0, 28, STAGE.W, 1);
  c.fillStyle = '#120e14';
  for (let x = 3; x < STAGE.W; x += 7) c.fillRect(x, 29, 1, 3);
  return bgCanvas;
}

function drawTorch(c, x, t) {
  c.fillStyle = '#4a3b52';
  c.fillRect(x, 13, 2, 4);
  c.fillStyle = '#8c6239';
  c.fillRect(x - 1, 12, 4, 1);
  const f = Math.floor(t / 110) % 3;
  const h = [4, 5, 4][f];
  c.fillStyle = '#ff6b2b';
  c.fillRect(x - (f === 1 ? 1 : 0), 12 - h, 2 + (f === 1 ? 1 : 0), h);
  c.fillStyle = '#ffb833';
  c.fillRect(x, 12 - h + 1, 2, h - 2);
  c.fillStyle = '#fff099';
  c.fillRect(x + (f === 2 ? 1 : 0), 10, 1, 1);
}

function bottomRow(id, variant) {
  const rows = spriteRows(spriteDef(id, variant));
  for (let y = rows.length - 1; y >= 0; y--) if (/[^.]/.test(rows[y])) return y;
  return 23;
}

/** Sprite origin within the stage, bottom-aligned to the floor line. */
export function spriteOrigin(id, variant) {
  return { x: STAGE.OX, y: 28 - bottomRow(id, variant) };
}

function drawExtras(c, id, t, ox, oy) {
  if (id === 'lexicon_wraith') {
    for (let i = 0; i < 3; i++) {
      const a = t / 700 + (i * Math.PI * 2) / 3;
      c.fillStyle = i === 0 ? '#e8b85a' : '#c466ff';
      c.fillRect(Math.round(ox + 11.5 + Math.cos(a) * 13), Math.round(oy + 10 + Math.sin(a) * 4), 1, 1);
    }
  } else if (id === 'last_word') {
    for (let i = 0; i < 10; i++) {
      const a = t / 900 + (i * Math.PI * 2) / 10;
      c.fillStyle = i % 2 ? '#fff099' : '#e8b85a';
      c.fillRect(Math.round(ox + 11.5 + Math.cos(a) * 7), Math.round(oy + 3.5 + Math.sin(a) * 3), 1, 1);
    }
  } else if (id === 'mirror_scribe') {
    const p = (t / 40) % 60;
    c.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 9; i++) {
      const x = Math.round(ox + 6 + p - 20 + i);
      const y = oy + 4 + i;
      if (x > ox + 7 && x < ox + 17 && y < oy + 14) c.fillRect(x, y, 1, 1);
    }
  }
}

export function createWardenView() {
  const cv = document.createElement('canvas');
  cv.width = STAGE.W;
  cv.height = STAGE.H;
  cv.className = 'warden-cv';
  const c = cv.getContext('2d');
  let id = 'elite';
  let variant = 'default';
  let flashUntil = 0;
  let knockStart = -1e9;
  let knockPow = 0;
  let pulse = null;
  let hidden = false;
  let fightKey = '';
  let raf = 0;

  function draw(now) {
    c.drawImage(stageBackdrop(), 0, 0);
    const t = REDUCED ? 0 : now;
    drawTorch(c, 3, t);
    drawTorch(c, 39, t + 170);
    const o = spriteOrigin(id, variant);
    const frame = REDUCED ? 0 : Math.floor(now / 240) % 3;
    const bob = REDUCED ? 0 : frame === 1 ? -1 : 0;
    const k = Math.max(0, 1 - (now - knockStart) / 220);
    const kx = REDUCED ? 0 : Math.round(knockPow * k * k) * (Math.floor(now / 30) % 2 ? 1 : 0.6);
    const x = o.x + Math.round(kx);
    const y = o.y + bob;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(o.x + 5, 28, 14, 1);
    c.fillRect(o.x + 7, 29, 10, 1);
    if (!hidden) {
      if (pulse && now < pulse.until && !REDUCED) {
        const a = (pulse.until - now) / 420;
        c.globalAlpha = Math.min(1, a * 1.4);
        const halo = spriteFrame(id, variant, 0, pulse.color);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) c.drawImage(halo, x + dx, y + dy);
        c.globalAlpha = 1;
      }
      c.drawImage(spriteFrame(id, variant, frame, now < flashUntil && !REDUCED ? '#ffffff' : ''), x, y);
      drawExtras(c, id, t, x, y);
    }
    raf = cv.isConnected ? requestAnimationFrame(draw) : 0;
  }

  return {
    canvas: cv,
    set(nextId, nextVariant, key) {
      if (key !== fightKey) [hidden, flashUntil, knockStart, pulse] = [false, 0, -1e9, null];
      fightKey = key;
      id = SPR[nextId] ? nextId : 'elite';
      variant = nextVariant ?? 'default';
    },
    hit(power = 2) {
      const now = performance.now();
      flashUntil = now + 90;
      knockStart = now;
      knockPow = Math.min(4, power);
    },
    pulse(color) {
      pulse = { color: color ?? spriteDef(id, variant).aura, until: performance.now() + 420 };
    },
    hide() {
      hidden = true;
    },
    aura: () => spriteDef(id, variant).aura,
    mount(slot) {
      if (!slot) return;
      if (cv.parentNode !== slot) slot.appendChild(cv);
      if (!raf) raf = requestAnimationFrame(draw);
    },
  };
}

// ---------- Title forge diorama ----------
const ANVIL = [
  '......kkkkkkkkkkkkkkkkk.',
  'kkkkkkcccccccccccccccck.',
  '.kbbbbbbbbbbbbbbbbbbbbk.',
  '..kkkbbbbbbbbbbbbbbbbk..',
  '.....kkkabbbbbbbbbakk...',
  '........kabbbbbbbak.....',
  '........kaabbbbbaak.....',
  '.......kaaabbbbbaaak....',
  '......kkaaaaaaaaaaakk...',
  '.....kbbbbbbbbbbbbbbbk..',
  '....kbbbbbbbbbbbbbbbbbk.',
  '....kkkkkkkkkkkkkkkkkkk.',
];
const ANVIL_PAL = { k: K, a: '#2a2f3a', b: '#4a5262', c: '#a8b0c0' };

export function drawAnvil(c, x0, y0, s) {
  ANVIL.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    c.fillStyle = ANVIL_PAL[ch];
    c.fillRect(x0 + x * s, y0 + y * s, s, s);
  }));
}

export function anvilURL(s = 2) {
  return cachedURL(`anvil${s}`, 24 * s, 12 * s, (c) => drawAnvil(c, 0, 0, s));
}

export function createTitleStage() {
  const W = 160;
  const H = 44;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  cv.className = 'title-cv';
  const c = cv.getContext('2d');
  const embers = [];
  let raf = 0;
  let lastBurst = 0;
  let last = 0;

  function spawn(x, y, vx, vy, life, col) {
    if (embers.length < 90) embers.push({ x, y, vx, vy, life, max: life, col });
  }

  function draw(ts) {
    const dt = Math.min(50, ts - (last || ts)) / 1000;
    last = ts;
    const now = REDUCED ? 0 : ts;
    c.clearRect(0, 0, W, H);
    const g = c.createRadialGradient(80, 34, 2, 80, 34, 60);
    g.addColorStop(0, 'rgba(255,120,40,0.35)');
    g.addColorStop(1, 'rgba(18,14,20,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#2a2130';
    c.fillRect(0, 42, W, 2);
    drawAnvil(c, 56, 18, 2);
    const hot = Math.floor(now / 160) % 2;
    c.fillStyle = hot ? '#ffb833' : '#ff8a3a';
    c.fillRect(72, 15, 16, 3);
    c.fillStyle = '#fff099';
    c.fillRect(74, 15, 10, 1);
    for (const bx of [22, 132]) {
      c.fillStyle = '#4a3b52';
      c.fillRect(bx, 34, 8, 8);
      c.fillStyle = '#8c6239';
      c.fillRect(bx - 1, 33, 10, 2);
      const f = Math.floor((now + bx * 7) / 120) % 3;
      c.fillStyle = '#ff6b2b';
      c.fillRect(bx + 1, 27 - f, 6, 6 + f);
      c.fillStyle = '#ffb833';
      c.fillRect(bx + 2, 29 - f, 4, 4 + f);
      c.fillStyle = '#fff099';
      c.fillRect(bx + 3 + (f === 1 ? 1 : 0), 30, 1, 2);
      if (!REDUCED && Math.random() < 0.18) spawn(bx + 2 + Math.random() * 4, 27, (Math.random() - 0.5) * 6, -10 - Math.random() * 10, 1.6, '#ffb833');
    }
    if (!REDUCED && Math.random() < 0.25) spawn(72 + Math.random() * 16, 14, (Math.random() - 0.5) * 8, -8 - Math.random() * 12, 2.2, '#ff6b2b');
    if (!REDUCED && ts - lastBurst > 1700) {
      lastBurst = ts;
      for (let i = 0; i < 12; i++) spawn(80, 14, (Math.random() - 0.5) * 60, -20 - Math.random() * 30, 0.6, i % 2 ? '#fff099' : '#ffb833');
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const p = embers[i];
      p.life -= dt;
      if (p.life <= 0) {
        embers.splice(i, 1);
        continue;
      }
      p.vy += 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.globalAlpha = Math.min(1, p.life / p.max + 0.2);
      c.fillStyle = p.col;
      c.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    c.globalAlpha = 1;
    raf = cv.isConnected ? requestAnimationFrame(draw) : 0;
  }

  return {
    canvas: cv,
    mount(slot) {
      if (!slot) return;
      if (cv.parentNode !== slot) slot.appendChild(cv);
      if (!raf) raf = requestAnimationFrame(draw);
    },
  };
}

let wardenSingleton = null;
let titleSingleton = null;
export const getWardenView = () => (wardenSingleton ??= createWardenView());
export const getTitleStage = () => (titleSingleton ??= createTitleStage());
