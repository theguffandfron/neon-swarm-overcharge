// THE OVERCHARGE CHAIN — the one mechanic the whole game is built around.
//
// Every kill pours charge into the meter. At full charge the next shot is not a bullet: it is a
// chain-lightning bolt that leaps from the ship through up to five nearby enemies, and each kill
// in that chain is paid at the next rung of the multiplier ladder (x2, x3, x5, x8, x12). One
// bolt that clears a crowd is worth more than twenty careful single kills, so the game pays for
// the risk of diving into the swarm with a full meter.
//
// This file owns the meter, the target selection, the bolt's geometry and its drawing. It does
// not touch score or health: world.js applies the damage and the multiplier.
import { CHARGE, PALETTE, PLAYER } from './config.js';
import { range } from './rng.js';

/** A run's charge state: the meter, the last bolt's arcs and nodes, and the best multiplier reached. */
export function createChain() {
  return {
    charge: 0,
    full: false,
    bestChain: 0,
    chainCount: 0,
    bolts: [],
    flash: 0,
    label: 0,
    labelMultiplier: 0,
  };
}

/** Empty the meter for a new run. */
export function resetChain(chain) {
  chain.charge = 0;
  chain.full = false;
  chain.bestChain = 0;
  chain.chainCount = 0;
  chain.bolts.length = 0;
  chain.flash = 0;
  chain.label = 0;
  chain.labelMultiplier = 0;
}

/** Add charge for a kill; returns true on the frame the meter fills, so the HUD can punch. */
export function addCharge(chain, amount) {
  if (chain.full) return false;
  chain.charge = Math.min(CHARGE.max, chain.charge + amount);
  if (chain.charge >= CHARGE.max) {
    chain.full = true;
    return true;
  }
  return false;
}

/** 0..1, for the meter bar. */
export function chargeRatio(chain) {
  return Math.max(0, Math.min(1, chain.charge / CHARGE.max));
}

/** Spend a full meter. Returns false (and spends nothing) while the meter is not full. */
export function spendOvercharge(chain) {
  if (!chain.full) return false;
  chain.full = false;
  chain.charge = 0;
  return true;
}

/** The multiplier a chained kill at `index` (0-based) is paid: x2, x3, x5, x8, x12. */
export function chainMultiplier(index) {
  const ladder = CHARGE.multipliers;
  return ladder[Math.min(index, ladder.length - 1)];
}

/**
 * Pick the bolt's victims: the enemy nearest the aim ray first, then the nearest not-yet-hit
 * enemy to the last one, up to CHARGE.targets. Chaining by proximity (not by aim) is what makes
 * the bolt sweep a crowd instead of drilling one line.
 */
export function selectChainTargets(enemies, from, aim, rng) {
  const live = enemies.filter((e) => !e.dead);
  if (live.length === 0) return [];
  const ax = Math.cos(aim);
  const ay = Math.sin(aim);

  let first = null;
  let bestScore = Infinity;
  for (const e of live) {
    const dx = e.x - from.x;
    const dy = e.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist > CHARGE.radius) continue;
    // Distance, plus a penalty for being off the firing line: the bolt prefers what you aimed at.
    const forward = dx * ax + dy * ay;
    const sideways = Math.abs(-dx * ay + dy * ax);
    const score = dist * 0.55 + sideways * 1.6 - Math.max(0, forward) * 0.35;
    if (score < bestScore) {
      bestScore = score;
      first = e;
    }
  }
  if (first === null) return [];

  const hit = [first];
  const taken = new Set([first]);
  while (hit.length < CHARGE.targets) {
    const last = hit[hit.length - 1];
    let next = null;
    let nearest = 330;
    for (const e of live) {
      if (taken.has(e)) continue;
      const d = Math.hypot(e.x - last.x, e.y - last.y);
      if (d < nearest) {
        nearest = d;
        next = e;
      }
    }
    if (next === null) break;
    hit.push(next);
    taken.add(next);
  }
  return hit;
}

/** A jagged bolt between two points: the vertices are the jitter, the drawing is a polyline. */
function boltPath(rng, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const steps = Math.max(3, Math.min(12, Math.round(length / 26)));
  const points = [{ x: ax, y: ay }];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const jitter = range(rng, -1, 1) * Math.min(26, length * 0.16);
    points.push({ x: ax + dx * t + nx * jitter, y: ay + dy * t + ny * jitter });
  }
  points.push({ x: bx, y: by });
  return points;
}

/**
 * Record the bolt that a chain shot just made: its geometry, the multiplier it reached, where each
 * link landed, and the screen flash. `victims` is the order the bolt struck them, so the drawn
 * bolt passes through every enemy it killed and the kill points stay visible as nodes.
 */
export function recordBolt(chain, from, victims, rng) {
  // The bolt leaves the hull's nose, on the firing line, not the ship's centre: a bolt that starts
  // inside the ship reads as a separate object floating next to it.
  const aim = from.aim ?? 0;
  let px = from.x + Math.cos(aim) * (PLAYER.radius + 6);
  let py = from.y + Math.sin(aim) * (PLAYER.radius + 6);
  const segments = [];
  const nodes = [];
  for (const v of victims) {
    segments.push(boltPath(rng, px, py, v.x, v.y));
    nodes.push({ x: v.x, y: v.y, color: '#c06bff' });
    px = v.x;
    py = v.y;
  }
  chain.bolts.push({ segments, nodes, life: 0.5, max: 0.5 });
  chain.flash = 1;
  chain.chainCount = victims.length;
  const reached = chainMultiplier(victims.length - 1);
  chain.label = 1.1;
  chain.labelMultiplier = reached;
  if (reached > chain.bestChain) chain.bestChain = reached;
  return reached;
}

/** Fade the bolts and the flash; the meter's own fill is the world's business. */
export function updateChain(chain, dt) {
  chain.flash = Math.max(0, chain.flash - dt * 3.2);
  chain.label = Math.max(0, chain.label - dt);
  for (const bolt of chain.bolts) bolt.life -= dt;
  while (chain.bolts.length > 0 && chain.bolts[0].life <= 0) chain.bolts.shift();
}

/** The bolt itself: a wide purple haze under a hot white core, plus a spark at each struck enemy. */
export function drawChain(ctx, chain) {
  if (chain.bolts.length === 0 && chain.flash <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const bolt of chain.bolts) {
    const k = Math.max(0, bolt.life / bolt.max);
    ctx.globalAlpha = k * 0.85;
    ctx.lineJoin = 'round';
    for (const segment of bolt.segments) {
      // Haze pass.
      ctx.strokeStyle = PALETTE.chain;
      ctx.shadowColor = PALETTE.chain;
      ctx.shadowBlur = 26;
      ctx.lineWidth = 7 * k + 1.5;
      ctx.beginPath();
      ctx.moveTo(segment[0].x, segment[0].y);
      for (let i = 1; i < segment.length; i++) ctx.lineTo(segment[i].x, segment[i].y);
      ctx.stroke();
      // Core pass.
      ctx.strokeStyle = PALETTE.chainHot;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2 * k + 0.6;
      ctx.beginPath();
      ctx.moveTo(segment[0].x, segment[0].y);
      for (let i = 1; i < segment.length; i++) ctx.lineTo(segment[i].x, segment[i].y);
      ctx.stroke();
    }
    // The struck ends: a burst of light at each victim, ringed so the chain's links are countable.
    for (const node of bolt.nodes) {
      ctx.globalAlpha = k;
      ctx.fillStyle = PALETTE.chainHot;
      ctx.shadowColor = PALETTE.chain;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 4 * k + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = k * 0.85;
      ctx.strokeStyle = PALETTE.chainHot;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(node.x, node.y, (1 - k) * 26 + 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
