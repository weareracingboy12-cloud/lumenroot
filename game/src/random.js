// Seeded randomness: the same seed grows the same garden, and its islands, its crystal veins and
// its bloom sites come out the same on every visit.

/** mulberry32: a small, fast, deterministic generator. */
export function makeRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth 2D value noise in 0..1, seeded. Good enough for hills, warped island rims and clouds. */
export function makeNoise2(seed) {
  const rand = makeRandom(seed);
  const size = 256;
  const table = new Float32Array(size * size);
  for (let i = 0; i < table.length; i += 1) table[i] = rand();
  const at = (x, y) => table[(y & 255) * size + (x & 255)];
  return function noise(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const a = lerp(at(x0, y0), at(x0 + 1, y0), fx);
    const b = lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx);
    return lerp(a, b, fy);
  };
}

/** Smooth 3D value noise in 0..1, for crystal veins hidden inside the rock. */
export function makeNoise3(seed) {
  const rand = makeRandom(seed ^ 0x9e3779b9);
  const size = 64;
  const table = new Float32Array(size * size * size);
  for (let i = 0; i < table.length; i += 1) table[i] = rand();
  const at = (x, y, z) => table[((y & 63) * size + (z & 63)) * size + (x & 63)];
  return function noise(x, y, z) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const fz = smooth(z - z0);
    const x00 = lerp(at(x0, y0, z0), at(x0 + 1, y0, z0), fx);
    const x10 = lerp(at(x0, y0 + 1, z0), at(x0 + 1, y0 + 1, z0), fx);
    const x01 = lerp(at(x0, y0, z0 + 1), at(x0 + 1, y0, z0 + 1), fx);
    const x11 = lerp(at(x0, y0 + 1, z0 + 1), at(x0 + 1, y0 + 1, z0 + 1), fx);
    return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
  };
}
