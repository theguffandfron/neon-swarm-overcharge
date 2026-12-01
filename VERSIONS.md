# VERSIONS — measured facts only

Every number below was produced by a command run in this session on the entry repo
`~/workspace/makefun-tasks/entries/arcade`. Nothing here is estimated.

## Repo file list, byte sizes

Sizes from `wc -c`. The harness files are byte-identical to the kit (`sha256sum` matched all three).

| File | Bytes | Note |
|---|---|---|
| `game/index.html` | 1014 | one canvas, one module script, a11y status line |
| `game/src/main.js` | 5873 | boot + fixed-step loop |
| `game/src/config.js` | 2241 | all tuning values |
| `game/src/rng.js` | 912 | mulberry32 seeded RNG |
| `game/src/player.js` | 4415 | ship: movement, aim, lives, invulnerability |
| `game/src/enemies.js` | 9252 | chaser / dasher / splitter, steering, dying silhouettes |
| `game/src/chain.js` | 7657 | Overcharge Chain: meter, targeting, bolt geometry, drawing |
| `game/src/world.js` | 12982 | one run's simulation, waves, scoring, events |
| `game/src/hud.js` | 11742 | score, charge meter, wave, lives, chain readout, ladder |
| `game/src/screens.js` | 8356 | title, pause, game-over panels |
| `game/src/particles.js` | 4100 | shards, shockwave rings, screen shake |
| `game/src/bullets.js` | 2298 | ordinary shots and hit test |
| `game/src/input.js` | 4001 | WASD, mouse aim, key actions, keyboard auto-aim |
| `game/src/audio.js` | 4363 | Web Audio synth, no audio files |
| `game/src/stage.js` | 14490 | `window.__NEONSWARM__` + repeatable scenes |
| `main.ts` | 9972 | kit copy, unchanged |
| `serve.ts` | 2612 | kit copy, unchanged |
| `vendor/makefun-game.ts` | 56282 | kit copy, unchanged |
| `DOSSIER.md` | 6179 | |

`game/` total: 15 JS modules + `index.html`. `game/index.html` is 1014 bytes, far under the 1 MiB cap.

sha256 of the three harness files, entry vs kit starter (all three pairs matched):

```
a49a31dd51632fd11417659de17355afb52473c166ec58c2e3d4ce955aadf14e  main.ts
f792cf3350c9b1789b2e576584b6db14000d20ab00cf05569fb4fe474b45522f  serve.ts
dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129  vendor/makefun-game.ts
```

## Grader simulation

Run from `/` with `MAKEFUN_OUTPUT_DIR` pointing at a fresh directory, exactly as the grader does.

| Run | Command | Exit |
|---|---|---|
| 1 | `cd / && MAKEFUN_OUTPUT_DIR=/tmp/arcade-grade1 node ~/.../entries/arcade/main.ts` | **0** |
| 2 | `cd / && MAKEFUN_OUTPUT_DIR=/tmp/arcade-grade2 node ~/.../entries/arcade/main.ts` | **0** |

Both output directories contained `game/`, `screenshots/`, `dossier.json` and nothing else at the
root. `dossier.json` was **188047 bytes** in both runs and parsed with
`node -e "require('/tmp/arcade-gradeN/dossier.json')"`, reporting keys `cover, images, schema,
text`. `find /tmp/arcade-gradeN -type l | wc -l` returned **0** in both — no symlinks. The two
outputs were byte-identical in structure and file sizes.

Content checks on the built output:

- `grep -rInE "https?:|//host.tld/" game/` → no matches. No network references anywhere under `game/`.
- No absolute filesystem paths in `game/*.html` or `game/src/*.js`.
- `game/index.html` 1014 bytes (cap 1 MiB).

Two grader-sim runs happened before the mode fix below and each also exited 0 — `main.ts` never
validates modes, so a `600` file passes the script and only fails later at scoring. That is why the
mode finding matters: exit 0 is not proof the output is scorable.

## File modes — the one real finding

The repo files were created with **0600** because this shell runs `umask 0007`; `cpSync` in
`main.ts` preserves modes, so the first grader sims produced `600` game files, which the grader
would reject (it wants `644` files / `755` directories).

Fix: the source tree was chmodded, not the harness.

```
find game -type d -exec chmod 755 {} +
find game -type f -exec chmod 644 {} +
chmod 644 DOSSIER.md main.ts serve.ts vendor/makefun-game.ts screenshots/*.jpg
chmod 755 screenshots vendor game
```

After the fix, re-running the grader sim twice gave exit 0 both times and the output showed
`644` for every game file and `755` for `game/`. Confirmed umask-independent by running the same
command under `umask 022`, which produced `644` files, `755` directories, and a `755` output root.

## What was actually run against the game

Served with `node serve.ts --port 8099` (HTTP 200 for `/` and `/src/main.js`) and driven in headless
Chromium through the persistent Playwright install
(`PLAYWRIGHT_BROWSERS_PATH=~/workspace/.playwright-browsers`, `~/workspace/shotvenv/bin/python`).

- Page load: `window.__NEONSWARM__` present, **zero console errors, zero warnings, zero page errors**.
- All four staged scenes returned a snapshot: `title`, `play` (wave 6, 10 enemies: 6 chaser /
  2 dasher / 2 splitter, score 18640, charge 44%), `chain` (wave 8, CHAIN x12, 5 kills at
  multipliers 2/3/5/8/12, charge refunded to 32%), `over` (score 157420, wave 11, best chain 12).
- Determinism: calling `stage('chain')` twice returned identical JSON (`{"same": true}`).
- Live play: started a run, held `D` for 2.2 s — score rose, kills counted, banner counted down.
- `advance(20)` cleared waves 1→3 with kills and a chain kill, no errors.
- `setLives(0)` flipped the screen to `over`; `restart()` returned to `screen: play`, wave 1,
  3 lives, score 0, banner 3.0.
- API exercise returned: `setWave(12)→wave 12`, `setScore(99999)→99999`, `setLives(1)→1`,
  `setCharge(1)→chargeFull true`, `spawnMix([{splitter,count:4}])→4 enemies`,
  `addMix([{dasher}])→5 enemies`, `spawnRing('chaser',7)→7 enemies`, `fireChain()` linked a real
  bolt and scored it, `scenes()→[title,play,chain,over]`.

Bugs found by these runs and fixed: `snapshot().screen` reported the world's screen instead of the
game's (two sources of truth); `setWave` spawned one enemy because the placement helper cleared the
array per call; the bolt was drawn through empty space because chain victims vanished instantly
(fixed with a 0.34 s dying silhouette at each strike point); the `CHAIN xN` plate covered the bolt
(moved to the top-left slot); enemies could sit on the score and charge bar (added a HUD scrim);
the chain frame read `0%` right after a bolt (staged path now refunds the same 45% the live path
does); title-screen controls were too dim to read (`PALETTE.control`).

Each of those was found by looking at the rendered frame or by reading the snapshot back — the
units in `game/` parse with `node --check` (15/15 clean) and pass a load with zero console output,
which caught none of them. Boot-clean is not the bar; a judge looking at the screenshot is.

## `window.__NEONSWARM__` — full surface

23 keys, from `Object.keys(window.__NEONSWARM__).sort()`:

```
addMix, advance, aimAt, clearEnemies, fireChain, forceGameOver, freeze, pause,
placePlayer, restart, scenes, seed, setCharge, setLives, setScore, setSeed,
setWave, snapshot, spawnMix, spawnRing, stage, start, version
```

`snapshot()` returns:
`{ screen, score, lives, wave, waveReached, charge, chargeRatio, chargeFull, enemies,
enemiesLeft, bestChain, chainMultiplier, kills, chainKills, banner, seed, kinds }`

Scenes: `title`, `play`, `chain`, `over`. Every mutator returns the state it produced, so a script
can assert without a second call.

## Not done in this session

No commit, no submit — the orchestrator does both. `screenshots/` still holds the kit's three
placeholder JPEGs (`1-start.jpg` 24973 B, `2-play.jpg` 14403 B, `3-end.jpg` 24786 B); they are
replaced with staged shots of this game before submit.
