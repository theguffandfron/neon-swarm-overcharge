// Boot and the one loop. It wires the world, the renderer, the HUD and the screens together, reads
// input once a frame, advances the simulation in fixed 1/60 s steps (several in a slow frame, none
// in a fast one) and paints. It also installs window.__NEONSWARM__, the deterministic snapshot and
// staging API the screenshots are taken through (see stage.js).
//
// The loop only advances the simulation while the game is playing and not frozen; the title and
// the game-over screens still animate, so nothing on screen is ever a dead frame.
import { BEST_KEY, STEP } from './config.js';
import {
  createWorld, drawWorld, resetWorld, snapshot, stepWorld,
  EVENT_CHAIN, EVENT_CHARGE_FULL, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_SHOT, EVENT_WAVE,
} from './world.js';
import { createInput } from './input.js';
import { drawHud } from './hud.js';
import { beginFrame, drawBackdrop, drawScanlines, fitCanvas } from './render.js';
import { drawFooter, drawGameOver, drawPause, drawTitle } from './screens.js';
import { createAudio } from './audio.js';
import { installDebugApi } from './stage.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();
const ctx = canvas.getContext('2d', { alpha: false });

const game = {
  world,
  input,
  audio,
  ctx,
  canvas,
  paused: false,
  best: readBest(),
  accumulator: 0,
  last: performance.now(),
  /** Set by the stage API: while true the loop paints but does not advance the simulation. */
  frozen: false,
};

/** The current screen is the world's, so a staged scene and the live loop never disagree. */
const screenOf = () => world.state.screen;
const setScreen = (name) => {
  world.state.screen = name;
};

function announce(message) {
  if (status) status.textContent = message;
}

function startGame() {
  resetWorld(world);
  setScreen('play');
  game.paused = false;
  game.frozen = false;
  game.accumulator = 0;
  audio.unlock();
  audio.wave();
  announce(`Playing. ${world.player.lives} lives. Kills fill the Overcharge Chain.`);
}

function endGame() {
  setScreen('over');
  if (world.state.score > game.best) {
    game.best = world.state.score;
    saveBest(game.best);
  }
  audio.over();
  announce(`Game over. Final score ${world.state.score}. Wave ${world.state.waveReached}. Best chain x${world.state.bestChain}.`);
}

/** Turn a step's event bits into sound and screen changes. */
function react(events) {
  if (events & EVENT_SHOT && !(events & EVENT_CHAIN)) audio.shot();
  if (events & EVENT_KILL && !(events & EVENT_CHAIN)) audio.kill();
  if (events & EVENT_CHARGE_FULL) audio.chargeFull();
  if (events & EVENT_CHAIN) audio.chain(world.chain.chainCount);
  if (events & EVENT_HIT) audio.hit();
  if (events & EVENT_WAVE) audio.wave();
  if (events & EVENT_OVER) endGame();
}

/** One simulation step with the input as it stands. */
function step() {
  input.sample();
  const aim = input.aimFor(world.player, world.enemies);
  react(stepWorld(world, STEP, input.state.move, aim));
}

/** Queued key and mouse actions, resolved once a frame. */
function handleActions() {
  const screen = screenOf();
  for (const action of input.takeActions()) {
    if (action === 'mute') {
      announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
    } else if (action === 'restart') {
      if (screen !== 'title') startGame();
    } else if (action === 'pause') {
      if (screen === 'play') {
        game.paused = !game.paused;
        announce(game.paused ? 'Paused.' : 'Playing.');
      }
    } else if (action === 'confirm') {
      audio.unlock();
      if (screen === 'title' || screen === 'over') startGame();
      else if (game.paused) game.paused = false;
    }
  }
}

/** Paint one frame of whatever screen is current. */
function paint(now) {
  const view = fitCanvas(canvas);
  beginFrame(ctx, canvas, view);
  const time = now / 1000;
  drawBackdrop(ctx, time);

  if (screenOf() === 'title') {
    drawTitle(ctx, time, game.best);
    return;
  }
  drawWorld(ctx, world);
  drawScanlines(ctx);
  drawHud(ctx, world.state);
  drawFooter(ctx, { seed: world.seed });
  if (game.paused) drawPause(ctx);
  if (screenOf() === 'over') drawGameOver(ctx, world.state);
}

function frame(now) {
  requestAnimationFrame(frame);
  game.accumulator += Math.min((now - game.last) / 1000, MAX_FRAME);
  game.last = now;
  handleActions();
  if (screenOf() === 'play' && !game.paused && !game.frozen) {
    let guard = 0;
    while (game.accumulator >= STEP && guard < 8) {
      step();
      game.accumulator -= STEP;
      guard += 1;
      if (screenOf() !== 'play') break;
    }
  } else {
    game.accumulator = 0;
  }
  paint(now);
}

// Leaving the tab pauses a running game rather than letting the swarm close in unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screenOf() === 'play' && !game.paused) {
    game.paused = true;
    announce('Paused.');
  }
});

installDebugApi(game, { snapshot, startGame, stepWorld });
announce('NEON SWARM: Overcharge. Click to start.');
requestAnimationFrame(frame);
