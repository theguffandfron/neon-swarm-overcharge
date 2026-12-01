// The player's ship: position, movement, aim, the fire cooldown, lives and the invulnerability
// window after a hit, plus its neon vector drawing. It owns no scoring and no spawns: world.js
// asks it to move and to fire, and hurtPlayer is the only way a life is spent.
import { FIELD, PLAYER, PALETTE } from './config.js';

/** A ship at the arena's centre, three lives, facing up. */
export function createPlayer() {
  return {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    aim: -Math.PI / 2,
    cooldown: 0,
    invuln: 0,
    lives: PLAYER.lives,
    thrust: 0,
  };
}

/** Back to a fresh run, keeping nothing but the object identity. */
export function resetPlayer(player) {
  player.x = FIELD.width / 2;
  player.y = FIELD.height / 2;
  player.vx = 0;
  player.vy = 0;
  player.aim = -Math.PI / 2;
  player.cooldown = 0;
  player.invuln = 1.2;
  player.lives = PLAYER.lives;
  player.thrust = 0;
}

/** Move with WASD or the arrows at PLAYER.speed, never out of the arena, and turn to `aim`. */
export function updatePlayer(player, dt, move, aim) {
  const length = Math.hypot(move.x, move.y) || 1;
  const nx = move.x / length;
  const ny = move.y / length;
  const moving = move.x !== 0 || move.y !== 0;
  const target = moving ? PLAYER.speed : 0;
  // A short ease keeps the ship from snapping between still and full speed.
  player.vx += (nx * target - player.vx) * Math.min(1, dt * 18);
  player.vy += (ny * target - player.vy) * Math.min(1, dt * 18);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const pad = PLAYER.radius + 6;
  player.x = Math.max(pad, Math.min(FIELD.width - pad, player.x));
  player.y = Math.max(pad, Math.min(FIELD.height - pad, player.y));
  player.aim = aim;
  player.thrust = moving ? Math.min(1, player.thrust + dt * 6) : Math.max(0, player.thrust - dt * 4);
  player.cooldown = Math.max(0, player.cooldown - dt);
  player.invuln = Math.max(0, player.invuln - dt);
}

/** True when the gun is off cooldown and the ship may shoot. */
export function playerCanFire(player) {
  return player.cooldown <= 0;
}

/** Start the fire cooldown; the shot itself is world.js's business. */
export function playerFired(player) {
  player.cooldown = PLAYER.fireInterval;
}

/**
 * Spend one life. Returns false while the ship is still invulnerable, so a swarm that lands on
 * the ship cannot drain three lives in a frame.
 */
export function hurtPlayer(player) {
  if (player.invuln > 0 || player.lives <= 0) return false;
  player.lives -= 1;
  player.invuln = PLAYER.invulnerable;
  return true;
}

/** The ship: a bright delta with a glowing core and a thruster flame, blinking while invulnerable. */
export function drawPlayer(ctx, player, time) {
  if (player.lives <= 0) return;
  // While invulnerable the ship strobes; the pulse is the "you were just hit" tell.
  const blinking = player.invuln > 0 && Math.floor(time * 18) % 2 === 0;
  const alpha = blinking ? 0.28 : 1;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.aim);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;

  // Thruster: a cone behind the ship whose length follows how hard it is moving.
  if (player.thrust > 0.02) {
    const flame = 10 + player.thrust * 16 + Math.sin(time * 40) * 3;
    const grad = ctx.createLinearGradient(-10, 0, -10 - flame, 0);
    grad.addColorStop(0, 'rgba(120,250,255,0.85)');
    grad.addColorStop(1, 'rgba(40,120,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-9, -5);
    ctx.lineTo(-10 - flame, 0);
    ctx.lineTo(-9, 5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.shadowColor = PALETTE.player;
  ctx.shadowBlur = 22;
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = PALETTE.player;
  ctx.fillStyle = 'rgba(20,180,230,0.18)';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // The core: a small white-hot pip on the ship's axis, the aim reference.
  ctx.shadowBlur = 16;
  ctx.fillStyle = PALETTE.playerCore;
  ctx.beginPath();
  ctx.arc(2, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Aim reticle blades at the nose, so the firing line reads at a glance.
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = PALETTE.playerCore;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(26, 0);
  ctx.stroke();
  ctx.restore();
}
