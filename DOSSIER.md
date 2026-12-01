# NEON SWARM: Overcharge

**A wave-based neon arena shooter where every kill feeds the Overcharge Chain — and a full meter turns one shot into chain lightning that leaps 5 enemies for x12.**

WASD moves, the mouse aims, fire is automatic. Kills pour charge into a meter under the score.
The instant it fills, your next shot stops being a bullet: it becomes a chain-lightning bolt that
arcs from the hull through up to **five** nearby enemies, killing each one at the next rung of the
multiplier ladder. One bolt that clears a crowd is worth more than twenty careful single kills, so
the game pays you for diving into the swarm with a full meter.

## The mechanic, counted

| | |
|---|---|
| Charge per kill | 14 of 100 (8 kills to full, chained kills refund 45% of that) |
| Chain targets per bolt | **5** (nearest live enemies to the firing line, inside 350 px) |
| Multiplier ladder | **x2 → x3 → x5 → x8 → x12**, one rung per link |
| A 5-link bolt | kills 5 enemies at 2x, 3x, 5x, 8x, 12x in one shot |
| Best-chain record | shown on the game-over panel, kept per run |

The bolt is drawn as a real arc through every enemy it struck — the links are visible as glowing
rings on the bodies it consumed, so `CHAIN x12` can be counted off the screen.

## What is in the game

- **3 enemy kinds**, one behaviour each, one colour each:
  - **Chaser** (magenta, 100 pts) — homes straight at you.
  - **Dasher** (amber, 150 pts) — telegraphs, then lunges at 540 px/s.
  - **Splitter** (green, 180 pts) — tanky; breaks into **2** smaller spawn on death.
- **Waves** — numbered, starting at 5 enemies and adding 2 a wave (capped at 34), with speed
  scaling +5.5% per wave to a 1.85x ceiling. Every wave opens with a **3-second "WAVE N" banner**
  that names the incoming kinds.
- **3 lives**, drawn as ship icons bottom-left, spent ones as hollow outlines.
- **Invulnerability flash** for 1.3 s after a hit, with particles and a screen shake.
- **Screen shake and shockwave rings** on chain kills, sized by the multiplier reached.
- **Instant restart** on R or a click, from the game-over panel or mid-run.

## HUD — all on screen at once

- **SCORE** top centre, large, zero-padded to 6 digits.
- **CHARGE meter** directly under it, labelled `OVERCHARGE CHAIN`, filling cyan→violet, with a
  pulse ring and `FULL — NEXT SHOT CHAINS` when armed.
- **WAVE** top right, with `N LEFT` under it.
- **LIVES** bottom left, as icons plus `n / 3`.
- **CHAIN xN** in the top left when a bolt lands, with the link count that earned it.
- **CHAIN LADDER** bottom right, `x2 x3 x5 x8 x12`, the reached rung lit.
- A soft scrim behind the top and bottom HUD bands, so no enemy can sit on the score, the charge
  meter or the lives row.

## Controls

| Input | Action |
|---|---|
| WASD / arrow keys | move |
| mouse | aim (fire is automatic) |
| no mouse movement | the ship auto-aims at the nearest enemy, so it is fully playable on keys alone |
| R | instant restart |
| P / Escape | pause |
| M | mute |
| click | start, or restart from the game-over panel |

## Determinism

One seeded RNG (mulberry32) drives every random draw — wave composition, spawn ring angle, chain
bolt jitter, particles. The simulation advances in fixed **1/60 s** steps. Same seed, same run: a
staged screenshot can be retaken exactly. The seed is in the URL (`?seed=12345`) and printed in
the bottom-right corner of the HUD.

## Staging and snapshot API — `window.__NEONSWARM__`

Every call returns the state it produced, so a script can assert on it. `snapshot()` is the shape
the orchestrator reads.

| Call | Effect |
|---|---|
| `snapshot()` | `{ screen, score, lives, wave, waveReached, charge, chargeRatio, chargeFull, enemies, enemiesLeft, bestChain, chainMultiplier, kills, chainKills, banner, seed, kinds }` |
| `version` | build string |
| `seed` | the run's seed |
| `setSeed(n)` | reseed and reset |
| `start()` / `restart()` | begin a fresh run at wave 1 |
| `setWave(n)` | jump to a wave and spawn its whole swarm at once |
| `setScore(n)` | set the score |
| `setLives(n)` | set lives; `0` forces the game-over screen |
| `setCharge(r)` | `0..1` of the meter; `1` arms the Overcharge Chain |
| `spawnMix(specs)` | replace the arena: `[{kind,x,y}]` or `[{kind,count}]` rings |
| `addMix(specs)` | add to the arena without clearing it |
| `spawnRing(kind, n)` | a ring of `n` of one kind |
| `clearEnemies()` | empty the arena |
| `fireChain()` | fire a real bolt now through the damage path |
| `advance(seconds)` | step the simulation, painting nothing |
| `forceGameOver()` | jump to the game-over panel |
| `freeze(bool)` / `pause(bool)` | hold the simulation, keep painting |
| `placePlayer(x,y)` / `aimAt(x,y)` | move / aim the ship |
| `stage(name)` | a repeatable scene: `title`, `play`, `chain`, `over` |
| `scenes()` | the scene names this build knows |

## Files — one job each

| File | Job |
|---|---|
| `game/index.html` | the page: one canvas, one module script, nothing else |
| `game/src/main.js` | boot and the single loop (fixed-step accumulator, screen routing) |
| `game/src/config.js` | every tuning number, colour and label |
| `game/src/rng.js` | seeded RNG (mulberry32) — the determinism contract |
| `game/src/player.js` | the ship: movement, aim, cooldown, lives, invulnerability |
| `game/src/enemies.js` | the three kinds, their steering, their drawing, dying silhouettes |
| `game/src/chain.js` | the Overcharge Chain: meter, target selection, bolt geometry, drawing |
| `game/src/world.js` | one run's simulation: waves, collisions, scoring, events |
| `game/src/hud.js` | score, charge meter, wave, lives, chain readout, ladder |
| `game/src/screens.js` | title, pause and game-over panels |
| `game/src/particles.js` | shards, shockwave rings, screen shake |
| `game/src/bullets.js` | ordinary shots and their hit test |
| `game/src/input.js` | WASD, mouse aim, key actions, keyboard-only auto-aim |
| `game/src/audio.js` | Web Audio synth beeps — no audio files |
| `game/src/stage.js` | `window.__NEONSWARM__` and the repeatable scenes |
| `main.ts` | copies `game/` and `screenshots/` into the output root, writes `dossier.json` |
