// Input: WASD and the arrow keys for movement, the mouse for aim (the ship fires itself at the
// mouse, so there is no fire button), R to restart, M to mute, P or Escape to pause. With no mouse
// movement at all, the ship aims itself at the nearest enemy: the game is fully playable on the
// keyboard alone, which is what the arena needs for anyone who prefers it.
import { FIELD } from './config.js';

/** The keys that move the ship, in both layouts. */
const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const state = {
    move: { x: 0, y: 0 },
    /** Aim in radians in arena space; null means "no mouse yet, auto-aim". */
    mouseAim: null,
    mouse: { x: FIELD.width / 2, y: FIELD.height / 2, inside: false },
    actions: [],
  };

  /** Window pixels to arena units, using the same letterbox the renderer uses. */
  function toArena(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = rect.left + (rect.width - FIELD.width * scale) / 2;
    const oy = rect.top + (rect.height - FIELD.height * scale) / 2;
    return { x: (event.clientX - ox) / scale, y: (event.clientY - oy) / scale };
  }

  function push(action) {
    state.actions.push(action);
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'Tab') event.preventDefault();
    if (event.repeat) return;
    if (MOVE_KEYS[event.code]) held.add(event.code);
    if (event.code === 'KeyR') push('restart');
    if (event.code === 'KeyM') push('mute');
    if (event.code === 'KeyP' || event.code === 'Escape') push('pause');
    if (event.code === 'Space' || event.code === 'Enter') push('confirm');
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = toArena(event);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.inside = true;
    state.mouseAim = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) push('confirm');
    if (event.button === 2) push('mute');
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mouseleave', () => {
    state.mouse.inside = false;
  });

  return {
    state,
    /** Read the held keys into a movement vector; called once a frame before the step. */
    sample() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      state.move.x = Math.max(-1, Math.min(1, x));
      state.move.y = Math.max(-1, Math.min(1, y));
    },
    /** The aim angle for this frame: the mouse if it has ever moved, else at the nearest enemy. */
    aimFor(player, enemies) {
      if (state.mouseAim !== null && state.mouse.inside) {
        return Math.atan2(state.mouse.y - player.y, state.mouse.x - player.x);
      }
      let best = null;
      let bestD = Infinity;
      for (const e of enemies) {
        if (e.dead) continue;
        const d = (e.x - player.x) ** 2 + (e.y - player.y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (best === null) return player.aim;
      return Math.atan2(best.y - player.y, best.x - player.x);
    },
    /** Take the queued actions, newest last; the caller clears the queue by reading it. */
    takeActions() {
      const out = state.actions.slice();
      state.actions.length = 0;
      return out;
    },
    /** Forget the mouse aim (used by the snapshot API to stage a keyboard-only scene). */
    clearMouseAim() {
      state.mouseAim = null;
    },
  };
}
