// The three screens that are not the arena: the title, the pause veil and the game over. Each is
// painted on the canvas by the same renderer, so a screenshot of the game never catches a DOM
// panel over a canvas: what you see is what the game draws.
import { CHARGE, ENEMY, FIELD, FONT, PALETTE, PLAYER, WAVE } from './config.js';

/** Small helper: letter-spaced monospace text, the game's whole typographic voice. */
function spaced(ctx, text, x, y, { size = 14, color = PALETTE.text, align = 'center', spacing = 4, weight = 600, glow = null } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT.mono}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 18;
  }
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i];
  }
  ctx.restore();
}

/** A dimmed arena under a vignette, so a menu screen still shows the game behind it. */
function dim(ctx, alpha = 0.72) {
  ctx.save();
  ctx.fillStyle = `rgba(2,3,8,${alpha})`;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();
}

/**
 * TITLE: the name, one line naming the Overcharge Chain, the controls, and "click to start".
 * The three enemy kinds are previewed with their names and point values, because "three kinds,
 * each worth more" is the game's promise and the title is where it is made.
 */
export function drawTitle(ctx, time, best) {
  dim(ctx, 0.78);
  const cx = FIELD.width / 2;

  // A slow ring of light behind the title.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.5 + 0.5 * Math.sin(time * 1.6);
  const ring = ctx.createRadialGradient(cx, 214, 20, cx, 214, 330);
  ring.addColorStop(0, `rgba(29,225,255,${0.1 + pulse * 0.06})`);
  ring.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ring;
  ctx.fillRect(0, 0, FIELD.width, 520);
  ctx.restore();

  spaced(ctx, 'NEON SWARM', cx, 186, { size: 92, weight: 700, spacing: 10, color: '#ffffff', glow: PALETTE.edge });
  spaced(ctx, ': OVERCHARGE', cx, 262, { size: 44, weight: 700, spacing: 8, color: PALETTE.chain, glow: PALETTE.chain });

  spaced(ctx, 'THE OVERCHARGE CHAIN', cx, 330, { size: 13, color: PALETTE.edge, spacing: 8 });
  spaced(ctx, 'KILLS FILL THE METER — A FULL METER TURNS YOUR NEXT SHOT INTO', cx, 360, { size: 15, spacing: 2, color: PALETTE.text });
  spaced(ctx, 'CHAIN LIGHTNING THAT LEAPS 5 ENEMIES AND PAYS x2 · x3 · x5 · x8 · x12', cx, 384, { size: 15, spacing: 2, color: PALETTE.chainHot, glow: PALETTE.chain });

  // The three kinds, in a row, each drawn from the same shapes the arena uses.
  const kinds = ['chaser', 'dasher', 'splitter'];
  const startX = cx - 260;
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i];
    const spec = ENEMY[kind];
    const x = startX + i * 260;
    ctx.save();
    ctx.translate(x, 470);
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = spec.color;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = spec.color;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    if (kind === 'chaser') {
      const r = 15;
      for (let k = 0; k < 2; k++) {
        const a = k * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.5);
        ctx.lineTo(Math.cos(a + Math.PI / 2) * r * 0.5, Math.sin(a + Math.PI / 2) * r * 1.35);
        ctx.lineTo(Math.cos(a + Math.PI) * r * 1.35, Math.sin(a + Math.PI) * r * 0.5);
        ctx.lineTo(Math.cos(a - Math.PI / 2) * r * 0.5, Math.sin(a - Math.PI / 2) * r * 1.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (kind === 'dasher') {
      const r = 13;
      ctx.beginPath();
      ctx.moveTo(r * 1.5, 0);
      ctx.lineTo(-r, -r);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(-r, r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const r = 18;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    spaced(ctx, spec.name, x, 508, { size: 13, color: spec.color, spacing: 4 });
    spaced(ctx, `${spec.score} PTS`, x, 528, { size: 11, color: PALETTE.dim, spacing: 2 });
  }

  spaced(ctx, 'WASD / ARROWS  MOVE      MOUSE  AIM      FIRE IS AUTOMATIC', cx, 588, { size: 13, spacing: 2, color: PALETTE.control });
  spaced(ctx, 'R  RESTART      M  MUTE      P  PAUSE      NO MOUSE? THE SHIP AIMS ITSELF', cx, 612, { size: 12, spacing: 2, color: PALETTE.control });

  const blink = 0.55 + 0.45 * Math.sin(time * 3.4);
  ctx.save();
  ctx.globalAlpha = blink;
  spaced(ctx, 'CLICK TO START', cx, 668, { size: 26, weight: 700, spacing: 8, color: PALETTE.edge, glow: PALETTE.edge });
  ctx.restore();
  if (best > 0) spaced(ctx, `BEST ${String(best).padStart(6, '0')}`, cx, 700 - 4, { size: 11, color: PALETTE.dim, spacing: 3 });
}

/** PAUSED: a veil with the words, so the game is visibly frozen and not broken. */
export function drawPause(ctx) {
  dim(ctx, 0.55);
  spaced(ctx, 'PAUSED', FIELD.width / 2, FIELD.height / 2 - 14, { size: 56, weight: 700, spacing: 12, color: '#ffffff', glow: PALETTE.edge });
  spaced(ctx, 'P OR ESCAPE TO RESUME', FIELD.width / 2, FIELD.height / 2 + 38, { size: 13, color: PALETTE.dim, spacing: 3 });
}

/**
 * GAME OVER: the final score big at the top of the panel, the wave reached and the best chain
 * beneath it, and the restart line. The score here is the same score the HUD showed, in the same
 * type, so the two screens read as one game.
 */
export function drawGameOver(ctx, state) {
  dim(ctx, 0.8);
  const cx = FIELD.width / 2;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createLinearGradient(0, 210, FIELD.width, 210);
  grad.addColorStop(0, 'rgba(255,61,127,0)');
  grad.addColorStop(0.5, 'rgba(255,61,127,0.28)');
  grad.addColorStop(1, 'rgba(255,61,127,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 176, FIELD.width, 96);
  ctx.restore();

  spaced(ctx, 'GAME OVER', cx, 222, { size: 76, weight: 700, spacing: 12, color: '#ffffff', glow: PALETTE.danger });

  spaced(ctx, 'FINAL SCORE', cx, 300, { size: 13, color: PALETTE.dim, spacing: 8 });
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 96px ${FONT.mono}`;
  ctx.fillStyle = PALETTE.score;
  ctx.shadowColor = PALETTE.edge;
  ctx.shadowBlur = 30;
  ctx.fillText(String(state.score).padStart(6, '0'), cx, 366);
  ctx.restore();

  // The run's numbers, in three columns: wave reached, best chain, kills.
  const cols = [
    ['WAVE REACHED', String(state.waveReached).padStart(2, '0')],
    ['BEST CHAIN', `x${state.bestChain || 0}`],
    ['KILLS', String(state.kills)],
  ];
  for (let i = 0; i < cols.length; i++) {
    const x = cx - 260 + i * 260;
    spaced(ctx, cols[i][0], x, 442, { size: 11, color: PALETTE.dim, spacing: 4 });
    spaced(ctx, cols[i][1], x, 474, { size: 34, weight: 700, color: i === 1 ? PALETTE.chainHot : PALETTE.text, spacing: 2, glow: i === 1 ? PALETTE.chain : null });
  }

  const blink = 0.55 + 0.45 * Math.sin(performance.now() / 300);
  ctx.save();
  ctx.globalAlpha = blink;
  spaced(ctx, 'PRESS R OR CLICK TO RESTART', cx, 566, { size: 20, weight: 700, spacing: 6, color: PALETTE.edge, glow: PALETTE.edge });
  ctx.restore();

  spaced(ctx, `CHAIN LADDER  x${CHARGE.multipliers.join(' · x')}   ·   ${PLAYER.lives} LIVES   ·   ${WAVE.bannerSeconds}s BETWEEN WAVES`, cx, 620, {
    size: 11, color: PALETTE.dim, spacing: 2,
  });
}

/** A tiny corner credit that also states the seed, so a staged shot is reproducible. */
export function drawFooter(ctx, state) {
  ctx.save();
  ctx.font = `600 10px ${FONT.mono}`;
  ctx.fillStyle = 'rgba(111,139,160,0.6)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`SEED ${state.seed >>> 0}`, FIELD.width - 26, FIELD.height - 12);
  ctx.restore();
}
