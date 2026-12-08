# Bank Shot FC — Ricochet Wall Soccer

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/mola000011/soccer-bankshot-20261208/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/mola000011/soccer-bankshot-20261208/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Five-a-side soccer in a walled arena. The top and bottom rails are **bank walls**:
bounce a shot off one and score, and the goal counts **double**. The aim line
predicts the ricochet while you charge, so every attack is a geometry problem —
beat the keeper direct, or bank it past him for ×2.

## Play

Serve `game/` with any static server (for example
`python3 -m http.server --directory game`) and open it in a desktop browser. No network, no build step.

- **WASD / arrows** — move
- **Shift** — sprint (stamina arc around your player)
- **Mouse** — aim; the dashed line shows the shot and its wall reflection
- **Hold + release mouse** — charged shot
- **E / right-click** — pass into the best lane
- **Space / click** — slide tackle when defending
- **Q** — switch player
- **R** — rematch after full time

2:00 match against a pressing CPU side with diving keepers. Level at the
whistle goes to golden goal.

## Structure

- `game/src/config.js` — arena geometry, kits, formations, rules
- `game/src/world.js` — simulation: possession, bank shots, AI, keepers, clock
- `game/src/render.js` — pitch, crowd, players, scoreboard, banners
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized kicks, wall pings, whistle, crowd
- `game/src/main.js` — loop and screenshot staging
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output`, writes the dossier

MIT licensed.
