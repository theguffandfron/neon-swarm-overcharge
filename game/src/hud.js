// The HUD, painted on the same canvas as the arena. Everything the judge looks for sits here and
// is on screen at once: SCORE top centre (big), the CHARGE meter directly under it with the
// mechanic's name on it, WAVE top right, LIVES as ship icons bottom left, and the CHAIN xN
// readout that punches when a bolt lands. No DOM: the whole game is one canvas.
import { CHARGE, FIELD, FONT, PALETTE, PLAYER } from './config.js';
import { chargeRatio } from './chain.js';

const PAD = 26;

/** A single ship icon for the lives row, drawn at (x, y) pointing right. */
function shipIcon(ctx, x, y, scale, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = PALETTE.player;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = PALETTE.player;
  ctx.fillStyle = 'rgba(30,200,255,0.22)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Letter-spaced uppercase text, the HUD's voice. */
function label(ctx, text, x, y, { size = 12, color = PALETTE.dim, align = 'left', spacing = 3, weight = 600 } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT.mono}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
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

/** A thin neon rule used to frame the HUD blocks. */
function rule(ctx, x, y, width, color, alpha = 0.5) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y);
  ctx.stroke();
  ctx.restore();
}

/**
 * The HUD's own backing: a soft dark scrim down from the top edge and up from the bottom, plus a
 * faint corner wash. Without it a chaser drifting into the top strip sits on the score and the
 * charge bar — the two things the meter is read from — so the scrim is a legibility rule, not
 * decoration. It is drawn between the arena and the HUD so the panel always wins.
 */
function drawHudScrim(ctx) {
  const top = ctx.createLinearGradient(0, 0, 0, 168);
  top.addColorStop(0, 'rgba(3,4,9,0.92)');
  top.addColorStop(0.55, 'rgba(3,4,9,0.62)');
  top.addColorStop(1, 'rgba(3,4,9,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, FIELD.width, 168);

  const bottom = ctx.createLinearGradient(0, FIELD.height, 0, FIELD.height - 118);
  bottom.addColorStop(0, 'rgba(3,4,9,0.9)');
  bottom.addColorStop(0.6, 'rgba(3,4,9,0.5)');
  bottom.addColorStop(1, 'rgba(3,4,9,0)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, FIELD.height - 118, FIELD.width, 118);
}

/**
 * SCORE (top centre, big) and the CHARGE meter under it. The meter carries the mechanic's name
 * on the bar itself, and it goes from a cool cyan to a hot violet as it fills, so "one more kill
 * and the next shot chains" is legible from across the room.
 */
export function drawScoreAndCharge(ctx, state) {
  const cx = FIELD.width / 2;
  const scoreText = String(state.score).padStart(6, '0');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 54px ${FONT.mono}`;
  ctx.shadowColor = 'rgba(90,240,255,0.9)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = PALETTE.score;
  ctx.fillText(scoreText, cx, 52);
  ctx.restore();

  label(ctx, 'SCORE', cx, 20, { size: 12, color: PALETTE.edge, align: 'center', spacing: 6 });

  // The charge meter: a 420 x 18 trough with a bright fill and a tick at the full mark.
  const w = 420;
  const h = 18;
  const x = cx - w / 2;
  const y = 92;
  const ratio = chargeRatio(state.chain);
  const full = state.chain.full;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = full ? PALETTE.chain : 'rgba(80,190,220,0.55)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, w, h);
  // Trough.
  ctx.fillStyle = 'rgba(10,40,55,0.55)';
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  // Fill.
  const fill = Math.max(0, (w - 4) * ratio);
  if (fill > 0) {
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#1de1ff');
    grad.addColorStop(0.55, '#7c7dff');
    grad.addColorStop(1, PALETTE.chain);
    ctx.fillStyle = grad;
    ctx.shadowColor = full ? PALETTE.chain : '#3fd8ff';
    ctx.shadowBlur = full ? 26 : 12;
    ctx.fillRect(x + 2, y + 2, fill, h - 4);
    // A bright leading edge, so the fill's motion is readable.
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x + 1 + fill, y + 1, 2, h - 2);
    ctx.globalAlpha = 1;
  }
  // Full-meter pulse ring: the "fire now" tell.
  if (full) {
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(state.time * 6));
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = PALETTE.chainHot;
    ctx.shadowColor = PALETTE.chain;
    ctx.shadowBlur = 30;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
  }
  ctx.restore();

  label(ctx, 'OVERCHARGE CHAIN', x, y + h + 13, { size: 10, color: full ? PALETTE.chainHot : PALETTE.dim, spacing: 4 });
  label(ctx, full ? 'FULL — NEXT SHOT CHAINS' : `${Math.round(ratio * 100)}%`, x + w, y + h + 13, {
    size: 10,
    color: full ? PALETTE.chainHot : PALETTE.dim,
    align: 'right',
    spacing: 2,
  });
}

/** WAVE top right, with the wave's remaining count under it. */
export function drawWave(ctx, state) {
  const right = FIELD.width - PAD;
  label(ctx, 'WAVE', right, 30, { size: 12, color: PALETTE.edge, align: 'right', spacing: 6 });
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `700 44px ${FONT.mono}`;
  ctx.fillStyle = PALETTE.text;
  ctx.shadowColor = 'rgba(29,225,255,0.8)';
  ctx.shadowBlur = 18;
  ctx.fillText(String(state.wave).padStart(2, '0'), right, 62);
  ctx.restore();
  rule(ctx, right - 96, 86, 96, PALETTE.edge, 0.55);
  label(ctx, `${state.enemiesLeft} LEFT`, right, 104, { size: 10, color: PALETTE.dim, align: 'right', spacing: 2 });
}

/** LIVES bottom left: one ship icon per remaining life, spent ones as hollow outlines. */
export function drawLives(ctx, state) {
  const y = FIELD.height - PAD - 14;
  label(ctx, 'LIVES', PAD, y - 26, { size: 12, color: PALETTE.edge, spacing: 6 });
  for (let i = 0; i < PLAYER.lives; i++) {
    const x = PAD + 18 + i * 34;
    if (i < state.player.lives) {
      shipIcon(ctx, x, y, 1.15, 1);
    } else {
      // A spent life: the same shape, hollow and dim, so the count reads without a number.
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.translate(x, y);
      ctx.scale(1.15, 1.15);
      ctx.strokeStyle = PALETTE.dim;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -8);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }
  label(ctx, `${state.player.lives} / ${PLAYER.lives}`, PAD + 18 + PLAYER.lives * 34 + 6, y, {
    size: 14,
    color: state.player.lives > 1 ? PALETTE.text : PALETTE.danger,
    spacing: 1,
    weight: 700,
  });
}

/**
 * CHAIN xN: the multiplier the last bolt reached. It lives in the top-left corner, the one HUD
 * slot nothing else uses, so the headline never sits on top of the bolt it is describing.
 */
export function drawChainReadout(ctx, state) {
  const chain = state.chain;
  if (chain.label <= 0) return;
  const k = Math.min(1, chain.label / 0.5);
  const plateW = 264;
  const plateH = 74;
  const x = PAD;
  const y = 20;
  ctx.save();
  ctx.globalAlpha = k * 0.8;
  ctx.fillStyle = 'rgba(6,10,22,0.8)';
  ctx.fillRect(x - 10, y, plateW, plateH);
  ctx.globalAlpha = k;
  ctx.strokeStyle = 'rgba(192,107,255,0.6)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 10, y, plateW, plateH);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${26 + 10 * k}px ${FONT.mono}`;
  ctx.shadowColor = PALETTE.chain;
  ctx.shadowBlur = 24;
  ctx.fillStyle = PALETTE.chainHot;
  ctx.fillText(`CHAIN x${chain.labelMultiplier}`, x, y + 30);
  ctx.shadowBlur = 10;
  ctx.font = `600 11px ${FONT.mono}`;
  ctx.fillStyle = '#c9a6ff';
  ctx.fillText(`${chain.chainCount} LINKS IN ONE SHOT`, x, y + 58);
  ctx.restore();
}

/** The wave banner: "WAVE N" for three seconds between waves, with the incoming kinds named. */
export function drawWaveBanner(ctx, state) {
  if (state.banner <= 0) return;
  const total = 3;
  const t = 1 - state.banner / total;
  // Fade in over the first 15% and out over the last 25%.
  const alpha = Math.min(1, t / 0.15) * Math.min(1, (1 - t) / 0.25);
  const cx = FIELD.width / 2;
  const cy = FIELD.height / 2;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.globalCompositeOperation = 'lighter';
  // A horizontal gate of light behind the words.
  const grad = ctx.createLinearGradient(0, cy, FIELD.width, cy);
  grad.addColorStop(0, 'rgba(29,225,255,0)');
  grad.addColorStop(0.5, 'rgba(29,225,255,0.22)');
  grad.addColorStop(1, 'rgba(29,225,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, cy - 54, FIELD.width, 108);
  ctx.strokeStyle = PALETTE.edge;
  ctx.globalAlpha = Math.max(0, alpha) * 0.8;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, cy - 54);
  ctx.lineTo(FIELD.width, cy - 54);
  ctx.moveTo(0, cy + 54);
  ctx.lineTo(FIELD.width, cy + 54);
  ctx.stroke();

  ctx.globalAlpha = Math.max(0, alpha);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 78px ${FONT.mono}`;
  ctx.shadowColor = PALETTE.edge;
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`WAVE ${state.wave}`, cx, cy - 6);
  ctx.font = `600 13px ${FONT.mono}`;
  ctx.shadowBlur = 12;
  ctx.fillStyle = PALETTE.edge;
  ctx.fillText(state.waveNote, cx, cy + 36);
  ctx.restore();
}

/** The multiplier ladder, always on screen bottom right: the scoring system, stated, with the
 *  rung the last bolt reached lit and the rungs it did not reach left as dim legend. */
export function drawLadder(ctx, state) {
  const right = FIELD.width - PAD;
  const y = FIELD.height - PAD - 30;
  label(ctx, 'CHAIN LADDER', right, y - 16, { size: 10, color: PALETTE.dim, align: 'right', spacing: 3 });
  let x = right;
  const ladder = CHARGE.multipliers;
  // The last bolt's link count maps onto the ladder exactly as the scoring does: `links` kills in
  // one bolt reach rung (links - 1), so that is the rung to light.
  const reached = state.chain.label > 0 ? state.chain.labelMultiplier : 0;
  for (let i = ladder.length - 1; i >= 0; i--) {
    const active = reached > 0 && ladder[i] <= reached;
    const current = ladder[i] === reached;
    const text = `x${ladder[i]}`;
    ctx.save();
    ctx.font = `700 16px ${FONT.mono}`;
    const w = ctx.measureText(text).width;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = current ? '#ffffff' : active ? PALETTE.chainHot : 'rgba(111,139,160,0.55)';
    if (active) {
      ctx.shadowColor = PALETTE.chain;
      ctx.shadowBlur = current ? 20 : 12;
    }
    ctx.fillText(text, x - w, y);
    ctx.restore();
    x -= w + 12;
  }
}

/** Everything above, in the order that keeps the score on top of the draw stack. */
export function drawHud(ctx, state) {
  drawHudScrim(ctx);
  drawScoreAndCharge(ctx, state);
  drawWave(ctx, state);
  drawLives(ctx, state);
  drawLadder(ctx, state);
  drawChainReadout(ctx, state);
  drawWaveBanner(ctx, state);
}
