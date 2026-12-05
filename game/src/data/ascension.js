import { getBossIntent } from './bosses.js';

export const ASCENSIONS = [
  { level: -1, title: 'Story', detail: 'Gentler Wardens, +1 turn each, 3 Reforges, 3 Sparks per fight.' },
  { level: 0, title: 'Apprentice', detail: 'Standard rules. Start with 15 Embers.' },
  { level: 1, title: 'Ironclad', detail: 'Wardens and Elites gain HP (about +15% for most encounters).' },
  { level: 2, title: 'Lean Forge', detail: 'Start with 0 Embers. Shop prices rise 20%.' },
  { level: 3, title: 'Heavy Bastion', detail: 'Wardens gain 2 Shield on shielded turns.' },
  { level: 4, title: 'Cursed Crucible', detail: 'A consonant starts Rusted in Acts I–III or Hexed in IV–V.' },
  { level: 5, title: 'Grandmaster', detail: 'Acts III–V lose a turn. Act V starts with one base Reforge and reaches Finale on T5.' },
];

export function wardenTurnBudget(level) {
  return level < 0 ? 33 : level === 5 ? 25 : 28;
}

// The finale HP curve leaves room for the earlier Wardens to matter at low ascensions.
const MIRROR_SCRIBE_BASE_HP = [225, 200, 200, 200, 200, 190];
const LAST_WORD_BASE_HP = [null, 272, 280, 296, 313, 315];

function storySchedule(template) {
  const s = { ...template.schedule };
  const filler = {
    iron_gate: [4, { label: 'OPEN', detail: '' }],
    censor: [5, { label: 'SHIELD', detail: '', showShield: true }],
    lexicon_wraith: [6, { label: 'HEX 1', detail: '', end: 'hex_1' }],
    mirror_scribe: [6, { label: 'RUST', detail: '', end: 'rust_1' }],
    last_word: [5, { label: 'DAMPEN ×2', detail: 'Caps the spell multiplier at ×2.', multCap: 2, end: 'hex_1' }],
  }[template.id];
  if (!filler) return template.schedule;
  const [at, extraSlot] = filler;
  const extended = {};
  for (let t = 1; t <= template.turns; t++) {
    extended[t >= at ? t + 1 : t] = s[t];
  }
  extended[at] = extraSlot;
  return extended;
}

export function scaleEncounter(template, level) {
  const story = level < 0 && !template.isElite;
  const shorter = level === 5 && !template.isElite && template.act >= 3;
  const turns = story ? template.turns + 1 : template.turns - Number(shorter);
  let schedule = story ? storySchedule(template) : shorter ? { ...template.schedule } : template.schedule;
  if (shorter) {
    // Preserve The Last Word's Finale on the last available turn of Grandmaster.
    if (template.id === 'last_word') schedule[turns] = schedule[template.turns];
    delete schedule[template.turns];
  }
  const hpCurve = template.id === 'last_word' ? LAST_WORD_BASE_HP
    : template.id === 'mirror_scribe' ? MIRROR_SCRIBE_BASE_HP : null;
  const baseHp = hpCurve?.[Math.max(0, level)] ?? template.maxHp;
  const maxHp = level < 0
    ? Math.ceil(baseHp * (!template.isElite && template.act >= 3 ? 0.8 : 0.9))
    : level >= 1 ? Math.ceil(baseHp * 115 / 100) : baseHp;
  const boss = {
    ...template,
    maxHp,
    turns,
    schedule,
    shieldBonus: level >= 3 && !template.isElite ? 2 : 0,
    pierceCap: level < 0 ? 5 : Infinity,
  };
  boss.schedule = Object.fromEntries(Object.entries(schedule).map(([turn, slot]) => {
    const { trackLabel, nextLabel } = getBossIntent(boss, Number(turn));
    return [turn, { ...slot, trackLabel, nextLabel }];
  }));
  return boss;
}
