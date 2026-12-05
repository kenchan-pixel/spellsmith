/**
 * Loads the pixel-art asset (data/pixels.txt): 5x7 font glyphs, Warden sprites, palette variants, the title anvil and 10x10 icons.
 */

/** Parsed art tables, filled once by loadPixelArt() before the first render. */
export const ART = { glyphs: new Map(), sprites: {}, variants: {}, anvil: null, icons: {} };

const pairs = (text) => Object.fromEntries(text.trim().split(/\s+/).map((kv) => {
  const [key, value] = kv.split('=');
  return [key, value.includes(',') ? value.split(',') : value];
}));

/** Parse the block format described at the top of pixels.txt. */
export function parsePixelArt(text) {
  let block = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith(';')) continue;
    const head = line.match(/^\[(\w+) (.+)\]$/);
    if (head) {
      block = { kind: head[1], name: head[2], rows: [], p: {} };
      if (head[1] === 'glyph') ART.glyphs.set(block.name, block.rows);
      else if (head[1] === 'anvil') ART.anvil = block;
      else if (head[1] === 'icon') ART.icons[block.name] = block.rows;
      else (head[1] === 'sprite' ? ART.sprites : ART.variants)[block.name] = block;
      continue;
    }
    const prop = line.match(/^(pal|right|glow|aura) (.+)$/);
    if (!block) throw new Error(`pixels.txt: "${line}" outside a block`);
    if (!prop) block.rows.push(block.kind === 'glyph' ? [...line].reduce((bits, ch) => bits * 2 + (ch === '#'), 0) : line);
    else if (prop[1] === 'aura') block.aura = prop[2];
    else block[prop[1] === 'pal' ? 'p' : prop[1]] = pairs(prop[2]);
  }
  if (!ART.glyphs.size || !ART.anvil || !ART.icons.gem || !ART.sprites.elite) throw new Error('pixels.txt is incomplete');
  return ART;
}
