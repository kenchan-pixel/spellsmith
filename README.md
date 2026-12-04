# SPELLSMITH

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/kenchan-pixel/spellsmith/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/kenchan-pixel/spellsmith/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

An original offline tactical word-forging roguelike. Draft synergistic smithing relics, forge 3–9 letter English words on your Spell Anvil to shatter boss shields, carry key letters safely into upcoming turns, and defeat all 3 Wardens in 16 total turns or fewer.

## Run it

```sh
node serve.ts --port 4173   # then open http://127.0.0.1:4173/
```

## Quick Start (Local Browser)

Requires **Node.js 22+** (zero external packages, zero network calls):

```bash
node serve.ts
# or specify a custom port:
node serve.ts --port 4173
```

Then open `http://127.0.0.1:4173/` (or jump straight to a deterministic run seed such as `http://127.0.0.1:4173/?seed=SMITH-001`).

## Core Rules & Controls

- **Carry-Over Forge Rack (9 Tiles)**: Only forged tiles are discarded and redrawn at turn end; unused tiles carry forward so you can set up multi-turn combos or avoid incoming threats.
- **Anti-Brick Guarantees**: Every refill aims for 3–5 vowels (`A, E, I, O, U`), always keeps 2+ vowels usable next turn despite Warden vowel locks (adding extra vowels only when a lock forces it), and pairs `Q` with `U`. If no word can be forged, `0` / **SCRAP TURN** redraws for 0 DMG.
- **Transparent Damage Formula**:
  `Final DMG = max(0, (Sum of Letters + Sum(+ADD Relics)) × Product(×MULT Relics) − Effective Shield)`
- **Shield Pierce**: Words of **5+ letters** (6+ on Turn 5 of Act II) trigger **PIERCE**, ignoring Boss Shield completely.
- **Threats & Reforge**: Wardens telegraph end-of-turn **RUST** (tile drops to `1 pt`), **LOCK** (vowel groups unusable), and **HEX** (forging a hexed tile disables all `×MULT` relics for that cast). Spend battle **Reforge** charges (`Tab` or right-click) to swap and cleanse bad tiles without spending a turn.

### Controls

| Input | Action |
|---|---|
| `A–Z` / `1–9` / Click tile | Forge letter onto Spell Anvil (or click Anvil tile to return) |
| `Backspace` / `Esc` | Remove last tile / Clear Spell Anvil (or exit Reforge mode) |
| `Space` | Shuffle Forge Hand order |
| `Tab` / Right-click tile | Toggle Reforge mode & mark tiles to swap |
| `Enter` | Cast Spell (or confirm Reforge / confirm 0-DMG cast — press again, holding the key does not confirm) |
| `0` | Scrap turn (only when Reforge is spent or no word is possible) |
| `?` | Toggle Codex & Relic Guide |

## Submission Packager

```bash
MAKEFUN_OUTPUT_DIR=./out node main.ts
```

Deterministic packager writing `game/`, `screenshots/`, and canonical `dossier.json` into `MAKEFUN_OUTPUT_DIR` (defaults to `/output`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
