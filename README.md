[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?ref=41fw6r6c)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/hajilok/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-agy/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?ref=41fw6r6c)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/hajilok/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-agy/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?ref=41fw6r6c)

# DOVETAIL — Interlocking Word Joinery

Carve interlocking English word chains from an **Anchor** word to a **Keystone** goal in 5 joints or fewer. Every new word starts with the previous word's **last 2–4 letters**—overlapped seam tiles are **FREE**, while only new trailing letters spend tiles from your 16-tile carved workbench rack.

## The Wordplay Twist
- **Free Dovetail Overlaps (`2–4` letters):** Deeper seams conserve rack tiles and multiply word points (`2-tile ×2`, `3-tile ×3`, `4-tile Master ×4`).
- **Live Rack-Aware Seam Caliper:** Shows the exact count of valid English words craftable right now from your remaining rack for each available overlap length (`2–4`).
- **1× `✦` Brass Shim Wild Tenon & Gilded `★` Tiles:** Spend your single Brass Shim to stamp any wild letter `A–Z`, or keep it untouched for a `+100 Pure Wood` victory bonus alongside `+75` gilded tiles.
- **Keystone Lock & Live Split Victory Showcase:** Bridge into the Keystone's first 2–4 letters (`+200` to `+400` lock bonus) and admire your completed glowing word sculpture above the Master Joiner's Certificate.
- **8 Solver-Verified Blueprints + Infinite Seeded Workshop:** Backed by a 35,959-word offline binary English lexicon (`game/assets/lexicon.bin`), procedural woodgrain & brass joinery canvas, BFS hints, and Web Audio foley.

## Play Locally
```bash
node serve.ts
# Open http://localhost:8080 in desktop Chrome
```

## Controls
- **Type `A–Z`** or **click rack tiles** to build your next word
- **`Tab`** or **`2`–`4`** (or click caliper pills / tail letters) to switch 2-, 3-, or 4-letter overlap
- **`1`** (or click **`✦ SHIM`**) to arm or stamp your 1-use Brass Shim wild letter
- **`Enter`** forge word · **`Backspace`** delete letter / undo last joint · **`Space`** smart hint · **`?`** rules
