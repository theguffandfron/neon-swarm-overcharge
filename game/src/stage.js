// window.__NEONSWARM__: the deterministic snapshot and staging API the screenshots are taken
// through. The game is deterministic (one seeded RNG, fixed 1/60 s steps), so an orchestrator can
// put it in an exact state, read the state back, and photograph the same frame twice.
//
//   __NEONSWARM__.snapshot()             score / lives / wave / charge / enemies / bestChain ...
//   __NEONSWARM__.setSeed(7)             reseed the run
//   __NEONSWARM__.start() / restart()    begin a fresh run at wave 1
//   __NEONSWARM__.setWave(9)             jump to a wave and spawn its whole swarm at once
//   __NEONSWARM__.setScore(48250)        set the score
//   __NEONSWARM__.setLives(2)            set the ship's lives (0 forces the game over screen)
//   __NEONSWARM__.setCharge(1)           0..1 of the meter; 1 arms the Overcharge Chain
//   __NEONSWARM__.spawnMix([...])        place exact enemies: {kind,x,y} or {kind,count} rings
//   __NEONSWARM__.addMix([...])          add enemies to the arena without clearing it
//   __NEONSWARM__.spawnRing('dasher', 4) a ring of n enemies of one kind inside the arena edge
//   __NEONSWARM__.clearEnemies()         empty the arena
//   __NEONSWARM__.fireChain()            fire the bolt now through the real damage path
//   __NEONSWARM__.advance(seconds)       step the simulation forward, painting nothing
//   __NEONSWARM__.forceGameOver()        jump to the game over screen
//   __NEONSWARM__.freeze(true|false)     stop / start the simulation, keep painting
//   __NEONSWARM__.stage('title')         a named, repeatable scene: title, play, chain, over
//   __NEONSWARM__.scenes()               the scene names this build knows
//   __NEONSWARM__.aimAt(x, y)            point the ship at a spot
//   __NEONSWARM__.placePlayer(x, y)      move the ship
import { CHARGE, ENEMY, FIELD, STEP } from './config.js';
import { beginWave, placeEnemies, waveSpeedScale } from './world.js';
import { spawnBullet } from './bullets.js';
import { chainMultiplier, recordBolt, selectChainTargets } from './chain.js';

/** The kinds the spawn helpers accept. */
const VALID_KINDS = ['chaser', 'dasher', 'splitter', 'mini'];

/**
 * Start a run at `wave` with the arena empty: the first half of every staged scene. It sets the
 * screen and the wave without going through resetWorld, so a scene can then choose its own numbers.
 */
function stageRun(game, wave) {
  const { world } = game;
  game.world.state.screen = 'play';
  game.paused = false;
  game.frozen = true;
  world.enemies.length = 0;
  world.bullets.length = 0;
  world.ghosts.length = 0;
  world.chain.bolts.length = 0;
  world.chain.charge = 0;
  world.chain.full = false;
  world.chain.label = 0;
  world.particles.items.length = 0;
  world.particles.rings.length = 0;
  world.state.score = 0;
  world.state.banner = 0;
  world.state.kills = 0;
  world.state.chainKills = 0;
  world.state.bestChain = 0;
  world.state.time = 6;
  world.state.spawnQueue.length = 0;
  world.player.x = FIELD.width / 2;
  world.player.y = FIELD.height - 150;
  world.player.lives = 3;
  world.player.invuln = 0;
  beginWave(world, wave);
  world.state.spawnQueue.length = 0;
  world.state.banner = 0;
  world.state.waveReached = wave;
}

/** Place a list of enemies: {kind,x,y} entries, or {kind,count} rings evenly around the arena. */
function placeMix(world, specs) {
  const flat = [];
  for (const spec of specs) {
    if (spec.count !== undefined) {
      for (let i = 0; i < spec.count; i++) {
        const a = (i / spec.count) * Math.PI * 2 - Math.PI / 2;
        flat.push({
          kind: spec.kind,
          x: FIELD.width / 2 + Math.cos(a) * (FIELD.width * 0.37),
          y: FIELD.height / 2 + Math.sin(a) * (FIELD.height * 0.38),
        });
      }
    } else {
      flat.push(spec);
    }
  }
  const scale = waveSpeedScale(world.state.wave);
  placeEnemies(world, flat.map((s) => ({ ...s, speedScale: scale })));
  world.state.enemiesLeft = world.enemies.length;
}

/** Add enemies to the arena without clearing it: the {kind,count} ring form, or bare specs. */
function addMix(world, specs) {
  const flat = [];
  for (const spec of specs) {
    if (spec.count !== undefined) {
      for (let i = 0; i < spec.count; i++) {
        const a = (i / spec.count) * Math.PI * 2 - Math.PI / 2;
        flat.push({
          kind: spec.kind,
          x: FIELD.width / 2 + Math.cos(a) * (FIELD.width * 0.37),
          y: FIELD.height / 2 + Math.sin(a) * (FIELD.height * 0.38),
        });
      }
    } else {
      flat.push(spec);
    }
  }
  const scale = waveSpeedScale(world.state.wave);
  placeEnemies(world, flat.map((s) => ({ ...s, speedScale: scale })), { append: true });
  world.state.enemiesLeft = world.enemies.length;
}

/**
 * Fire a chain bolt through the same modules the live game uses: recordBolt draws and prices the
 * bolt, chainMultiplier sets each kill's score. The world is frozen, so this is the only way a
 * staged frame gets a real bolt instead of a painted one.
 */
function fireStagedChain(game, aim) {
  const { world } = game;
  const victims = selectChainTargets(world.enemies, world.player, aim, world.rng);
  if (victims.length === 0) return 0;
  world.chain.full = false;
  world.chain.charge = 0;
  recordBolt(world.chain, world.player, victims, world.rng);
  for (let i = 0; i < victims.length; i++) {
    const victim = victims[i];
    world.state.score += Math.round(ENEMY[victim.kind].score * chainMultiplier(i));
    world.state.kills += 1;
    world.state.chainKills += 1;
    // A staged bolt leaves the same dying silhouettes a live one does, so the strike points are
    // visible where the bolt actually lands and not wherever the enemies used to be.
    world.ghosts.push({ kind: victim.kind, x: victim.x, y: victim.y, life: 0.34, max: 0.34 });
    victim.dead = true;
  }
  let w = 0;
  for (let i = 0; i < world.enemies.length; i++) if (!world.enemies[i].dead) world.enemies[w++] = world.enemies[i];
  world.enemies.length = w;
  world.state.enemiesLeft = world.enemies.length;
  world.state.bestChain = Math.max(world.state.bestChain, world.chain.labelMultiplier);
  // Leave the bolt freshly struck, so the flash and the CHAIN xN readout are both on screen.
  world.chain.flash = 0.8;
  return victims.length;
}

/**
 * A hand-placed scene per screenshot. Deterministic: the same call gives the same frame, so a
 * retake is a retake and not a new game.
 */
const SCENES = {
  /** The title screen, untouched. */
  title(game) {
    game.world.state.screen = 'title';
    game.frozen = true;
    game.world.state.banner = 0;
  },
  /** Wave 6, mid-fight: a crowded arena, three lives, a meter a third full. Every enemy is placed
   *  clear of the HUD bands (the top 190 px and the bottom 120 px) so nothing sits on the score,
   *  the charge bar or the lives row. */
  play(game) {
    stageRun(game, 6);
    const { world } = game;
    placeMix(world, [
      { kind: 'chaser', x: 250, y: 235 }, { kind: 'chaser', x: 415, y: 620 },
      { kind: 'chaser', x: 1000, y: 245 }, { kind: 'chaser', x: 1145, y: 430 },
      { kind: 'chaser', x: 610, y: 240 }, { kind: 'chaser', x: 745, y: 520 },
      { kind: 'dasher', x: 890, y: 580 }, { kind: 'dasher', x: 470, y: 300 },
      { kind: 'splitter', x: 1030, y: 300 }, { kind: 'splitter', x: 260, y: 430 },
    ]);
    world.state.score = 18640;
    world.chain.charge = 44;
    world.chain.full = false;
    world.state.enemiesLeft = world.enemies.length;
    // Bullets in flight, so a still frame reads as a shooter mid-fight rather than a diorama. Each
    // one is given a tail behind its head, because a staged frame never runs updateBullets.
    const shots = [
      [560, 520, -1.45, 42], [600, 505, -1.15, 30], [680, 515, -0.85, 54],
    ];
    for (const [x, y, aim, back] of shots) {
      spawnBullet(world.bullets, x, y, aim);
      const b = world.bullets[world.bullets.length - 1];
      b.px = b.x - Math.cos(aim) * back;
      b.py = b.y - Math.sin(aim) * back;
    }
    return game;
  },
  /** The Overcharge Chain landing: meter full, five linked, the bolt drawn on screen. */
  chain(game) {
    stageRun(game, 8);
    const { world } = game;
    placeMix(world, [
      { kind: 'chaser', x: 800, y: 250 }, { kind: 'chaser', x: 915, y: 330 },
      { kind: 'chaser', x: 720, y: 400 }, { kind: 'dasher', x: 995, y: 235 },
      { kind: 'chaser', x: 865, y: 470 }, { kind: 'splitter', x: 1090, y: 395 },
      { kind: 'dasher', x: 330, y: 210 }, { kind: 'chaser', x: 240, y: 560 },
      { kind: 'splitter', x: 1120, y: 615 }, { kind: 'chaser', x: 470, y: 620 },
      { kind: 'splitter', x: 640, y: 180 },
    ]);
    world.state.score = 42180;
    world.player.x = 560;
    world.player.y = 400;
    world.player.lives = 2;
    world.chain.charge = CHARGE.max;
    world.chain.full = true;
    world.player.aim = Math.atan2(300 - world.player.y, 830 - world.player.x);
    fireStagedChain(game, world.player.aim);
    // A bolt's own kills refund a little charge, so the meter does not sit at a dead 0% right
    // after a five-link hit: the same 0.45 of a kill's charge the live path pays.
    world.chain.charge = CHARGE.perKill * 0.45 * world.chain.chainCount;
    world.chain.full = world.chain.charge >= CHARGE.max;
    world.chain.bolts.forEach((bolt) => {
      bolt.life = bolt.max * 0.9;
    });
    return game;
  },
  /** The game over panel, with a finished run's numbers on it. */
  over(game) {
    stageRun(game, 11);
    const { world } = game;
    world.state.score = 157420;
    world.state.waveReached = 11;
    world.state.bestChain = 12;
    world.state.kills = 168;
    world.state.chainKills = 54;
    world.player.lives = 0;
    world.enemies.length = 0;
    world.state.enemiesLeft = 0;
    game.world.state.screen = 'over';
    game.frozen = true;
    if (world.state.score > game.best) game.best = world.state.score;
  },
};

/** A wave's swarm, spawned all at once, for a screenshot of a full arena. */
function fillWave(world, wave) {
  world.enemies.length = 0;
  beginWave(world, Math.max(1, Math.round(wave)));
  const kinds = world.state.spawnQueue.slice();
  world.state.spawnQueue.length = 0;
  const scale = waveSpeedScale(world.state.wave);
  const specs = kinds.map((kind) => {
    const a = world.rng() * Math.PI * 2;
    const r = 0.18 + world.rng() * 0.32;
    return {
      kind,
      x: FIELD.width / 2 + Math.cos(a) * FIELD.width * r,
      y: FIELD.height / 2 + Math.sin(a) * FIELD.height * r,
      speedScale: scale,
    };
  });
  placeEnemies(world, specs, { append: true });
  world.state.banner = 0;
  world.state.waveReached = Math.max(world.state.waveReached, world.state.wave);
  world.state.enemiesLeft = world.enemies.length;
}

/** Install window.__NEONSWARM__ on the page. */
export function installDebugApi(game, hooks) {
  const { world } = game;
  const api = {
    version: 1,
    /** Everything about the current state, as one JSON-able object. */
    snapshot() {
      return hooks.snapshot(world);
    },
    /** The seed this run is on. */
    get seed() {
      return world.seed;
    },
    setSeed(seed) {
      world.seed = seed >>> 0;
      return api.snapshot();
    },
    start() {
      hooks.startGame();
      return api.snapshot();
    },
    restart() {
      hooks.startGame();
      return api.snapshot();
    },
    setScore(score) {
      world.state.score = Math.max(0, Math.round(score));
      return api.snapshot();
    },
    setLives(lives) {
      world.player.lives = Math.max(0, Math.min(3, Math.round(lives)));
      if (world.player.lives === 0) {
        game.world.state.screen = 'over';
        game.frozen = true;
      }
      return api.snapshot();
    },
    setWave(wave) {
      fillWave(world, wave);
      return api.snapshot();
    },
    /** 0..1 of the meter; 1 arms the Overcharge Chain. */
    setCharge(ratio) {
      const clamped = Math.max(0, Math.min(1, ratio));
      world.chain.charge = clamped * CHARGE.max;
      world.chain.full = clamped >= 1;
      return api.snapshot();
    },
    /** Place exact enemies, replacing the arena: {kind,x,y} entries or {kind,count} rings. */
    spawnMix(specs) {
      placeMix(world, specs);
      return api.snapshot();
    },
    /** Add enemies to the arena without clearing it, same spec shapes as spawnMix. */
    addMix(specs) {
      addMix(world, specs);
      return api.snapshot();
    },
    /** A ring of `count` enemies of `kind` inside the arena edge. */
    spawnRing(kind, count) {
      if (!VALID_KINDS.includes(kind)) throw new Error(`unknown kind ${kind}`);
      placeMix(world, [{ kind, count: Math.max(1, count) }]);
      return api.snapshot();
    },
    clearEnemies() {
      world.enemies.length = 0;
      world.state.enemiesLeft = 0;
      return api.snapshot();
    },
    /** Fire the chain bolt at whatever is nearest the ship's aim; returns the links it made. */
    fireChain() {
      const linked = fireStagedChain(game, world.player.aim);
      return { linked, ...api.snapshot() };
    },
    advance(seconds) {
      const steps = Math.max(0, Math.round(seconds / STEP));
      for (let i = 0; i < steps; i++) {
        game.input.sample();
        const aim = game.input.aimFor(world.player, world.enemies);
        hooks.stepWorld(world, STEP, game.input.state.move, aim);
        if (game.world.state.screen !== 'play') break;
      }
      return api.snapshot();
    },
    forceGameOver() {
      world.player.lives = 0;
      game.world.state.screen = 'over';
      game.frozen = true;
      if (world.state.score > game.best) game.best = world.state.score;
      return api.snapshot();
    },
    freeze(value = true) {
      game.frozen = Boolean(value);
      return api.snapshot();
    },
    pause(value = true) {
      game.paused = Boolean(value);
      return api.snapshot();
    },
    /** A named, repeatable scene from SCENES. */
    stage(name) {
      const scene = SCENES[name];
      if (!scene) throw new Error(`unknown scene ${name}; try ${Object.keys(SCENES).join(', ')}`);
      scene(game);
      return api.snapshot();
    },
    /** The scene names this build knows. */
    scenes() {
      return Object.keys(SCENES);
    },
    aimAt(x, y) {
      world.player.aim = Math.atan2(y - world.player.y, x - world.player.x);
      return api.snapshot();
    },
    placePlayer(x, y) {
      world.player.x = x;
      world.player.y = y;
      return api.snapshot();
    },
  };
  window.__NEONSWARM__ = api;
  return api;
}

export { SCENES };
