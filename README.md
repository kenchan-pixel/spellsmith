# SPELLSMITH

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/kenchan-pixel/spellsmith/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/kenchan-pixel/spellsmith/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

An original offline tactical word-forging roguelike. Forge 3–9 letter English words, carry tiles forward to Temper them, and build a five-slot loadout from 30 relics. Defeat five Wardens across four crossroads.

**Play in your browser:** https://kenchan-pixel.github.io/spellsmith/ (desktop Chrome; the same static `game/` folder, fully offline after load)

## Run it

```sh
node serve.ts   # then open http://127.0.0.1:4173/
```

## Quick Start (Local Browser)

Requires **Node.js 22+** (zero external packages, zero network calls):

```bash
node serve.ts
# or specify a custom port:
node serve.ts --port 4195
```

Then open `http://127.0.0.1:4173/` (or jump straight to a deterministic run seed such as `http://127.0.0.1:4173/?seed=SMITH-001`).

## Core Rules & Controls

- **Starter Kits** — Each seed deals one of six curated three-relic kits (e.g. CLASSIC FORGE, GOLD RUSH, TWIN FORGE). Every kit offers three different build directions; pick 1 of 3 to begin Act I.
- **Carry-Over Forge Rack** — Spend tiles from a nine-tile rack. Unused tiles become Tempered after a turn and can trigger carryover relics.
- **Anti-Brick Guarantees**: Every refill aims for 3–5 vowels (`A, E, I, O, U`), keeps 2+ vowels usable next turn despite Warden vowel locks, and pairs `Q` with `U`.
- **Scrap** — Spend 1 turn for 0 DMG during battle outside Reforge mode, even with a playable word or Reforge charges left. Scrap replaces the anvil tiles, or up to four unlocked tiles if the anvil is empty. The preview includes extra tiles displaced to balance the refill. The final turn ends the fight without a redraw.
- **Spell damage** — Add tile points and additive relic bonuses, apply the effective multiplier and Warden passives, then subtract Shield. Forge at the telegraphed Pierce length to ignore Shield.
- **Threats & Reforge** — RUST drops a tile to 1 point. LOCK blocks the indicated vowels or consonants. HEX suppresses multiplier relics. MIRROR halves the damage of consecutive spells of equal length. DAMPEN caps the multiplier at ×2. EPILOGUE forbids repeat words and halves short words until FINALE. Reforge swaps tiles without spending a turn.
- **Crossroads & Embers** — Win Embers by defeating enemies quickly and overkilling. Challenge an Elite for a Rare+ draft, trade at a Peddler, take a Hearth boon, or visit a Shrine. Elite defeat ends the run. Elite turns are excluded from grading. A shop replacement requires enough Embers for the listed price and settles on confirmation. Trade-in pays half the outgoing relic's base rarity price, before Ascension markup.
- **Story, Ascension & grade** — **STORY** (`-1`) and **A0–A5** are available from the start. STORY softens Warden/Elite HP (0.9× in Acts I–II & Elites, 0.8× in Acts III–V), grants +1 turn per Warden (33-turn budget, `S ≤ 21 / A ≤ 25 / B ≤ 29 / C ≤ 33`), caps Pierce at 5 letters, gives 3 base Reforges, and provides 3 **Forge Spark** hints per fight (`1` per fight on `A0–A2`, `0` on `A3–A5`). On A0–A5, The Last Word has 284 HP at A0 and 363 HP at A5, with a 28-turn Warden budget (25 at A5) and victory grades `S ≤ 17` (`16` at A5), `A ≤ 21`, `B ≤ 25`, `C ≤ 28`. Defeat scores `F`. Seed records stay in this browser per difficulty.
- **Rack Insight & Forge Spark** — The Forge Hand bar live-counts formable everyday words (`COMMON`, `MAX L`, and valid `PIERCE` candidates). Press `/` (or click `SPARK`) once to spend a charge and reveal a prefix/length/damage clue (`Stage 1`), and press `/` again (or click the clue button) to load that word onto the Spell Anvil (`Stage 2`, ready to inspect or cast).

### Controls

| Input | Action |
|---|---|
| `A–Z` / `1–9` / Click tile | Forge letter onto Spell Anvil (or click Anvil tile to return); `1–N` picks options on menu screens |
| `Backspace` / `Esc` | Remove last tile / Clear Spell Anvil (or cancel Reforge, restoring the anvil; close dialogs). In battle `Esc` also drops keyboard focus so `Tab` reforges again |
| `Space` | Shuffle Forge Hand order |
| `Tab` (nothing focused) / Right-click tile | Toggle Reforge mode & mark tiles to swap — Reforge is free. Once a tile or button has focus, `Tab` / `Shift+Tab` move focus normally |
| `Enter` | Cast Spell (or confirm Reforge). A 0-DMG cast needs a second `Enter`; holding the key does not confirm. On a focused tile or button, `Enter` / `Space` activates that control instead |
| `0` | Scrap turn: −1 turn, 0 DMG. Hover or focus the button to see which tiles are discarded |
| `/` | Forge Spark: first press reveals a common-word clue; second press (or click) loads it onto the anvil |
| `← → ↑ ↓` | Select difficulty (`STORY`, `A0–A5`, also `-` / `0–5`) on Title; move between cards or Codex tabs |
| `R` / `L` or `Esc` | Peddler: reroll / leave |
| `?` | Toggle Codex (rules, all 30 relics, Wardens at your Ascension, records, replay tutorial) |

## Submission Packager

```bash
MAKEFUN_OUTPUT_DIR=/tmp/spellsmith-out node main.ts
```

Deterministic packager writing `game/`, `screenshots/`, and canonical `dossier.json` into `MAKEFUN_OUTPUT_DIR` (defaults to `/output`). The output directory must be outside the repository; the packager refuses paths that resolve back into it.

For a headless balance check, run `node scripts/verify-balance.mjs`.

Word list credit — ENABLE (public domain), [Wordnik wordlist](https://github.com/wordnik/wordlist) (MIT), and [SCOWL / ESDB](https://wordlist.aspell.net) size 80 (Kevin Atkinson; complete third-party notices in [LICENSE](LICENSE) and [game/data/WORDLIST-NOTICES.txt](game/data/WORDLIST-NOTICES.txt)). The list ships packed as `game/data/words.txt`, one line per initial letter with words separated by spaces.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
