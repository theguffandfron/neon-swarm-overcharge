// A small seeded random number generator (mulberry32). The same seed gives the same waves,
// the same spawn ring and the same chain jitter, which is what makes a staged screenshot
// repeatable: every random draw in the game comes from one of these.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** An integer in [min, max]. */
export function intBetween(rng, min, max) {
  return Math.floor(range(rng, min, max + 1));
}

/** One element of a non-empty array. */
export function pick(rng, list) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}
