// The world: one run's whole simulation, stepped at a fixed 1/60 s. It owns the ship, the swarm,
// the bullets, the charge meter, the score, the wave clock and the events the renderer reacts to.
// Systems live in their own files (player.js, enemies.js, chain.js, bullets.js, particles.js);
// this file is where they are wired into a game: wave N spawns this many of these kinds, a kill
// pays this much and charges this far, and a chain shot is spent here.
import { CHARGE, ENEMY, FIELD, PALETTE, PLAYER, WAVE } from './config.js';
import { createRandom, intBetween, pick, range } from './rng.js';
import { createPlayer, drawPlayer, hurtPlayer, playerCanFire, playerFired, resetPlayer, updatePlayer } from './player.js';
import {
  createEnemy, drawEnemies, drawGhosts, kindsForWave, ringPoint, separateEnemies, updateEnemies,
} from './enemies.js';
import {
  addCharge, chainMultiplier, createChain, drawChain, recordBolt, resetChain, selectChainTargets,
  spendOvercharge, updateChain,
} from './chain.js';
import { bulletHits, drawBullets, pruneBullets, spawnBullet, updateBullets } from './bullets.js';
import {
  burst, createParticles, drawChainFlash, drawParticles, resetParticles, shake, shockwave,
  updateParticles,
} from './particles.js';

/** Event bits a step reports, so main.js can drive sound and screens without polling. */
export const EVENT_SHOT = 1;
export const EVENT_KILL = 2;
export const EVENT_CHAIN = 4;
export const EVENT_CHARGE_FULL = 8;
export const EVENT_HIT = 16;
export const EVENT_OVER = 32;
export const EVENT_WAVE = 64;

/** A fresh world for `seed`. Every random draw comes from this one generator. */
export function createWorld(seed) {
  const world = {
    seed,
    rng: createRandom(seed),
    player: createPlayer(),
    enemies: [],
    bullets: [],
    /** The last third of a second of each chain kill, so the bolt's strike points stay visible. */
    ghosts: [],
    chain: createChain(),
    particles: createParticles(),
    state: {
      screen: 'title',
      score: 0,
      wave: 0,
      banner: 0,
      waveNote: '',
      enemiesLeft: 0,
      spawnQueue: [],
      spawnTimer: 0,
      waveClock: 0,
      time: 0,
      bestChain: 0,
      kills: 0,
      chainKills: 0,
      waveReached: 0,
      player: null,
      chain: null,
      runTime: 0,
      best: 0,
    },
  };
  world.state.player = world.player;
  world.state.chain = world.chain;
  return world;
}

/** Put the world back to a fresh run at wave 1 (used by start and by instant restart). */
export function resetWorld(world) {
  world.rng = createRandom(world.seed);
  resetPlayer(world.player);
  resetChain(world.chain);
  resetParticles(world.particles);
  world.enemies.length = 0;
  world.bullets.length = 0;
  world.ghosts.length = 0;
  const s = world.state;
  s.score = 0;
  s.wave = 0;
  s.banner = 0;
  s.waveNote = '';
  s.enemiesLeft = 0;
  s.spawnQueue.length = 0;
  s.spawnTimer = 0;
  s.waveClock = 0;
  s.time = 0;
  s.bestChain = 0;
  s.kills = 0;
  s.chainKills = 0;
  s.waveReached = 0;
  s.runTime = 0;
  s.screen = 'play';
  beginWave(world, 1);
}

/** How many enemies wave `n` holds: 5, 7, 9 ... capped, with waves past 8 mixing in splitters. */
export function waveSize(n) {
  return Math.min(WAVE.maxSize, WAVE.firstSize + (n - 1) * WAVE.perWave);
}

/** The speed multiplier of wave `n`, which is what makes later waves feel faster. */
export function waveSpeedScale(n) {
  return Math.min(WAVE.maxSpeedScale, 1 + (n - 1) * WAVE.speedPerWave);
}

/** Queue wave `n`'s swarm and open its three-second banner. */
export function beginWave(world, n) {
  const s = world.state;
  s.wave = n;
  s.waveReached = Math.max(s.waveReached, n);
  s.banner = WAVE.bannerSeconds;
  s.spawnTimer = WAVE.spawnGap;
  s.waveClock = 0;
  const kinds = kindsForWave(n);
  const size = waveSize(n);
  s.spawnQueue.length = 0;
  for (let i = 0; i < size; i++) {
    // Waves 3+ mix the three kinds; the splitter share grows slowly so wave 10 is not wall-to-wall.
    let kind;
    if (kinds.length === 1) kind = kinds[0];
    else if (kinds.length === 2) kind = world.rng() < 0.62 ? 'chaser' : 'dasher';
    else {
      const roll = world.rng();
      kind = roll < 0.5 ? 'chaser' : roll < 0.8 ? 'dasher' : 'splitter';
    }
    s.spawnQueue.push(kind);
  }
  s.waveNote = n === 1 ? 'CHASERS INBOUND'
    : n === 2 ? 'NEW: DASHERS — WATCH THE WINDUP'
      : n === 3 ? 'NEW: SPLITTERS — THEY BREAK IN TWO'
        : `${size} HOSTILES · SPEED ${Math.round(waveSpeedScale(n) * 100)}%`;
}

/** Spawn one enemy of `kind` from the ring, at the wave's speed scale. */
function spawn(world, kind) {
  const p = ringPoint(world.rng);
  world.enemies.push(createEnemy(kind, p.x, p.y, waveSpeedScale(world.state.wave), world.rng));
}

/**
 * A kill: score it at `multiplier`, throw particles, charge the meter, split a splitter. Returns
 * true when this kill topped the meter off, so the step can report EVENT_CHARGE_FULL.
 */
function killEnemy(world, enemy, multiplier) {
  enemy.dead = true;
  const spec = ENEMY[enemy.kind];
  const s = world.state;
  s.score += Math.round(spec.score * multiplier);
  s.kills += 1;
  if (multiplier > 1) s.chainKills += 1;
  const big = multiplier > 1;
  burst(world.particles, world.rng, enemy.x, enemy.y, spec.color, big ? 22 : 10, { speed: big ? 340 : 210 });
  burst(world.particles, world.rng, enemy.x, enemy.y, '#ffffff', big ? 8 : 3, { speed: 160, life: 0.3 });
  if (big) {
    // A chained kill leaves its body behind for a third of a second, so the bolt visibly runs
    // through enemies being consumed rather than through empty space.
    world.ghosts.push({ kind: enemy.kind, x: enemy.x, y: enemy.y, life: 0.34, max: 0.34 });
    shockwave(world.particles, enemy.x, enemy.y, PALETTE.chain, 70 + multiplier * 12);
    shake(world.particles, 3 + multiplier * 1.1);
  }
  // A splitter leaves two spawn behind, which is the whole point of the kind.
  if (enemy.kind === 'splitter') {
    for (let i = 0; i < spec.children; i++) {
      const angle = (i / spec.children) * Math.PI * 2 + world.rng();
      const child = createEnemy('mini', enemy.x + Math.cos(angle) * 16, enemy.y + Math.sin(angle) * 16, waveSpeedScale(s.wave), world.rng);
      child.vx = Math.cos(angle) * 170;
      child.vy = Math.sin(angle) * 170;
      world.enemies.push(child);
    }
  }
  // A plain kill charges the meter; a chained kill charges a little less (it already paid more).
  return addCharge(world.chain, multiplier === 1 ? CHARGE.perKill : CHARGE.perKill * 0.45);
}

/**
 * Fire: with an empty meter this is one bullet; with a full meter it is the Overcharge Chain — a
 * bolt that chooses up to five enemies and kills each one at the next rung of the ladder. Returns
 * the events it caused. An armed meter is never wasted: on an empty arena it simply holds.
 */
function fire(world, aim) {
  const player = world.player;
  let events = 0;
  if (!playerCanFire(player)) return events;

  if (world.chain.full) {
    const victims = selectChainTargets(world.enemies, player, aim, world.rng);
    if (victims.length === 0) return events;
    spendOvercharge(world.chain);
    recordBolt(world.chain, player, victims, world.rng);
    for (let i = 0; i < victims.length; i++) {
      if (killEnemy(world, victims[i], chainMultiplier(i))) events |= EVENT_CHARGE_FULL;
    }
    world.state.bestChain = Math.max(world.state.bestChain, world.chain.labelMultiplier);
    playerFired(player);
    return events | EVENT_SHOT | EVENT_CHAIN | EVENT_KILL;
  }

  spawnBullet(world.bullets, player.x, player.y, aim);
  playerFired(player);
  return events | EVENT_SHOT;
}

/** One fixed step: input was already read, aim already resolved. Returns this step's events. */
export function stepWorld(world, dt, move, aim) {
  const s = world.state;
  const player = world.player;
  let events = 0;
  s.time += dt;
  s.runTime += dt;

  if (s.banner > 0) s.banner = Math.max(0, s.banner - dt);

  updatePlayer(player, dt, move, aim);
  updateChain(world.chain, dt);
  updateParticles(world.particles, dt);

  // Spawn the wave, one enemy every spawnGap while its queue lasts.
  if (s.spawnQueue.length > 0) {
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      spawn(world, s.spawnQueue.shift());
      s.spawnTimer = Math.max(0.16, WAVE.spawnGap - s.wave * 0.02);
    }
  }

  updateEnemies(world.enemies, player, dt, s.time);
  separateEnemies(world.enemies);

  // Fire automatically: the mouse aims, the gun answers in the same frame.
  events |= fire(world, aim);

  updateBullets(world.bullets, dt);

  // Bullets against the swarm.
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const b = bulletHits(world.bullets, enemy);
    if (b === null) continue;
    b.dead = true;
    enemy.hp -= PLAYER.bulletDamage;
    enemy.hitFlash = 0.12;
    burst(world.particles, world.rng, b.x, b.y, '#cdf8ff', 3, { speed: 120, life: 0.22 });
    if (enemy.hp <= 0) {
      if (killEnemy(world, enemy, 1)) events |= EVENT_CHARGE_FULL;
      events |= EVENT_KILL;
    }
  }
  pruneBullets(world.bullets);

  // The swarm against the ship.
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const reach = enemy.radius + PLAYER.radius - 2;
    if (dx * dx + dy * dy > reach * reach) continue;
    if (!hurtPlayer(player)) continue;
    events |= EVENT_HIT;
    burst(world.particles, world.rng, player.x, player.y, PALETTE.danger, 26, { speed: 320 });
    shockwave(world.particles, player.x, player.y, PALETTE.danger, 120);
    shake(world.particles, 14);
    // The enemy that landed the hit dies with it, so one contact is one life and not a body on you.
    enemy.dead = true;
    if (player.lives <= 0) {
      s.screen = 'over';
      events |= EVENT_OVER;
    }
  }

  // An enemy pushed out of the arena drifts back rather than sitting in the void.
  for (const e of world.enemies) {
    if (e.dead) continue;
    e.x = Math.max(-120, Math.min(FIELD.width + 120, e.x));
    e.y = Math.max(-120, Math.min(FIELD.height + 120, e.y));
  }

  // A wave is clear when its queue is empty and nothing is standing. The next one starts after a
  // beat, so the banner lands on an empty arena and reads.
  s.enemiesLeft = world.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
  if (s.spawnQueue.length === 0 && s.enemiesLeft === 0 && s.banner <= 0) {
    s.waveClock += dt;
    if (s.waveClock > 0.9) {
      s.score += WAVE.clearBonus;
      s.waveClock = 0;
      beginWave(world, s.wave + 1);
      events |= EVENT_WAVE;
    }
  } else {
    s.waveClock = 0;
  }

  // Compact the swarm once a frame, and age out the chain kills' leftover silhouettes.
  let w = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    if (!world.enemies[i].dead) world.enemies[w++] = world.enemies[i];
  }
  world.enemies.length = w;

  const ghosts = world.ghosts;
  let g = 0;
  for (let i = 0; i < ghosts.length; i++) {
    ghosts[i].life -= dt;
    if (ghosts[i].life > 0) ghosts[g++] = ghosts[i];
  }
  ghosts.length = g;

  return events;
}

/** Paint the arena and everything in it (the HUD is hud.js's job, called after this). */
export function drawWorld(ctx, world) {
  const s = world.state;
  const p = world.particles;
  ctx.save();
  ctx.translate(p.shakeX, p.shakeY);
  drawEnemies(ctx, world.enemies);
  drawGhosts(ctx, world.ghosts);
  drawBullets(ctx, world.bullets);
  drawPlayer(ctx, world.player, s.time);
  drawChain(ctx, world.chain);
  drawParticles(ctx, p);
  drawChainFlash(ctx, world.chain);
  ctx.restore();
}

/** A snapshot of everything the debug API and the stage helpers report. */
export function snapshot(world) {
  const s = world.state;
  return {
    screen: s.screen,
    score: s.score,
    lives: world.player.lives,
    wave: s.wave,
    waveReached: s.waveReached,
    charge: Math.round(world.chain.charge),
    chargeRatio: Number((world.chain.charge / CHARGE.max).toFixed(3)),
    chargeFull: world.chain.full,
    enemies: world.enemies.length,
    enemiesLeft: s.enemiesLeft,
    bestChain: s.bestChain,
    chainMultiplier: world.chain.labelMultiplier,
    kills: s.kills,
    chainKills: s.chainKills,
    banner: Number(s.banner.toFixed(2)),
    seed: world.seed,
    kinds: world.enemies.reduce((acc, e) => {
      acc[e.kind] = (acc[e.kind] ?? 0) + 1;
      return acc;
    }, {}),
  };
}

/**
 * Place a chosen mix of enemies by hand (the stage helpers' entry point): exact kinds and spots,
 * no wave queue involved. With `append` it adds to the arena instead of replacing it.
 */
export function placeEnemies(world, specs, { append = false } = {}) {
  if (!append) world.enemies.length = 0;
  for (const spec of specs) {
    const enemy = createEnemy(spec.kind, spec.x, spec.y, spec.speedScale ?? waveSpeedScale(world.state.wave), world.rng);
    if (spec.hp !== undefined) enemy.hp = spec.hp;
    world.enemies.push(enemy);
  }
}

export { intBetween, pick, range };
