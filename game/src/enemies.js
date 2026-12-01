// The swarm: three enemy kinds with one behaviour each, their spawn ring, their steering and their
// neon drawing. chaser homes in a straight line, dasher telegraphs then lunges, splitter is slow and
// heavy and breaks into two fast spawn when it dies. Every kind has its own colour so the eye can
// sort the arena by threat at a glance.
import { ENEMY, FIELD, PALETTE } from './config.js';
import { range } from './rng.js';

const KINDS = ['chaser', 'dasher', 'splitter'];

/** One enemy of `kind` at (x, y). speedScale is the wave's difficulty multiplier. */
export function createEnemy(kind, x, y, speedScale, rng) {
  const spec = ENEMY[kind];
  return {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: spec.hp,
    maxHp: spec.hp,
    radius: spec.radius,
    speed: spec.speed * speedScale,
    phase: 'approach',
    timer: range(rng, 0.2, 1.2),
    dirX: 0,
    dirY: 0,
    spin: range(rng, 0, Math.PI * 2),
    wobble: range(rng, 0, Math.PI * 2),
    flash: 0,
    hitFlash: 0,
    dead: false,
  };
}

/** A point on a ring just outside the arena, so nothing pops into view mid-screen. */
export function ringPoint(rng) {
  const angle = range(rng, 0, Math.PI * 2);
  const rx = FIELD.width / 2 + Math.cos(angle) * (FIELD.width / 2 + 90);
  const ry = FIELD.height / 2 + Math.sin(angle) * (FIELD.height / 2 + 90);
  return { x: rx, y: ry };
}

/** The three kinds this wave may spawn: chasers first, dashers from wave 2, splitters from wave 3. */
export function kindsForWave(wave) {
  if (wave >= 3) return KINDS;
  if (wave === 2) return ['chaser', 'dasher'];
  return ['chaser'];
}

/**
 * Steer every enemy toward the ship. Dashers run approach -> windup -> dash -> recover, and the
 * windup is deliberately long enough to read: that pause is the reason a dash death is fair.
 */
export function updateEnemies(enemies, player, dt, time) {
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    e.flash = Math.max(0, e.flash - dt);
    e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.kind === 'dasher') {
      if (e.phase === 'approach') {
        e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 5);
        e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 5);
        e.timer -= dt;
        if (e.timer <= 0 && dist < 520) {
          e.phase = 'windup';
          e.timer = ENEMY.dasher.windup;
        }
      } else if (e.phase === 'windup') {
        e.vx *= 0.86;
        e.vy *= 0.86;
        e.flash = 0.5 + 0.5 * Math.sin(time * 26);
        e.timer -= dt;
        if (e.timer <= 0) {
          e.phase = 'dash';
          e.timer = ENEMY.dasher.dash;
          e.dirX = nx;
          e.dirY = ny;
        }
      } else if (e.phase === 'dash') {
        e.vx = e.dirX * ENEMY.dasher.dashSpeed;
        e.vy = e.dirY * ENEMY.dasher.dashSpeed;
        e.timer -= dt;
        if (e.timer <= 0) {
          e.phase = 'recover';
          e.timer = ENEMY.dasher.recover;
        }
      } else {
        e.vx *= 0.9;
        e.vy *= 0.9;
        e.timer -= dt;
        if (e.timer <= 0) {
          e.phase = 'approach';
          e.timer = 0.5;
        }
      }
    } else if (e.kind === 'splitter') {
      // Slow, heavy, and it drifts sideways so it does not line up into a single file.
      const sway = Math.sin(time * 1.7 + e.wobble) * 0.5;
      e.vx += ((nx + -ny * sway) * e.speed - e.vx) * Math.min(1, dt * 3);
      e.vy += ((ny + nx * sway) * e.speed - e.vy) * Math.min(1, dt * 3);
    } else {
      const wob = Math.sin(time * 2.4 + e.wobble) * 0.35;
      e.vx += ((nx + -ny * wob) * e.speed - e.vx) * Math.min(1, dt * 4);
      e.vy += ((ny + nx * wob) * e.speed - e.vy) * Math.min(1, dt * 4);
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.spin += dt * (e.kind === 'splitter' ? 0.8 : 2.2);
  }
}

/**
 * Keep the swarm from stacking into one dot: a cheap pairwise shove apart. With at most ~40
 * enemies this is 800 distance checks a frame, and it is what makes a crowd read as a crowd.
 */
export function separateEnemies(enemies) {
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.radius + b.radius + 3;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < min * min) {
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
}

/** Draw one enemy kind in its own colour, with a hit flash and a dash telegraph. */
function drawEnemy(ctx, e, time) {
  const spec = ENEMY[e.kind];
  const hot = e.hitFlash > 0;
  const color = hot ? '#ffffff' : spec.color;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = spec.glow;
  ctx.shadowBlur = hot ? 30 : 16;
  ctx.strokeStyle = color;
  ctx.fillStyle = hot ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;

  if (e.kind === 'chaser') {
    // A thorn: four-pointed star, spinning slowly.
    ctx.rotate(e.spin * 0.5);
    const r = e.radius;
    ctx.beginPath();
    ctx.moveTo(r * 1.35, 0);
    ctx.lineTo(0, r * 0.5);
    ctx.lineTo(-r * 1.35, 0);
    ctx.lineTo(0, -r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, r * 1.35);
    ctx.lineTo(r * 0.5, 0);
    ctx.lineTo(0, -r * 1.35);
    ctx.lineTo(-r * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (e.kind === 'dasher') {
    // An arrowhead that points where it is about to go; it flares white before the lunge.
    const angle = Math.atan2(e.vy, e.vx) || 0;
    ctx.rotate(angle);
    const r = e.radius * (e.phase === 'windup' ? 1.25 : 1);
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.lineTo(-r, -r);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (e.phase === 'windup') {
      // The telegraph: a dashed lane showing the lunge line, and a white core.
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 26);
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(220, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (e.kind === 'splitter') {
    // A heavy hexagon with two inner lobes: it visibly holds two spawn.
    const r = e.radius;
    ctx.rotate(e.spin * 0.3);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.34, 0, r * 0.3, 0, Math.PI * 2);
    ctx.arc(r * 0.34, 0, r * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // A spawn: a small diamond, fast and bright.
    ctx.rotate(e.spin);
    const r = e.radius;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.lineTo(0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Damage pips: a wounded enemy shows its remaining hit points as a thin arc above it.
  if (e.maxHp > 1 && e.hp < e.maxHp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = spec.glow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (e.hp / e.maxHp));
    ctx.stroke();
    ctx.restore();
  }
}

/** Draw the whole swarm. */
export function drawEnemies(ctx, enemies) {
  const time = performance.now() / 1000;
  for (const e of enemies) {
    if (!e.dead) drawEnemy(ctx, e, time);
  }
}

/**
 * The dying: an enemy killed by a chain bolt leaves a hot silhouette at the spot the bolt struck,
 * shrinking and fading over a third of a second. This is what makes a chain legible — the bolt
 * visibly passes through bodies that are still there, being consumed, instead of through empty
 * space where enemies used to be. It draws nothing for a plain bullet kill, which gets particles.
 */
export function drawGhosts(ctx, ghosts) {
  if (ghosts.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const g of ghosts) {
    const k = Math.max(0, g.life / g.max);
    const spec = ENEMY[g.kind];
    ctx.globalAlpha = k * 0.9;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = spec.glow;
    ctx.shadowBlur = 26;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(g.x, g.y, spec.radius * (1 + (1 - k) * 0.7), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = k * 0.55;
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(g.x, g.y, spec.radius * k * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export { KINDS, PALETTE };
