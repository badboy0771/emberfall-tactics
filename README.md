# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/badboy0771/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/badboy0771/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics battle in pure HTML/CSS/JavaScript — no dependencies, no build step. Run `node serve.ts` and open http://localhost:8080, or open `game/index.html` directly.

**The Ashen Legion is crossing the river.** You command a company of six — Knight, Cavalier, Archer, Mage, Spearman and Cleric — against seven enemy units on a 12×8 battlefield split by a river with two fort-guarded crossings. Rout them all before they rout you.

## Features

- **Real tactics terrain** — forests (+2 DEF, cost 2 movement), mountains (+3 DEF, cost 3), impassable river, and forts (+2 DEF, heal 6 HP per turn). Movement uses terrain-cost pathfinding, so positioning genuinely matters.
- **Six distinct classes** (plus the enemy Berserker), each with its own HP / ATK / DEF / movement / range: a tanky Knight, a 7-move Cavalier, a range-3 Archer, a Mage whose magic ignores half of all defence, a Spearman, and a Cleric who heals allies for 14 HP.
- **Full combat system** — move-then-attack flow, blue movement highlights, red attack tiles, green heal tiles, damage variance, 12% critical hits, and counterattacks when the defender survives in range.
- **Combat forecast** — hover a target to see expected damage, counter damage, and whether the blow is lethal before you commit.
- **A thinking enemy AI** — every Ashen unit scores every reachable tile: damage dealt, kill bonuses, hunting wounded units, terrain cover, counterattack risk, retreating to forts when hurt, and advancing on your line. It will go for your Mage.
- **Progression** — units earn XP for fighting and level up (+4 HP, +2 ATK, +1 DEF).
- **Polish** — HP bars and numbers on every unit, floating damage numbers, hit-shake animation, battle log, selected-unit panel with XP bar, terrain inspector, company roster cards, three difficulties, sound effects (WebAudio, mutable), keyboard shortcuts (E = end turn, W = wait), help modal, and victory/defeat screens with battle statistics.

## How to play

1. Click one of your blue units (Ser Aldric starts selected). Blue tiles show where it can move.
2. Click a blue tile to move, then click a red-highlighted enemy to attack — or press **Wait**. You can also attack without moving.
3. Select Sister Wren (Cleric) and click a wounded ally to heal instead.
4. Press **End Turn** (or E) when done — or simply act with everyone and the enemy phase begins automatically.
5. Win by routing all 7 Ashen Legion units.

Tip: park the Knight on a fort at the crossing, screen Mira the Mage with Bram the Spearman, use forest and mountain cover against their archers, and send Lyra the Cavalier around the flank to hunt Sable.

## Tech

Static site in `game/` (`index.html` + `app.css` + `app.js`), zero external dependencies. `node serve.ts` serves it locally on port 8080 (`--port <n>` to change). `node main.ts` is the make.fun entrypoint: it copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` there using the vendored library in `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).

---

Built for the [make.fun](https://make.fun) bounty "Make the best turn-based tactics game". Join make.fun with referral code `k699ajzx`.
