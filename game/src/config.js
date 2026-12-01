// Every tuning number, colour and label in one place. The arena is a fixed 1280x720 logical
// field; render.js letterboxes it into the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 12,
  speed: 352,
  lives: 3,
  invulnerable: 1.3,
  fireInterval: 0.145,
  bulletSpeed: 880,
  bulletRadius: 3.2,
  bulletDamage: 1,
  bulletLife: 1.05,
};

/** The Overcharge Chain: kills fill the meter, a full meter turns the next shot into a
 *  chain-lightning bolt, and each chained kill takes the next multiplier off the ladder. */
export const CHARGE = {
  max: 100,
  perKill: 14,
  radius: 350,
  targets: 5,
  damage: 2,
  multipliers: [2, 3, 5, 8, 12],
  holdSeconds: 1.6,
};

export const ENEMY = {
  chaser: { hp: 1, radius: 13, speed: 76, score: 100, color: '#ff3d7f', glow: '#ff9dbe', name: 'CHASER' },
  dasher: {
    hp: 2, radius: 11, speed: 92, dashSpeed: 540, windup: 0.7, dash: 0.3, recover: 0.6,
    score: 150, color: '#ffb02e', glow: '#ffe08a', name: 'DASHER',
  },
  splitter: { hp: 2, radius: 17, speed: 58, score: 180, children: 2, color: '#3dffa0', glow: '#a8ffd0', name: 'SPLITTER' },
  mini: { hp: 1, radius: 8, speed: 132, score: 60, color: '#b9ff4f', glow: '#e6ffb0', name: 'SPAWN' },
};

export const WAVE = {
  firstSize: 5,
  perWave: 2,
  maxSize: 34,
  bannerSeconds: 3,
  spawnGap: 0.6,
  speedPerWave: 0.055,
  maxSpeedScale: 1.85,
  clearBonus: 120,
};

export const PALETTE = {
  bg: '#04050a',
  grid: 'rgba(38,150,200,0.10)',
  gridMajor: 'rgba(52,190,235,0.17)',
  edge: '#1de1ff',
  player: '#5cf6ff',
  playerCore: '#eafcff',
  bullet: '#9df9ff',
  chain: '#c06bff',
  chainHot: '#f3d6ff',
  text: '#e9fbff',
  dim: '#6f8ba0',
  control: '#a9cfe3',
  danger: '#ff3d7f',
  score: '#ffffff',
};

export const FONT = {
  ui: '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", sans-serif',
  mono: '"SFMono-Regular", ui-monospace, "Cascadia Mono", "Roboto Mono", monospace',
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neonswarm.best';
