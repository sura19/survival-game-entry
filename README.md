# Emberfall — a survival game

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sura19/survival-game-entry/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200/leaderboard)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sura19/survival-game-entry/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200/leaderboard)

Entry for [Make the best survival game](https://make.fun/c/best-survival-game-20261130-2200) ($100, 50 paid places).

## The game

**Emberfall** is an original 2D top-down survival game that runs offline in a
desktop browser from static files — no network requests, no libraries, every
pixel drawn in code. You are a lone survivor in a pine clearing. Gather by
day, craft by dusk, survive the night.

- **A living world** — grass, dirt and meadow patches, a shimmering pond,
  pine trees, rocks and berry bushes, all grown from a seed.
- **Day and night** — the light shifts from morning gold through dusk orange
  to a dark, dangerous night. Hunger drains with time; at night the wolves
  come, faster and bolder.
- **Gather and craft** — chop wood, mine stone, pick berries. Spend them on a
  **campfire** (warm light that keeps wolves back and heals you), **wooden
  walls** (wolves cannot pass), or a **berry meal** (food for the road). Wood
  for a fire is wood you cannot spend on a wall: choose.
- **A threat you can answer** — wolves stalk, circle firelight and bite. Your
  axe drives them off, and a fallen wolf leaves meat behind.
- **Weather and mood** — rain moves in with the dark; the campfire flickers;
  the HUD (health, hunger, day clock, pack) is drawn in the same flat art as
  the world.

## How to play

| Key / mouse | Action |
|---|---|
| WASD / arrow keys | Move |
| E (hold) or click a tree, rock or bush | Gather it |
| Space or click near a wolf | Swing the axe |
| C, then 1–3 or click a recipe | Open crafting; build a campfire, a wall, a meal |
| Q or click food in the pack | Eat (berries, meat, meals) |
| 1–5 | Pack slots |
| P / Esc | Pause |
| R | Try again after the night takes you |

Survive as many nights as you can. Your score is the nights survived, the
resources gathered, the things built and the wolves driven off.

## Files

- `main.ts` — the entry program (Node 22, standard library only): copies
  `game/` and `screenshots/` to `/output` and writes `dossier.json` with the
  vendored make.fun library.
- `game/index.html` + `game/src/` — the game itself, one file per job:
  `config.js` (tuning), `random.js` (seeded RNG), `world.js` (terrain,
  nodes, structures), `entities.js` (the survivor and the wolves),
  `game.js` (the rules), `render.js` (all the drawing), `input.js`
  (keyboard and mouse), `shots.js` (the staged screenshot scenes),
  `main.js` (bootstrap and the game loop).
- `screenshots/` — four real renders of the game's own code: the title
  screen, gathering by day, night at the campfire with wolves closing in,
  and the craft panel with walls standing.

## Run it

Serve `game/` with any static server and open `index.html` in desktop
Chrome — for example `python3 -m http.server` inside `game/`, then
http://localhost:8000. To reproduce the entry output:
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
