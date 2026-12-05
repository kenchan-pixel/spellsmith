export const ASCENSIONS = [
  { level: 0, title: 'Apprentice', detail: 'Standard rules. Start with 15 Embers.' },
  { level: 1, title: 'Ironclad', detail: 'Wardens and Elites have 15% more HP.' },
  { level: 2, title: 'Lean Forge', detail: 'Start with 0 Embers. Shop prices rise 20%.' },
  { level: 3, title: 'Heavy Bastion', detail: 'Wardens gain 2 Shield on shielded turns.' },
  { level: 4, title: 'Cursed Crucible', detail: 'A consonant starts Rusted in Acts I–III or Hexed in IV–V.' },
  { level: 5, title: 'Grandmaster', detail: 'Acts III–V lose a turn. Act V starts with one base Reforge and reaches Finale on T5.' },
];

export function wardenTurnBudget(level) {
  return level === 5 ? 25 : 28;
}

export function scaleEncounter(template, level) {
  const shorter = level === 5 && !template.isElite && template.act >= 3;
  const turns = template.turns - Number(shorter);
  const schedule = shorter ? { ...template.schedule } : template.schedule;
  if (shorter) {
    // Preserve The Last Word's Finale on the last available turn of Grandmaster.
    if (template.id === 'last_word') schedule[turns] = schedule[template.turns];
    delete schedule[template.turns];
  }
  return {
    ...template,
    maxHp: level >= 1 ? Math.ceil(template.maxHp * 115 / 100) : template.maxHp,
    turns,
    schedule,
    shieldBonus: level >= 3 && !template.isElite ? 2 : 0,
  };
}
