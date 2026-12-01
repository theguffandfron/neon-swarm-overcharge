// The renderer: one 1280x720 logical arena letterboxed into the window, painted on a single
// canvas. The dark backdrop is a drifting grid plus a faint nebula, every stroke is drawn with
// 'lighter' so the neon adds up where things overlap, and the vignette keeps the eye in the middle.
import { FIELD, PALETTE } from './config.js';

/** Size the canvas to the window's device pixels and return the scale to logical units. */
export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(window.innerWidth * dpr));
  const h = Math.max(1, Math.floor(window.innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const scale = Math.min(w / FIELD.width, h / FIELD.height);
  const ox = (w - FIELD.width * scale) / 2;
  const oy = (h - FIELD.height * scale) / 2;
  return { scale, ox, oy, dpr };
}

/** Start a frame: clear to near-black and set the arena transform (letterboxed, centred). */
export function beginFrame(ctx, canvas, view) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#020306';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
}

/** The arena floor: a perspective-free grid that drifts, brighter every fourth line, plus a
 *  slow swell of colour in two corners so the black never reads as a dead frame. */
export function drawBackdrop(ctx, time) {
  ctx.save();
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // Two soft colour wells; 'lighter' so they add to the black rather than paint over it.
  ctx.globalCompositeOperation = 'lighter';
  const wellA = ctx.createRadialGradient(FIELD.width * 0.16, FIELD.height * 0.2, 0, FIELD.width * 0.16, FIELD.height * 0.2, 520);
  wellA.addColorStop(0, 'rgba(18,80,150,0.20)');
  wellA.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wellA;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const wellB = ctx.createRadialGradient(FIELD.width * 0.86, FIELD.height * 0.84, 0, FIELD.width * 0.86, FIELD.height * 0.84, 460);
  wellB.addColorStop(0, 'rgba(110,24,140,0.18)');
  wellB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wellB;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);

  // The grid: 64px cells drifting up and to the left, so the arena feels alive without moving.
  const cell = 64;
  const drift = (time * 9) % cell;
  ctx.lineWidth = 1;
  for (let x = -cell; x <= FIELD.width + cell; x += cell) {
    const major = Math.round((x - drift) / cell) % 4 === 0;
    ctx.strokeStyle = major ? PALETTE.gridMajor : PALETTE.grid;
    ctx.beginPath();
    ctx.moveTo(Math.round(x - drift) + 0.5, 0);
    ctx.lineTo(Math.round(x - drift) + 0.5, FIELD.height);
    ctx.stroke();
  }
  for (let y = -cell; y <= FIELD.height + cell; y += cell) {
    const major = Math.round((y - drift) % cell) % 4 === 0;
    ctx.strokeStyle = major ? PALETTE.gridMajor : PALETTE.grid;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(y - drift) + 0.5);
    ctx.lineTo(FIELD.width, Math.round(y - drift) + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // The arena edge: a cyan hairline, the only hard line in the frame.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = PALETTE.edge;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FIELD.width - 2, FIELD.height - 2);
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 7;
  ctx.strokeRect(1, 1, FIELD.width - 2, FIELD.height - 2);
  ctx.restore();

  // Vignette: dark corners, so the centre of the arena is where the eye lands.
  const vig = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.34, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.86);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

/** A hairline scanline texture, drawn once per frame over everything under the HUD. Cheap and
 *  it is what stops the flat black reading as an untextured prototype. */
export function drawScanlines(ctx) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(120,220,255,0.016)';
  for (let y = 0; y < FIELD.height; y += 3) ctx.fillRect(0, y, FIELD.width, 1);
  ctx.restore();
}
