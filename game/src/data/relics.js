export const STARTER_RELIC_IDS = ['prefix_anvil', 'echo_rune', 'pure_forge'];

const relics = [
  ["prefix_anvil", "Prefix Anvil", "add", "common", "+6 / +18", "AFFIX", "scroll", "+6 DMG, or +18 with RE-, UN-, EX-, DE-, IN-, DIS-, PRE-, PRO-, OVER-, or OUT- (2+ stem)", "RESTORE", "[RE]STORE → +18 DMG"],
  ["suffix_forge", "Suffix Forge", "add", "common", "+6", "AFFIX", "scroll", "Ends -ED, -ER, or -ING (2+ stem)", "BOXING", "BOX[ING] → +6 DMG"],
  ["heavy_metal", "Heavy Metal", "add", "rare", "+5 ea", "GOLD", "hammer", "+5 per gold tile (J K Q X Z)", "BOXING", "X → +5 DMG"],
  ["longbow_seal", "Longbow Seal", "add", "common", "+3 ea", "LENGTH", "key", "+3 per letter past 4", "RESTORE", "7 letters → +9 DMG"],
  ["vowel_spark", "Vowel Spark", "add", "common", "+2 ea", "VOWEL", "flame", "With 3+ vowels, +2 per vowel", "RESTORE", "3 vowels → +6 DMG"],
  ["twin_tongs", "Twin Tongs", "add", "common", "+4 ea", "ECHO", "hammer", "+4 per repeated letter kind", "RESTORE", "R and E repeat → +8 DMG"],
  ["grammarian_glass", "Grammarian's Glass", "add", "common", "+5", "AFFIX", "eye", "+5 for a curated inflected form", "FORGED", "FORGE → FORGED (+5)"],
  ["echo_rune", "Echo Rune", "mult", "rare", "×2", "ECHO", "scroll", "Contains any repeated letter", "RESTORE", "R/E repeat → ×2"],
  ["pure_forge", "Pure Forge", "mult", "rare", "×2", "PURE", "gem", "5+ letters with zero repeats", "BOXING", "6 unique letters → ×2"],
  ["starmetal_core", "Starmetal Core", "mult", "legendary", "×2", "GOLD", "gem", "Contains a gold tile (J K Q X Z)", "QUARTZ", "Q and Z → ×2"],
  ["magnum_seal", "Magnum Seal", "mult", "legendary", "×2", "LENGTH", "book", "7+ letters", "RESTORE", "7 letters → ×2"],
  ["bookend_crest", "Bookend Crest", "mult", "rare", "×2", "ECHO", "mirror", "Starts and ends with the same letter", "ROSTER", "R…R → ×2"],
  ["final_strike", "Final Strike", "mult", "rare", "×2", "TEMPO", "skull", "Final two turns of a battle", "STRIKE", "Clutch turns → ×2"],
  ["master_bellows", "Master Bellows", "util", "rare", "+1 / 4", "CONTROL", "bell", "+1 Reforge and swaps up to 4 tiles", "CLEANSE", "Swap up to four tiles"],
  ["ember_tongs", "Ember Tongs", "add", "common", "+2 ea", "TEMPER", "flame", "+2 per tile held across a turn", "FORGE", "3 Tempered tiles → +6 DMG"],
  ["quench_oil", "Quench Oil", "add", "rare", "+3 ea", "TEMPER", "gem", "+3 per tile left in rack, max +18", "RUNE", "5 held back → +15 DMG"],
  ["patient_crucible", "Patient Crucible", "mult", "legendary", "×2", "TEMPER", "bell", "Forge at least 3 Tempered tiles", "FORGE", "3 Tempered tiles → ×2"],
  ["twin_runes", "Twin Runes", "add", "common", "+6", "PATTERN", "scroll", "Contains adjacent doubled letters", "SPELL", "LL → +6 DMG"],
  ["alphabet_sigil", "Alphabet Sigil", "add", "rare", "+3 ea", "PATTERN", "book", "+3 per adjacent consecutive letter pair, in alphabetical order", "FIRST", "R→S and S→T → +6 DMG"],
  ["cadence_bell", "Cadence Bell", "mult", "rare", "×2", "PATTERN", "bell", "Matches the last cast's initial letter", "CAST", "After CALL → ×2"],
  ["mirror_die", "Mirror Die", "mult", "legendary", "×3", "PATTERN", "mirror", "Reads the same both ways", "KAYAK", "Palindrome → ×3"],
  ["runesmith_scroll", "Runesmith's Scroll", "add", "common", "+5", "LENGTH", "scroll", "Pierce Shield, or forge 5+ vs 0 Shield", "SMITH", "Pierce → +5 DMG"],
  ["feather_quill", "Feather Quill", "add", "common", "+1 ea", "PURE", "feather", "+1 per distinct letter", "BOXING", "6 unique letters → +6 DMG"],
  ["colossus_hammer", "Colossus Hammer", "mult", "legendary", "×3", "LENGTH", "hammer", "8+ letters", "SPECTRAL", "8 letters → ×3"],
  ["gilded_die", "Gilded Die", "add", "common", "+2 ea", "GOLD", "coin", "+2 per B C D F G H M P V W Y tile", "GLYPH", "G Y P H → +8 DMG"],
  ["alchemist_gem", "Alchemist's Gem", "add", "rare", "+8", "GOLD", "gem", "5+ letters with a gold tile", "QUIZZES", "Q or Z → +8 DMG"],
  ["obsidian_skull", "Obsidian Skull", "mult", "rare", "×2", "VOWEL", "skull", "4+ letters with at most one vowel", "GLYPH", "No vowels → ×2"],
  ["miser_purse", "Miser's Purse", "add", "rare", "+1 / 10", "GREED", "coin", "+1 per 10 Embers, max +12", "HOARD", "80 Embers → +8 DMG"],
  ["ward_key", "Warden's Key", "util", "common", "+4", "CONTROL", "key", "Swap locked tiles. First Reforge primes +4.", "UNLOCK", "First Reforge → +4 next cast"],
  ["seer_eye", "Seer's Eye", "util", "legendary", "−1 PRC", "CONTROL", "eye", "Ignore HEX suppression. Pierce with one fewer letter (min 4).", "RUNE", "5+ Pierce becomes 4+"],
];

export const RELIC_CATALOG = Object.fromEntries(relics.map(
  ([id, name, kind, rarity, badge, tag, icon, ruleShort, exampleWord, exampleNote]) =>
    [id, { id, name, kind, rarity, badge, tag, ruleShort, exampleWord, exampleNote, icon }],
));

export const RELIC_ORDER = Object.keys(RELIC_CATALOG);
