// Every number the garden is built on: its size, the shape of the air, how fast a walker walks
// and how long a seed takes to become a block. Tuning lives here and nowhere else.

export const WORLD = {
  x: 128,
  z: 128,
  y: 80,
  chunk: 16,
};

/** Fixed simulation step, in seconds. The loop catches up in whole steps. */
export const STEP = 1 / 60;
/**
 * The longest frame the loop will simulate at once. It has to clear a slow renderer's frame time
 * (software WebGL can take 120 ms a frame) or the walker moves in slow motion; a real hitch is
 * still cut here so the player never teleports across the island after the tab was hidden.
 */
export const MAX_FRAME = 0.25;

export const PLAYER = {
  width: 0.62,
  height: 1.72,
  eye: 1.55,
  walk: 4.7,
  sprint: 7.2,
  gravity: 26,
  jump: 8.4,
  reach: 6.2,
  spawn: { x: 60, z: 60 },
};

/** Sap is the one resource: every block a seed grows costs it, and crystal gives it back when broken. */
export const SAP = {
  start: 26,
  max: 46,
  regen: 1.15,
  perCrystal: 4,
};

/**
 * The three seeds. Each grows a stalk away from the face it is planted on, one block at a time,
 * so a wall becomes a bridge and a floor becomes a tower. `max` is the stalk's length in blocks.
 */
export const SEEDS = [
  { block: 1, id: 'loam', name: 'Loam', cost: 1, max: 4, interval: 0.3 },
  { block: 4, id: 'crystal', name: 'Crystal', cost: 2, max: 16, interval: 0.24 },
  { block: 5, id: 'lumen', name: 'Lumen', cost: 3, max: 1, interval: 0.2 },
];

export const BLOOM = {
  count: 5,
  touch: 2.7,
};

export const CAMERA = {
  fov: 72,
  near: 0.08,
  far: 260,
};

/** Dusk over a garden that floats: indigo overhead, peach where the sun went down, stars underneath. */
export const SKY = {
  zenith: [0.09, 0.10, 0.24],
  high: [0.25, 0.24, 0.46],
  horizon: [0.95, 0.66, 0.55],
  below: [0.04, 0.05, 0.13],
  sun: [1.0, 0.88, 0.68],
  fog: [0.62, 0.50, 0.56],
  sunDir: [0.42, 0.36, -0.83],
};

export const VOID_FALL_Y = -14;

export const BEST_KEY = 'lumenroot.best';
