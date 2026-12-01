// Bullets: the ship's ordinary shots, their travel, their hit test and their neon trail. A bullet
// is a short bright slug with a fading tail; it is also the thing that carries a chain shot's
// damage when the meter is empty.
import { FIELD, PALETTE, PLAYER } from './config.js';

/** A bullet leaving the ship's nose along `aim`. */
export function spawnBullet(bullets, x, y, aim) {
  const speed = PLAYER.bulletSpeed;
  bullets.push({
    x: x + Math.cos(aim) * 18,
    y: y + Math.sin(aim) * 18,
    px: x,
    py: y,
    vx: Math.cos(aim) * speed,
    vy: Math.sin(aim) * speed,
    radius: PLAYER.bulletRadius,
    life: PLAYER.bulletLife,
    dead: false,
  });
}

/** Travel, expire, and drop anything that left the arena. */
export function updateBullets(bullets, dt) {
  for (const b of bullets) {
    if (b.dead) continue;
    b.px = b.x;
    b.py = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -30 || b.y < -30 || b.x > FIELD.width + 30 || b.y > FIELD.height + 30) b.dead = true;
  }
}

/** Compact the array in place once a frame, so it never grows without bound. */
export function pruneBullets(bullets) {
  let w = 0;
  for (let i = 0; i < bullets.length; i++) {
    if (!bullets[i].dead) bullets[w++] = bullets[i];
  }
  bullets.length = w;
}

/** The first live bullet overlapping an enemy, or null. */
export function bulletHits(bullets, enemy) {
  for (const b of bullets) {
    if (b.dead) continue;
    const dx = b.x - enemy.x;
    const dy = b.y - enemy.y;
    const r = b.radius + enemy.radius;
    if (dx * dx + dy * dy <= r * r) return b;
  }
  return null;
}

/** Draw each bullet as a streak from its last position to its current one. */
export function drawBullets(ctx, bullets) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = PALETTE.bullet;
  ctx.shadowColor = PALETTE.bullet;
  ctx.shadowBlur = 14;
  ctx.lineCap = 'round';
  for (const b of bullets) {
    if (b.dead) continue;
    ctx.globalAlpha = Math.min(1, b.life * 2.4);
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(b.px, b.py);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
