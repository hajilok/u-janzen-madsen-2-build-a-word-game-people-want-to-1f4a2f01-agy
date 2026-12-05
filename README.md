[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?ref=41fw6r6c)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/hajilok/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-agy/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?ref=41fw6r6c)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/hajilok/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-agy/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?ref=41fw6r6c)

# DOVETAIL — Interlocking Word Joinery

Carve interlocking English word chains from an **Anchor** word to a **Keystone** goal in 5 joints or fewer. Every new word starts with the previous word's **last 2–4 letters**—overlapped seam tiles are **FREE**, while only new trailing letters spend tiles from your 16-tile carved workbench rack.

## The Wordplay Twist
- **Free Dovetail Overlaps (`2–4` letters):** Deeper seams conserve rack tiles and multiply word points (`2-tile ×2`, `3-tile ×3`, `4-tile ×4`).
- **Gilded `★` Brass Tiles:** Two bonus tiles on each rack award `+75` each when inlaid into a forged word.
- **Keystone Lock:** Bridge into the Keystone's first 2–4 letters (`+200` to `+400` lock bonus) and bank spared joints & rack tiles for a `★★★ Master Joiner` grade.
- **8 Solver-Verified Blueprints + Infinite Seeded Workshop:** Backed by a 35,959-word offline binary English lexicon (`game/assets/lexicon.bin`) with real-time overlap snapping, explicit move diagnostics, BFS hints, and procedural Web Audio wood-and-brass foley.

## Play Locally
```bash
node serve.ts
# Open http://localhost:8080 in desktop Chrome
```

## Controls
- **Type `A–Z`** or **click rack tiles** to build your next word
- **`Tab`** or **click seam pills / tail letters** to choose 2-, 3-, or 4-letter overlap
- **`Enter`** forge word · **`Backspace`** delete letter / undo last joint · **`Space`** smart hint · **`?`** rules
