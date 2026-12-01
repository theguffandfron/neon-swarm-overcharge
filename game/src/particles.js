// Particles and screen shake: the game's feedback layer. Kills throw coloured shards, a chain kill
// throws a lot more of them plus a shockwave ring, and the screen kicks so a big chain feels like
// one. Nothing here affects the simulation; it is purely what the player sees.
import { FIELD, PALETTE } from './config.js';
import { range } from './rng.js';

const MAX_PARTICLES = 520;

/** One particle pool, reused every run so a long game does not allocate. */
export function createParticles() {
  return {
    items: [],
    rings: [],
    shake: 0,
    shakeX: 0,
    shakeY: 0,
  };
}

/** Empty the pool for a new run. */
export function resetParticles(particles) {
  particles.items.length = 0;
  particles.rings.length = 0;
  particles.shake = 0;
  particles.shakeX = 0;
  particles.shakeY = 0;
}

/** A burst of `count` shards in `color` at (x, y), thrown out along `aim` when given. */
export function burst(particles, rng, x, y, color, count, { speed = 220, spread = Math.PI * 2, aim = 0, life = 0.6 } = {}) {
  for (let i = 0; i < count; i++) {
    if (particles.items.length >= MAX_PARTICLES) break;
    const angle = aim + range(rng, -spread / 2, spread / 2);
    const v = range(rng, speed * 0.25, speed);
    particles.items.push({
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: range(rng, life * 0.55, life),
      max: life,
      size: range(rng, 1.2, 3.4),
      color,
    });
  }
}

/** An expanding ring, the shockwave a chain kill leaves behind. */
export function shockwave(particles, x, y, color, radius = 90) {
  particles.rings.push({ x, y, r: 8, max: radius, life: 0.45, maxLife: 0.45, color });
}

/** Kick the camera. `amount` is in logical pixels; it decays in about a fifth of a second. */
export function shake(particles, amount) {
  particles.shake = Math.min(22, particles.shake + amount);
}

/** Advance every particle and ring, decay the shake, and settle the camera offset. */
export function updateParticles(particles, dt) {
  const items = particles.items;
  let w = 0;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    items[w++] = p;
  }
  items.length = w;

  const rings = particles.rings;
  let rw = 0;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    r.life -= dt;
    if (r.life <= 0) continue;
    r.r += (r.max - r.r) * Math.min(1, dt * 9);
    rings[rw++] = r;
  }
  rings.length = rw;

  particles.shake = Math.max(0, particles.shake - dt * 62);
  if (particles.shake > 0.1) {
    particles.shakeX = (Math.random() * 2 - 1) * particles.shake;
    particles.shakeY = (Math.random() * 2 - 1) * particles.shake;
  } else {
    particles.shakeX = 0;
    particles.shakeY = 0;
  }
}

/** Shards as short additive streaks, rings as thin circles. */
export function drawParticles(ctx, particles) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of particles.rings) {
    const k = Math.max(0, r.life / r.maxLife);
    ctx.globalAlpha = k * 0.7;
    ctx.strokeStyle = r.color;
    ctx.shadowColor = r.color;
    ctx.shadowBlur = 18;
    ctx.lineWidth = 2 + 3 * k;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  for (const p of particles.items) {
    const k = Math.max(0, p.life / p.max);
    ctx.globalAlpha = k;
    ctx.strokeStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.lineWidth = p.size;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
    ctx.stroke();
  }
  ctx.restore();
}

/** A full-screen violet wash when a bolt lands, drawn above the arena but below the HUD. */
export function drawChainFlash(ctx, chain) {
  if (chain.flash <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = chain.flash * 0.16;
  ctx.fillStyle = PALETTE.chain;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();
}
